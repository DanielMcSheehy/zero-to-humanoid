import { bench, defineChallenge, v } from '@kit';
import { Bars, goalMark } from './l7b-plan-draw.ts';
import { boxGeoms, distance, GridMap } from './l7b-plan-map.ts';
import type { Box, Spot } from './l7b-plan-map.ts';
import { Navigation, ROVER_RADIUS, roverBody, roverMotors } from './l7b-plan-rover.ts';
import { Tree } from './l7b-plan-tree.ts';

const HALF = { x: 1.1, y: 0.6 }; // half the size of the room
const WALLS: Box[] = [ // a pocket that is open to the left, and a wall from the far side with a hook
  { x: -0.13, y: 0, hx: 0.03, hy: 0.3 }, { x: -0.3, y: 0.27, hx: 0.2, hy: 0.03 }, { x: -0.3, y: -0.27, hx: 0.2, hy: 0.03 },
  { x: 0.43, y: 0.19, hx: 0.03, hy: 0.41 }, { x: 0.62, y: -0.19, hx: 0.16, hy: 0.03 },
];
const RIM: Box[] = [
  { x: 0, y: HALF.y + 0.015, hx: HALF.x + 0.03, hy: 0.015 }, { x: 0, y: -HALF.y - 0.015, hx: HALF.x + 0.03, hy: 0.015 },
  { x: HALF.x + 0.015, y: 0, hx: 0.015, hy: HALF.y }, { x: -HALF.x - 0.015, y: 0, hx: 0.015, hy: HALF.y },
];
const START = { x: -0.95, y: 0 };
const GOALS = [{ x: 0.8, y: 0.35 }, { x: -0.3, y: 0 }, { x: 0.65, y: 0.05 }];
const BRANCH = 0.2, NEAR = 0.012; // metres: longest branch, and how close counts as there: random darts hardly ever get that close
const DARTS = 470, RATE = 55, AIMED = 3; // darts in the box of one goal, random ones per second, and how many times faster aimed ones go
const REFILL = 1.2; // seconds
const KINK = 0.05; // metres
/** How far p is from the line through a and b. */
const off = (p: Spot, a: Spot, b: Spot) => Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / Math.max(1e-6, distance(a, b));

