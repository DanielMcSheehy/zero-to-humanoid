import { Mesh, MeshBasicMaterial, RingGeometry } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { Bars } from './l7b-plan-draw.ts';
import { boxGeoms, distance, GridMap } from './l7b-plan-map.ts';
import type { Box, Spot } from './l7b-plan-map.ts';
import { Navigation, ROVER_RADIUS, roverBody, roverMotors } from './l7b-plan-rover.ts';
import { Tree } from './l7b-plan-tree.ts';

const HALF = { x: 1.1, y: 0.6 }; // half the size of the room
const WALLS: Box[] = [
  { x: -0.45, y: -0.3, hx: 0.1, hy: 0.3 }, { x: 0, y: 0.275, hx: 0.1, hy: 0.325 }, { x: 0.5, y: -0.25, hx: 0.1, hy: 0.35 },
];
const START = { x: -0.9, y: -0.4 };
/** `battery` is the longest path (m) that the rover can drive. The shortest there is: 2.9 m, then 2.7 m. */
const TRIPS = [{ to: { x: 0.9, y: -0.4 }, battery: 3.3 }, { to: { x: -0.85, y: 0.45 }, battery: 3.05 }];
const POINTS = 8, REACH = 0.6; // new points per trip, and how far (m) a point can connect
const BRANCH = 0.2;

/** A plain RRT that has just found a path, and a bad one. Returns the node at the goal. */
function crookedTree(tree: Tree, from: Readonly<Spot>, to: Readonly<Spot>, rng: { next(): number; range(min: number, max: number): number }): number {
  const dart = { x: 0, y: 0 };
  for (;;) {
    tree.plant(from);
    while (tree.nodes.length <= 90) {
      const aim = rng.next() < 0.08;
      dart.x = aim ? to.x : rng.range(-HALF.x, HALF.x);
      dart.y = aim ? to.y : rng.range(-HALF.y, HALF.y);
      const node = tree.grow(dart, BRANCH);
      if (node < 0 || distance(tree.nodes[node], to) > 0.01) continue;
      if (tree.nodes[node].cost < 3.7) break;
      return node;
    }
  }
}

