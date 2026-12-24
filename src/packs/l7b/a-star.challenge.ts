import { bench, defineChallenge, v } from '@kit';
import { Bars, goalMark, Tiles } from './l7b-plan-draw.ts';
import { boxGeoms, distance, gridFrom, wallsOf } from './l7b-plan-map.ts';
import type { Spot } from './l7b-plan-map.ts';
import { Navigation, roverBody, roverMotors } from './l7b-plan-rover.ts';
import { AStar, cellsOf, Moves, spotsOf } from './l7b-plan-search.ts';

const ROOM = [
  '....................',
  '....######..........',
  '.......#####........',
  '....................',
  '....................',
  '...####.............',
  '......#......##.....',
  '......#......#......',
  '...##.#......#......',
  '....#.#.............',
  '....#.#.............',
];
const CELL = 0.11;
/** `price` is the battery per cell on this floor; `cells` and `battery` are just enough for a good guess. */
const TRIPS = [
  { from: 101, to: 78, floor: 'Smooth floor', price: 1, paint: 0, speed: 0.45, cells: 40, battery: 18.7 },
  { from: 78, to: 181, floor: 'Mud', price: 3, paint: 0xa0713f, speed: 0.38, cells: 26, battery: 58.5 },
  { from: 181, to: 198, floor: 'Gravel', price: 2, paint: 0x8d93a3, speed: 0.38, cells: 26, battery: 35.7 },
] as const;
const PACE = 22; // cells per second, slow enough to watch
const PAY = 2, REST = 1.5; // seconds: to follow a path until the battery is empty, and to look at a miss
const TRIES = 5; // misses until the attempt ends: enough to try both sides of the right guess, too few to go through them all
const LOOKED = 0x5a78b8, WAITING = 0xc3d3f2; // tints of the signal colour
const { x: STARTX, y: STARTY } = spotsOf(gridFrom(ROOM, CELL), [TRIPS[0].from])[0];

