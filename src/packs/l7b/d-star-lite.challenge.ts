import { bench, defineChallenge, v } from '@kit';
import { Bars, goalMark, Tiles } from './l7b-plan-draw.ts';
import { boxGeoms, clear, FREE, gridFrom, inside, WALL, wallsOf } from './l7b-plan-map.ts';
import { Navigation, ROVER_RADIUS, roverBody, roverMotors } from './l7b-plan-rover.ts';
import { AStar, cellsOf, DStarLite, spotsOf } from './l7b-plan-search.ts';

/** Three walls with a gap at the far and at the near end. */
const ROOM = Array.from({ length: 11 }, (_, row) =>
  Array.from({ length: 20 }, (_, col) => ([5, 10, 15].includes(col) && ![1, 2, 8, 9].includes(row) ? '#' : '.')).join(''));
const CELL = 0.11, START = 41, GOAL = 118; // cells
const WALLS = [5, 10, 15].map((col) => (col - 9.5) * CELL), GAP = 3.5 * CELL; // where the gaps are
/** Side of the gap that the rover must take: far, near, far. */
const SIDES = [1, -1, 1];
const CRATE = { hx: 0.045, hy: 0.1, hz: 0.045 }, UP = 0.18, PARK = { x: -0.77, y: 0.33 };
const THINK = 40; // cells per second
const PACE = 0.12; // m/s: slow enough to see the way change and carry the crate over in time
const TIME = 41; // seconds
const LOOKED = 0x5a78b8; // a tint of the signal colour
const rotor = (x: number, y: number) => `
  <geom type="cylinder" size=".03 .003" pos="${x} ${y} .118" mass=".01" contype="0" conaffinity="0" material="glass"/>
  <geom type="capsule" size=".005" fromto="0 0 .1 ${x} ${y} .112" mass=".01" contype="0" conaffinity="0" material="graphite"/>`;