export default defineChallenge({
  hook: 'RRT found a path, but it is crooked. Better points pull it straight.',
  goal: 'Add points that shorten the path until the battery is enough. Do it twice.',
  why: 'RRT* keeps adding points while there is time, so a robot arm or a car gets a better path every moment.',
  hints: [
    'Drag the yellow point around. Green lines show which branches would hang on to it.',
    'Each point joins by its shortest way. Then neighbours switch over if that is shorter.',
    'Put points close to the wall corners, where the path has to turn.',
  ],
  simplified: 'RRT* tries thousands of random points. Here you choose a few by hand, and the same rules join them to the tree.',
  camera: { from: [0, -1.1, 2], look: [0, 0.02, 0] },
  mat: { size: [2.4, 1.4] },
  controls: {
    point: { type: 'handle', label: 'New point', at: [-0.75, 0.3, 0.02], x: [-1, 1], y: [-0.5, 0.5] },
    add: { type: 'tap', label: 'Add point', key: 'Space' },
  },
  mjcf: bench(`<worldbody>${boxGeoms(WALLS, 0.07)}${roverBody(START, 90)}</worldbody><actuator>${roverMotors}</actuator>`),
  start({ sim, controls, viz, hud, ros, rng, tell, fail, sfx }) {
    const nav = new Navigation({ sim, ros, map: new GridMap(44, 24, 0.05).fill(WALLS) }), { rover } = nav;
    const tree = new Tree(WALLS, HALF, ROVER_RADIUS + 0.005), { nodes } = tree, { point, add } = controls;
    const face = viz.face(sim.body('rover_head'), v(0, -0.012, 0.004), 0.027);
    const need = hud.gauge({ label: 'Battery needed', unit: '%', min: 0, max: 150, color: 'energy', digits: 0, goal: [0, 100] });
    const left = hud.gauge({ label: 'Points left', min: 0, max: POINTS, color: 'signal', digits: 0 });
    const branches = viz.add(new Bars(100, 'signal', 0.004, 0.005));
    const long = viz.add(new Bars(100, 'danger', 0.009, 0.01)), good = viz.add(new Bars(100, 'goal', 0.01, 0.012));
    const joins = viz.add(new Bars(100, 'goal', 0.004, 0.018)), hook = viz.add(new Bars(1, 'player', 0.006, 0.02));
    const ring = viz.add(new Mesh(new RingGeometry(REACH - 0.006, REACH, 72),
      new MeshBasicMaterial({ color: QUANTITY.player, transparent: true, opacity: 0.8, depthWrite: false })));
    const zone = viz.zone('disc', v(0.085, 0.085, 0.03), v(0, 0, 0.03));
    const saves = viz.label('', 'goal'), length = viz.label('', 'signal');

    let trip = 0, goal = 0, points = POINTS, arrivals = 0, ended = false;
    const draw = () => {
      branches.wipe();
      for (let i = 1; i < nodes.length; i++) branches.set(i, nodes[nodes[i].via], nodes[i]);
      const enough = nodes[goal].cost <= TRIPS[trip].battery, path = tree.path(goal);
      good.wipe();
      long.wipe();
      (enough ? good : long).path(path);
      length.color = enough ? 'goal' : 'danger';
      length.number(nodes[goal].cost, 'm', 2);
      return enough;
    };
    const plan = () => {
      const { to } = TRIPS[trip];
      goal = crookedTree(tree, rover.pos, to, rng);
      points = POINTS;
      zone.pos.set(to.x, to.y, 0.03);
      length.at(zone.pos, 0.09);
      draw();
    };
    plan();

    const addPoint = () => {
      const { value: spot } = point, via = tree.bestParent(spot, REACH);
      if (via < 0) return tell('This point cannot reach a branch: a wall is in the way.');
      const before = nodes[goal].cost, made = tree.add(spot, via);
      let switched = 0;
      for (let i = 1; i < made; i++) {
        if (!tree.shorter(i, nodes[made], nodes[made].cost, REACH)) continue;
        tree.rewire(i, made);
        switched++;
      }
      points--;
      const enough = draw(), saved = before - nodes[goal].cost;
      sfx(saved > 0.005 ? 'pop' : 'tap');
      if (saved > 0.005) viz.pop(`${(100 * saved).toFixed(0)} cm shorter`, spot, 'goal');
      else tell(switched ? `${switched} branches got shorter, but not the path to the goal.` : 'No branch gets shorter through this point.');
      if (enough) {
        nav.speed = 0.5;
        nav.drive(tree.path(goal));
        face.mood = 'happy';
        sfx('ding');
      } else if (points === 0) {
        ended = true;
        face.mood = 'worried';
        fail('No points left, and the path is still too long. Try the corners of the walls.');
      }
    };

    return {
      trip: () => trip, planning: () => trip < TRIPS.length && !nav.driving && nav.arrivals === arrivals,
      step() {
        nav.step();
        if (nav.arrivals > arrivals) {
          arrivals = nav.arrivals;
          if (++trip < TRIPS.length) {
            plan();
            face.mood = 'calm';
            tell('A new trip and a new crooked tree.');
          }
        }
        const busy = ended || nav.driving || trip === TRIPS.length;
        point.enabled = add.enabled = !busy;
        if (add.value && !busy) addPoint();
      },
      progress: () => trip / TRIPS.length,
      frame() {
        const idle = !ended && !nav.driving && trip < TRIPS.length, { value: spot } = point;
        left.set(points);
        if (trip < TRIPS.length) need.set((100 * nodes[goal].cost) / TRIPS[trip].battery);
        ring.visible = joins.visible = hook.visible = idle;
        saves.visible = false;
        if (!idle) return;
        // What this point would do: the same two rules as in addPoint, but only drawn.
        ring.position.set(spot.x, spot.y, 0.004);
        const via = tree.bestParent(spot, REACH);
        joins.wipe();
        hook.wipe();
        if (via < 0) return;
        const cost = nodes[via].cost + distance(nodes[via], spot);
        hook.set(0, nodes[via], spot);
        for (let i = 1; i < nodes.length; i++) if (tree.shorter(i, spot, cost, REACH)) joins.set(i, spot, nodes[i]);
        let gain = 0;
        for (let i = goal; i > 0; i = nodes[i].via) {
          if (tree.shorter(i, spot, cost, REACH)) gain = Math.max(gain, nodes[i].cost - cost - distance(spot, nodes[i]));
        }
        saves.visible = gain > 0.005;
        if (saves.visible) saves.number(-100 * gain, 'cm').at(spot, 0.09);
      },
    };
  },
  *solution(s) {
    const { run, controls } = s;
    const corners = [
      [[-0.64, 0.1], [-0.26, 0.1], [-0.17, -0.15], [0.17, -0.15], [0.3, 0.2], [0.69, 0.2]],
      [[0.7, 0.2], [0.3, 0.2], [0.18, -0.15], [-0.18, -0.15], [-0.27, 0.1]],
    ];
    s.say('The red path is too long for the battery.');
    yield s.wait(1.5);
    for (let trip = 0; trip < TRIPS.length; trip++) {
      yield s.until(() => run.trip() === trip && run.planning() && controls.add.enabled);
      s.say(trip ? 'Again: a point at each corner.' : 'A point at a corner: neighbours switch to it if that is shorter.');
      for (const [x, y] of corners[trip]) {
        if (!run.planning()) break;
        yield s.set('point', [x, y, 0.02], 0.8);
        yield s.wait(0.2);
        yield s.tap('add');
        yield s.wait(0.6);
      }
      s.say('Short enough. The rover drives it.');
      yield s.until(() => run.trip() > trip, 25);
    }
  },
});