export default defineChallenge({
  hook: 'Throw darts at the floor. Each one pulls a branch towards it.',
  goal: 'Grow a tree to each of the three goals, with one box of darts per goal.',
  why: 'RRT needs no grid. That is why robot arms with many joints plan their moves with it.',
  hints: [
    'Every dart makes the nearest branch grow a little towards it, unless a wall is in the way.',
    'Darts at the goal fly three at a time. Behind a wall they are all wasted.',
    'Random darts spread the tree. When its nearest branch has a clear way, throw at the goal.',
  ],
  simplified: 'The planner is slowed down so that you can watch it. The ROS 2 graph is a small copy that runs in your browser.',
  camera: { from: [0, -1.1, 2], look: [0, 0.02, 0] },
  mat: { size: [2.4, 1.4] },
  seed: 12,
  controls: {
    random: { type: 'hold', label: 'Random darts', key: 'KeyF' },
    aim: { type: 'hold', label: 'Darts at the goal', key: 'KeyG' },
  },
  mjcf: bench(`<worldbody>${boxGeoms(WALLS, 0.09)}${boxGeoms(RIM, 0.03, 'wood')}${roverBody(START)}</worldbody>
    <actuator>${roverMotors}</actuator>`),
  start({ sim, controls, viz, hud, ros, rng, tell, sfx }) {
    const nav = new Navigation({ sim, ros, map: new GridMap(44, 24, 0.05).fill(WALLS) }), { rover } = nav;
    const tree = new Tree(WALLS, HALF, ROVER_RADIUS + 0.005), { nodes } = tree;
    const face = viz.face(sim.body('rover_head'), v(0, -0.012, 0.004), 0.027);
    const left = hud.gauge({ label: 'Darts left', min: 0, max: DARTS, color: 'signal', digits: 0 });
    const branches = viz.add(new Bars(DARTS, 'signal', 0.0045, 0.006)), route = viz.add(new Bars(60, 'goal', 0.01, 0.012));
    const blocked = viz.add(new Bars(6, 'danger', 0.005, 0.008)), darts = viz.trail('signal', { beads: 14, every: 1e-4, size: 0.013 });
    const zone = goalMark(viz.zone('disc', v(0.085, 0.085, 0.03), v(0, 0, 0.03)), 0.085);

    const dart = v(0, 0, 0.012);
    let turn = 0, used = 0, before = 0, refill = 0, credit = 0, hits = 0, arrivals = 0, nearest = 0, sees = false, stopped = false, far = 0, lost = 0, missed = 0;
    const plant = () => {
      tree.plant(rover.pos);
      branches.wipe();
      blocked.wipe();
      darts.clear();
      before = used;
      hits = nearest = missed = 0;
      sees = tree.free(nodes[0], GOALS[turn]);
    };
    const aimAt = (goal: { x: number; y: number }) => zone.pos.set(goal.x, goal.y, 0.03);
    aimAt(GOALS[0]);
    plant();

    const throwDart = (atGoal: boolean) => {
      const goal = GOALS[turn];
      if (atGoal) dart.setX(goal.x).setY(goal.y);
      else dart.setX(rng.range(-HALF.x, HALF.x)).setY(rng.range(-HALF.y, HALF.y));
      darts.add(dart, 1);
      used++;
      far = distance(nodes[tree.nearest(dart)], dart);
      const node = tree.grow(dart, BRANCH);
      stopped = node < 0;
      if (node < 0) {
        lost++;
        missed++;
        blocked.set(used % 6, nodes[tree.nearest(dart)], tree.tip);
        if (atGoal && ++hits === 25) tell('Stuck: a wall is between the nearest branch and the goal.');
        return;
      }
      blocked.hide(used % 6);
      hits = 0;
      branches.set(node, nodes[nodes[node].via], nodes[node]);
      if (used % 3 === 0) sfx('tap', 0.12);
      if (distance(nodes[node], goal) > NEAR) {
        nearest = tree.nearest(goal);
        sees = tree.free(nodes[nearest], goal);
        return;
      }
      const path = tree.path(node);
      // Small kinks only slow the rover down: a point close to the line between its neighbours is left out.
      for (let i = path.length - 2; i > 0; i--) if (tree.free(path[i - 1], path[i + 1]) && off(path[i], path[i - 1], path[i + 1]) < KINK) path.splice(i, 1);
      blocked.wipe();
      route.path(path);
      nav.speed = 0.65;
      nav.drive(path);
      face.mood = 'happy';
      sfx('ding');
      viz.pop(`${used - before} darts`, zone.pos, 'goal');
    };

    return {
      turn: () => turn, planning: () => turn < GOALS.length && !nav.driving && nav.arrivals === arrivals && refill === 0,
      /** Is nothing between the goal and the branch nearest to it? */
      sees: () => sees,
      step(dt) {
        nav.step();
        if (nav.arrivals > arrivals) {
          arrivals = nav.arrivals;
          route.wipe();
          if (++turn < GOALS.length) {
            aimAt(GOALS[turn]);
            plant();
            tell('The path has kinks, but it works. A new tree for the next goal.');
          }
        }
        if (refill > 0) {
          refill = Math.max(0, refill - dt);
          if (refill === 0) plant();
        }
        const busy = refill > 0 || nav.driving || turn === GOALS.length;
        controls.random.enabled = controls.aim.enabled = !busy;
        const random = controls.random.value, aim = controls.aim.value;
        if (busy || (!random && !aim)) return;
        face.mood = 'calm';
        for (credit += (aim ? AIMED : 1) * RATE * dt; credit >= 1; credit--) {
          throwDart(aim);
          if (nav.driving) return;
          if (used - before < DARTS) continue;
          refill = REFILL;
          credit = 0;
          face.mood = 'worried';
          sfx('fail');
          return tell(`Box empty, ${missed} darts hit a wall. A new box and a new tree: random ones find the way round.`);
        }
      },
      progress: () => turn / GOALS.length,
      live(n) {
        n.d = far; // the last dart
        n.s = BRANCH;
        n.w = stopped ? 0 : 1;
        n.b = Math.min(far, BRANCH) * n.w;
        n.used = used;
        n.lost = lost;
        return used === 0 ? { unknown: ['b', 'd', 'w'] } : stopped ? { note: 'Wall!' } : undefined;
      },
      frame() { left.set(DARTS - used + before); },
    };
  },
  *solution(s) {
    const { run, controls } = s;
    s.say('Straight at the goal: the branch gets stuck behind the wall.');
    yield s.hold('aim', 0.4);
    s.say('Random darts pull the tree into the open space.');
    for (let turn = 0; turn < GOALS.length; turn++) {
      yield s.until(() => run.turn() === turn && run.planning() && controls.random.enabled);
      if (turn > 0) s.say('A new tree: random darts first.');
      while (run.planning()) {
        if (run.sees()) {
          s.say('The nearest branch sees the goal. Now aim.');
          yield s.hold('aim', () => !run.sees() || !run.planning());
        } else yield s.hold('random', () => run.sees() || !run.planning());
      }
      s.say(turn < 2 ? 'The rover drives along the branches.' : 'Three trees, three paths, and no grid at all.');
      yield s.until(() => run.turn() > turn, 25);
    }
  },
});