export default defineChallenge({
  hook: 'The rover takes the shortest way. Change the map and it plans again.',
  goal: 'Block gaps with the crate: lead the rover through every green gate in time.',
  why: 'People and boxes move. A robot that only repairs its plan reacts at once, and keeps on driving.',
  hints: [
    'Drag the crate into the near gap of the first wall before you press Go.',
    'From scratch, every change costs seconds of standing still. Try the other planner.',
    'Follow the green line. When it leads through a wrong gap, put the crate there.',
  ],
  simplified: 'The planner is slowed down so that you can watch it, and the drone flies on invisible rails.',
  camera: { from: [0, -1.1, 2], look: [0, 0.02, 0] },
  mat: { size: [2.3, 1.3] },
  controls: {
    crate: { type: 'handle', label: 'Crate', at: [PARK.x, PARK.y, 0.05], x: [-1, 1], y: [-0.5, 0.5], geoms: ['crate'], knob: false },
    planner: { type: 'choice', label: 'After a change', options: { scratch: 'From scratch', repair: 'Repair (D* Lite)' }, value: 'scratch' },
    go: { type: 'tap', label: 'Go', key: 'Space' },
  },
  mjcf: bench(`<worldbody>${boxGeoms(wallsOf(gridFrom(ROOM, CELL)))}${roverBody(spotsOf(gridFrom(ROOM, CELL), [START])[0])}
      <body name="drone" pos="0 0 ${CRATE.hz + 0.002}" gravcomp="1">
        <joint name="drone_x" type="slide" axis="1 0 0"/><joint name="drone_y" type="slide" axis="0 1 0"/>
        <joint name="drone_z" type="slide" axis="0 0 1" range="0 .3" limited="true"/>
        <geom name="crate" type="box" size="${CRATE.hx} ${CRATE.hy} ${CRATE.hz}" mass="1" material="player"/>
        <geom type="box" size=".022 .04 .012" pos="0 0 .095" mass=".05" contype="0" conaffinity="0" material="shell"/>
        <geom type="box" size=".004 .012 .02" pos="0 0 .065" mass=".01" contype="0" conaffinity="0" material="graphite"/>
        ${rotor(-0.045, -0.07)}${rotor(0.045, -0.07)}${rotor(-0.045, 0.07)}${rotor(0.045, 0.07)}
      </body>
    </worldbody>
    <actuator>${roverMotors}${['x', 'y', 'z'].map((axis) =>
    `<position name="drone_${axis}" joint="drone_${axis}" kp="1500" dampratio="1" forcerange="-100 100"/>`).join('')}</actuator>`),
  start({ sim, controls, viz, hud, ros, tell, fail, sfx }) {
    const map = gridFrom(ROOM, CELL), walls = wallsOf(map), nav = new Navigation({ sim, ros, map }), { rover } = nav;
    const drone = sim.body('drone'), joints = ['x', 'y', 'z'].map((axis) => sim.joint(`drone_${axis}`));
    const servos = ['x', 'y', 'z'].map((axis) => sim.actuator(`drone_${axis}`));
    const face = viz.face(sim.body('rover_head'), v(0, -0.012, 0.004), 0.027);
    const clock = hud.gauge({ label: 'Time left', unit: 's', min: 0, max: TIME, color: 'signal', digits: 1 });
    const work = hud.gauge({ label: 'Cells planned again', min: 0, max: 220, color: 'signal', digits: 0 });
    const seen = viz.add(new Tiles(map, 0.003, 0.6)), route = viz.add(new Bars(80, 'goal', 0.01, 0.012));
    const gates = WALLS.map((x, i) => viz.zone('box', v(0.05, 0.1, 0.06), v(x, SIDES[i] * GAP, 0.06)));
    goalMark(viz.zone('disc', v(0.085, 0.085, 0.03), v(map.x(GOAL), map.y(GOAL), 0.03)), 0.085);

    // From scratch is Dijkstra from the robot to the goal, which is what Nav2 does by default.
    let search: AStar | DStarLite = new AStar(map, START, GOAL, 0), planner = 'scratch', thinking = true, credit = 0, looked = 0;
    let repaired = 0, plans = 0; // for the lesson: cells and new plans on the way
    const count = new AStar(map, START, GOAL, 0); // and what counting everything once costs, whichever planner is on
    while (!count.done) count.step();
    let running = false, ended = false, time: number = TIME, stood = 0, passed = 0, landed = false, still = 0, blocked = 0;
    const target = v(PARK.x, PARK.y, 0), box = { x: PARK.x, y: PARK.y, ...CRATE };
    joints[0].pos = servos[0].ctrl = PARK.x;
    joints[1].pos = servos[1].ctrl = PARK.y;
    const covered: number[] = [], hand = { x: PARK.x, y: PARK.y };

    /** Plan again because the `covered` cells changed. */
    const mapChanged = () => {
      nav.publishMap();
      seen.wipe();
      looked = 0;
      const here = map.at(rover.pos.x, rover.pos.y);
      if (planner !== 'repair') search = new AStar(map, here, GOAL, 0);
      else if (search instanceof DStarLite) search.changed(here, covered);
      else search = new DStarLite(map, here, GOAL); // its first search has nothing to repair yet
      thinking = true;
    };
    const lift = () => {
      landed = false;
      for (const cell of covered) map.data[cell] = FREE;
      mapChanged();
      covered.length = 0;
    };
    const land = () => {
      landed = true;
      // The rover needs its own half width beside the crate, so these cells are taken as well.
      for (let i = 0; i < map.size; i++) if (map.data[i] === FREE && inside(box, map.x(i), map.y(i), 0.06)) covered.push(i);
      for (const cell of covered) map.data[cell] = WALL;
      mapChanged();
      sfx('thud', 0.5);
    };
    const think = (dt: number) => {
      credit = Math.min(4, credit + THINK * dt);
      for (; credit >= 1; credit--) {
        const cell = search.step();
        if (cell >= 0) {
          looked++;
          if (running) repaired++;
          seen.paint(cell, LOOKED);
          continue;
        }
        thinking = false;
        if (running) plans++;
        const cells = search instanceof DStarLite ? search.path() : cellsOf(search);
        if (cells.length < 2) return; // at the goal, or shut in until the crate moves
        const [first, ...rest] = spotsOf(map, cells), here = { x: rover.pos.x, y: rover.pos.y };
        const path = clear(walls, here, rest[0], 0.05) ? [here, ...rest] : [here, first, ...rest];
        route.path(path);
        if (running) nav.replan(path);
        else ready = path;
        return;
      }
    };
    let ready: { x: number; y: number }[] | null = null;

    const moveCrate = (dt: number) => {
      const { value: knob } = controls.crate, reach = 1.8 * dt;
      // A crate let go near a gap goes exactly into it: a finger is not that precise.
      hand.x = knob.x;
      hand.y = knob.y;
      for (let i = 0; i < WALLS.length; i++) {
        const side = Math.sign(knob.y) * GAP;
        if (Math.abs(knob.x - WALLS[i]) > 0.2 || Math.abs(knob.y - side) > 0.2) continue;
        hand.x = WALLS[i];
        hand.y = side;
      }
      box.x = drone.pos.x;
      box.y = drone.pos.y;
      const away = Math.hypot(hand.x - box.x, hand.y - box.y) > 0.02;
      if (away && landed) lift();
      still = away ? 0 : still + dt;
      if (away && joints[2].pos > 0.1) {
        const dx = hand.x - target.x, dy = hand.y - target.y, far = Math.max(Math.hypot(dx, dy), 1e-6);
        target.x += (dx / far) * Math.min(far, reach);
        target.y += (dy / far) * Math.min(far, reach);
      }
      const free = !walls.some(overlaps) && !inside(box, rover.pos.x, rover.pos.y, ROVER_RADIUS + 0.02);
      const lower = !away && still > 0.1 && free;
      blocked = !away && !free ? blocked + dt : 0;
      if (blocked > 0.6 && blocked - dt <= 0.6) tell('No room for the crate here.');
      const height = lower || landed ? 0 : UP;
      target.z += Math.max(-0.5 * dt, Math.min(0.9 * dt, height - target.z));
      servos[0].ctrl = target.x;
      servos[1].ctrl = target.y;
      servos[2].ctrl = target.z;
      if (!landed && lower && joints[2].pos < 0.008) land();
    };
    const overlaps = (w: { x: number; y: number; hx: number; hy: number }) =>
      Math.abs(w.x - box.x) < w.hx + box.hx - 0.004 && Math.abs(w.y - box.y) < w.hy + box.hy - 0.004;

    return {
      passed: () => passed, landed: () => landed && !thinking,
      step(dt) {
        nav.step();
        moveCrate(dt);
        if (controls.planner.value !== planner) {
          planner = controls.planner.value;
          mapChanged();
        }
        if (thinking) think(dt);
        nav.speed = thinking || ended ? 0 : PACE;
        controls.go.enabled = !running && !thinking && ready !== null;
        if (controls.go.value && !running && ready && !thinking) {
          running = true;
          nav.drive(ready);
          sfx('whoosh');
        }
        if (!running || ended) return;
        time = Math.max(0, time - dt);
        if (thinking) stood += dt;
        if (time === 0) {
          ended = true;
          face.mood = 'worried';
          return fail(`Too late: the rover stood still for ${stood.toFixed(0)} s, waiting for a new plan.`);
        }
        if (passed < WALLS.length && rover.pos.x > WALLS[passed]) {
          if (Math.sign(rover.pos.y) !== SIDES[passed]) {
            ended = true;
            face.mood = 'dizzy';
            return fail('It went through the other gap. Block that one, and the plan leads through the gate.');
          }
          gates[passed].fill = 1;
          passed++;
          viz.pop(`Gate ${passed}`, rover.pos, 'goal');
          sfx('ding');
        }
        if (nav.arrivals > 0) {
          ended = true;
          face.mood = 'happy';
        }
      },
      progress: () => (nav.arrivals > 0 && passed === WALLS.length ? 1 : passed / (WALLS.length + 1)),
      live(n) {
        n.n = looked;
        n.v = THINK;
        n.t = looked / THINK;
        n.scratch = planner === 'scratch' ? 1 : 0;
        n.stood = stood;
        n.cells = repaired;
        n.plans = plans;
        n.full = count.looked;
      },
      frame() {
        clock.set(time);
        work.set(looked);
      },
    };
  },
  *solution(s) {
    const { run } = s, near = -GAP, far = GAP;
    s.say('The plan leads through the near gap. Block it, and the map changes.');
    yield s.until(run.landed);
    yield s.wait(0.5);
    yield s.set('crate', [WALLS[0], near, 0.05], 0.8);
    yield s.wait(0.5);
    yield s.until(run.landed);
    s.say('From scratch takes long. D* Lite searches once, then only repairs what changed.');
    yield s.set('planner', 'repair');
    yield s.wait(1);
    yield s.until(() => s.controls.go.enabled);
    yield s.tap('go');
    yield s.until(() => run.passed() === 1);
    s.say('Few cells are planned again, so the rover hardly stops.');
    yield s.set('crate', [WALLS[1], far, 0.05], 0.5);
    yield s.until(() => run.passed() === 2);
    s.say('Once more: close the near gap.');
    yield s.set('crate', [WALLS[2], near, 0.05], 0.5);
    yield s.until(() => run.passed() === 3);
    yield s.wait(6);
  },
});