/** The first metres of a path. */
function cut(path: readonly Spot[], metres: number): Spot[] {
  const part = [path[0]];
  for (let i = 1; i < path.length && metres > 0; i++) {
    const a = path[i - 1], b = path[i], leg = distance(a, b), k = Math.min(1, metres / leg);
    part.push({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
    metres -= leg;
  }
  return part;
}

export default defineChallenge({
  hook: 'Searching everywhere is slow. A good guess points the way.',
  goal: 'Tune the guess for each floor: find the cheapest path within the cell limit.',
  why: 'A robot must plan many times a second. A* finds the same path as Dijkstra, but looks at far fewer cells.',
  hints: [
    'With a guess of 0 it spreads out in all directions, like Dijkstra.',
    'With a guess that is too high it runs at the goal and misses the cheapest path.',
    'The best guess is the real price of one cell: 1 on smooth floor, 2 on gravel, 3 in mud.',
  ],
  simplified: 'The planner is slowed down so that you can watch it. The ROS 2 graph is a small copy that runs in your browser.',
  camera: { from: [0, -1.1, 2], look: [0, 0.02, 0] },
  mat: { size: [2.3, 1.3] },
  controls: {
    guess: { type: 'slider', label: 'Guess per cell', min: 0, max: 5, step: 0.5, value: 0, keys: ['KeyA', 'KeyD'] },
    search: { type: 'tap', label: 'Search', key: 'Space' },
  },
  mjcf: bench(`<worldbody>${boxGeoms(wallsOf(gridFrom(ROOM, CELL)))}${roverBody({ x: STARTX, y: STARTY })}</worldbody>
    <actuator>${roverMotors}</actuator>`),
  start({ sim, controls, viz, hud, ros, tell, fail, sfx }) {
    const map = gridFrom(ROOM, CELL), nav = new Navigation({ sim, ros, map });
    const face = viz.face(sim.body('rover_head'), v(0, -0.012, 0.004), 0.027);
    const looked = hud.gauge({ label: 'Cell limit used', unit: '%', min: 0, max: 150, color: 'signal', digits: 0, goal: [0, 100] });
    const price = hud.gauge({ label: 'Battery needed', unit: '%', min: 0, max: 150, color: 'energy', digits: 0, goal: [0, 100] });
    const ground = viz.add(new Tiles(map, 0.002, 0.8)), seen = viz.add(new Tiles(map, 0.004, 0.85));
    const good = viz.add(new Bars(60, 'goal', 0.01, 0.012)), bad = viz.add(new Bars(60, 'danger', 0.01, 0.012));
    const zone = goalMark(viz.zone('disc', v(0.085, 0.085, 0.03), v(0, 0, 0.03)), 0.085);
    const sign = viz.label('', 'signal'), limit = viz.label('', 'signal'), chances = viz.label('', 'danger'), empty = viz.label('battery empty', 'danger');
    empty.visible = false;

    let left = TRIES, high = false; // tries, and whether the last miss came from a guess that was too high
    let trip = 0, search: AStar | null = null, wait = 0, arrivals = 0, count = 0, cost = 0, everywhere = 0, rest = 0;
    let short: { path: Spot[]; metres: number } | null = null; // a path that is too expensive, and how far the battery gets
    const last = { g: 0, w: 0, d: 0 };
    const moves = new Moves(map);
    const plan = () => {
      const { from, to, floor, price: each, paint } = TRIPS[trip];
      ground.wipe();
      if (paint) for (let i = 0; i < map.size; i++) if (map.data[i] === 0) ground.paint(i, paint, 1.1);
      seen.wipe();
      good.wipe();
      seen.paint(from, LOOKED);
      zone.pos.set(map.x(to), map.y(to), 0.03);
      sign.text = `${floor}: ${each} per cell`;
      count = cost = 0;
    };
    plan();
    sign.pos.set(0.72, -0.62, 0.02);
    limit.pos.set(-0.72, -0.62, 0.02);
    chances.pos.set(0, 0.68, 0.02);

    const finish = (found: AStar) => {
      const blind = new AStar(map, found.start, found.goal, 0, () => TRIPS[trip].price);
      while (!blind.done) blind.step();
      everywhere = blind.looked;
      const { battery, speed, to } = TRIPS[trip], spots = spotsOf(map, cellsOf(found));
      search = null;
      cost = found.cost[to];
      if (cost > battery) {
        short = { path: spots, metres: (battery / TRIPS[trip].price) * CELL };
        rest = PAY + REST;
        left--;
        high = true;
        face.mood = 'worried';
        tell(`This path costs ${cost.toFixed(1)}, but the battery holds ${battery}: a cheaper way was missed.`);
        return;
      }
      good.path(spots);
      nav.speed = speed;
      nav.drive(spots);
      face.mood = 'happy';
      viz.pop(`Only ${found.looked} cells!`, zone.pos, 'goal');
      sfx('ding');
    };

    return {
      trip: () => trip,
      ready: () => trip < TRIPS.length && left > 0 && !search && !nav.driving && nav.arrivals === arrivals && rest === 0,
      step(dt) {
        nav.step();
        if (nav.arrivals > arrivals) {
          arrivals = nav.arrivals;
          if (++trip < TRIPS.length) {
            plan();
            tell(`${TRIPS[trip].floor} now: every cell costs ${TRIPS[trip].price}.`);
          }
        }
        if (trip === TRIPS.length) return;
        if (rest > 0) {
          rest = Math.max(0, rest - dt);
          if (short) {
            const paid = cut(short.path, short.metres * Math.min(1, (PAY + REST - rest) / PAY));
            bad.path(paid);
            if (rest < REST && !empty.visible) {
              const { x, y } = paid[paid.length - 1];
              empty.at(v(x, y, 0), 0.12).visible = true;
              face.mood = 'dizzy';
              sfx('thud');
            }
          }
          if (rest === 0 && left === 0) {
            return fail(high ? 'Out of tries. It believed that a cell costs more than it does, and gave up the cheap way.'
              : 'Out of tries. It believed that a cell costs less than it does, and looked everywhere.');
          }
        }
        if (left === 0 && rest === 0) return;
        controls.search.enabled = controls.guess.enabled = !search && !nav.driving && rest === 0;
        const { from, to, price: each, cells } = TRIPS[trip];
        if (controls.search.value && !search && !nav.driving && rest === 0) {
          search = new AStar(map, from, to, controls.guess.value, () => each);
          seen.wipe();
          bad.wipe();
          short = null;
          empty.visible = false;
          count = cost = wait = 0;
          face.mood = 'calm';
          sfx('whoosh', 0.5);
        }
        if (!search) return;
        for (wait += PACE * dt; wait >= 1 && search; wait--) {
          const cell = search.step();
          Object.assign(last, { g: search.cost[cell], w: controls.guess.value, d: moves.straight(cell, to) });
          count = search.looked;
          for (let k = 0; k < search.open.length; k++) seen.paint(search.open[k], WAITING, 0.8);
          seen.paint(cell, LOOKED);
          if (count % 3 === 0) sfx('tap', 0.12);
          if (search.done) finish(search);
          else if (count >= cells) {
            search = null;
            rest = REST;
            left--;
            high = false;
            face.mood = 'worried';
            sfx('fail');
            tell(controls.guess.value < each ? `${cells} cells and still no path: it looks in too many directions.` : `${cells} cells and still no path.`);
          }
        }
      },
      progress: () => trip / TRIPS.length,
      live(n) {
        Object.assign(n, last); // the cell that it looked at last
        n.f = n.g + n.w * n.d;
        n.looked = count;
        n.all = everywhere;
        n.price = n.w;
        return search ? undefined : count > 0 ? { note: 'Last cell' } : { unknown: ['f', 'g', 'd', 'w'] };
      },
      frame() {
        if (trip === TRIPS.length) return;
        looked.set((100 * count) / TRIPS[trip].cells);
        price.set((100 * cost) / TRIPS[trip].battery);
        limit.number(TRIPS[trip].cells - count, 'cells left');
        chances.number(left, left === 1 ? 'try left' : 'tries left');
      },
    };
  },
  *solution(s) {
    const { run, controls } = s, ready = () => run.ready() && controls.search.enabled;
    s.say('No guess at all: it spreads out evenly and runs out of cells.');
    yield s.wait(1);
    yield s.tap('search');
    yield s.wait(0.2);
    yield s.until(ready);
    yield s.wait(1);
    s.say('A guess that is far too high: quick, but the path is not the cheapest.');
    yield s.set('guess', 4, 0.8);
    yield s.tap('search');
    yield s.wait(0.2);
    yield s.until(ready);
    yield s.wait(1.5);
    const lines = ['One cell costs 1, so guess 1.', 'Mud costs 3 per cell, so guess 3.', 'Gravel costs 2 per cell. The old guess is too high now.'];
    for (let trip = 0; trip < TRIPS.length; trip++) {
      yield s.until(() => run.trip() === trip && ready());
      s.say(lines[trip]);
      yield s.set('guess', TRIPS[trip].price, 0.8);
      yield s.tap('search');
      yield s.until(() => run.trip() > trip, 25);
    }
  },
});
