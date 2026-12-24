import { CircleGeometry, Mesh, MeshBasicMaterial, RingGeometry } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { Bars, goalMark } from './l7b-plan-draw.ts';
import { boxGeoms, distance, FREE, GridMap, WALL } from './l7b-plan-map.ts';
import type { Box } from './l7b-plan-map.ts';
import { Navigation, roverBody, roverMotors } from './l7b-plan-rover.ts';

const JUNCTIONS = [
  { x: -0.95, y: -0.1 }, { x: -0.55, y: 0.42 }, { x: -0.5, y: -0.42 }, { x: -0.2, y: 0.02 }, { x: 0.1, y: 0.45 },
  { x: 0.15, y: -0.42 }, { x: 0.45, y: 0.08 }, { x: 0.92, y: 0.42 }, { x: 0.9, y: -0.35 },
];
const ROAD = 1, SAND = 2.5; // battery per 10 cm
/** Roads between two junctions. Sand lies on the ones that look like short cuts. */
const ROADS = ([
  [0, 1, ROAD], [0, 2, ROAD], [0, 3, SAND], [1, 3, ROAD], [1, 4, ROAD], [2, 5, ROAD], [2, 3, ROAD], [3, 5, ROAD],
  [3, 6, SAND], [4, 6, ROAD], [4, 7, ROAD], [5, 8, SAND], [5, 6, ROAD], [6, 7, ROAD], [6, 8, ROAD],
] as const).map(([a, b, ground]) => {
  const length = distance(JUNCTIONS[a], JUNCTIONS[b]);
  return { a, b, ground, length, cost: Math.round(length * 10 * ground) };
});
const TRIPS = [{ from: 0, to: 8, battery: 25 }, { from: 8, to: 1, battery: 18 }]; // the lowest costs there are
const SLACK = 0.8; // battery to spare for turning
const HOUSES: Box[] = [
  [-0.57, 0.11, 0.06], [-0.56, -0.18, 0.05], [-0.22, 0.29, 0.06], [0.14, 0.18, 0.05], [0.12, -0.12, 0.06], [-0.19, -0.27, 0.045],
  [0.49, 0.3, 0.04], [0.5, -0.17, 0.05], [0.77, 0.05, 0.07],
].map(([x, y, half]) => ({ x, y, hx: half, hy: half }));

/** /map: free along the roads, everything else is taken. */
function townMap(): GridMap {
  const map = new GridMap(44, 26, 0.05);
  for (let i = 0; i < map.size; i++) {
    const x = map.x(i), y = map.y(i);
    map.data[i] = ROADS.some(({ a, b, length }) => {
      const p = JUNCTIONS[a], q = JUNCTIONS[b], dx = (q.x - p.x) / length, dy = (q.y - p.y) / length;
      const along = Math.min(length, Math.max(0, (x - p.x) * dx + (y - p.y) * dy));
      return Math.hypot(p.x + dx * along - x, p.y + dy * along - y) < 0.07;
    }) ? FREE : WALL;
  }
  return map;
}

const roads = ROADS.map(({ a, b, ground, length }) => {
  const p = JUNCTIONS[a], q = JUNCTIONS[b], turn = (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI;
  return `<geom type="box" size="${length / 2} .05 .001" pos="${(p.x + q.x) / 2} ${(p.y + q.y) / 2} ${ground === SAND ? 0.0012 : 0.001}"
    euler="0 0 ${turn}" contype="0" conaffinity="0" material="${ground === SAND ? 'wood' : 'stone'}"/>`;
}).join('');

export default defineChallenge({
  hook: 'The short cut runs through sand. Which way really costs least?',
  goal: 'Always visit the junction with the lowest number, until you reach the goal.',
  why: 'Nav2, the navigation part of ROS 2, plans like this. Cheapest first means that no better way is missed.',
  hints: [
    'Drag the yellow scout onto a junction that shows a number, and stay a moment.',
    'The number is the battery needed to get there. Sand costs 2.5 times as much as road.',
    'Look at all open numbers, also those far from the goal. Visit the smallest one.',
  ],
  simplified: 'Battery use is counted per metre of road or sand. The ROS 2 graph is a small copy that runs in your browser.',
  camera: { from: [0, -1.05, 2], look: [0, 0.02, 0] },
  mat: { size: [2.3, 1.3] },
  controls: { scout: { type: 'handle', label: 'Scout', at: [-0.8, -0.35, 0.03], x: [-1.05, 1.05], y: [-0.55, 0.55] } },
  mjcf: bench(`<worldbody>${roads}${boxGeoms(HOUSES, 0.08, 'mint')}${roverBody(JUNCTIONS[0], 0)}</worldbody>
    <actuator>${roverMotors}</actuator>`),
  start({ sim, controls, viz, hud, ros, tell, fail, sfx }) {
    const nav = new Navigation({ sim, ros, map: townMap() }), { rover } = nav, { scout } = controls;
    const face = viz.face(sim.body('rover_head'), v(0, -0.012, 0.004), 0.027);
    const battery = hud.gauge({ label: 'Battery', min: 0, max: 26, color: 'energy', digits: 1 });
    const zone = goalMark(viz.zone('disc', v(0.09, 0.09, 0.03), v(0, 0, 0.03)), 0.09);
    const wave = viz.add(new Bars(2 * ROADS.length, 'signal', 0.011, 0.004)), route = viz.add(new Bars(JUNCTIONS.length, 'goal', 0.012, 0.012));
    const ring = viz.add(new Mesh(new RingGeometry(0.07, 0.085, 40), new MeshBasicMaterial({ color: QUANTITY.player })));
    const spots = JUNCTIONS.map(({ x, y }) => {
      const disc = viz.add(new Mesh(new CircleGeometry(0.055, 32), new MeshBasicMaterial()));
      disc.position.set(x, y, 0.006);
      return { label: viz.label('', 'signal').at(disc.position, 0.15), paint: disc.material };
    });

    let trip = 0, charge = 0, used = 0, front = 0, target = 0, dwell = 0, over = -1, looked = 0, finished = 0, paid = 0, gambles = 0, arrivals = 0, ended = false;
    const cost = JUNCTIONS.map(() => Infinity), via = JUNCTIONS.map(() => -1), closed = JUNCTIONS.map(() => false);
    const tip = { x: 0, y: 0 }, rest = { x: 0, y: 0 };
    const path: { x: number; y: number }[] = [], legs: (typeof ROADS)[number][] = [];

    const show = (i: number) => {
      const { label, paint } = spots[i], open = !closed[i] && cost[i] < Infinity;
      label.visible = closed[i] || open;
      label.text = `${cost[i]}${closed[i] ? ' ✓' : ''}`;
      paint.color.setHex(closed[i] ? QUANTITY.signal : open ? 0xffffff : 0xb9c1cf);
    };
    const cheapest = () => {
      let least = Infinity;
      for (let i = 0; i < cost.length; i++) if (!closed[i]) least = Math.min(least, cost[i]);
      return least;
    };
    /** The step at the heart of Dijkstra: this junction is final, and its neighbours get a price. */
    const visit = (i: number) => {
      const least = cheapest();
      if (cost[i] > least) {
        gambles++;
        spots[i].label.color = 'danger';
        tell(`${cost[i]} is a gamble: ${least} was still open. A cheaper way in may turn up too late.`);
        sfx('thud', 0.5);
      } else sfx('pop', 0.6);
      closed[i] = true;
      target = Math.max(target, cost[i]);
      show(i);
      for (const road of ROADS) {
        if (road.a !== i && road.b !== i) continue;
        const next = road.a === i ? road.b : road.a, price = cost[i] + road.cost;
        if (price >= cost[next]) continue;
        if (closed[next]) {
          tell(`Too late: ${price} is a cheaper way to ${cost[next]}, but that junction is closed.`);
          continue;
        }
        cost[next] = price;
        via[next] = i;
        show(next);
      }
      if (i === TRIPS[trip].to) leave();
    };
    const leave = () => {
      const { to } = TRIPS[trip];
      looked = to;
      finished = closed.filter(Boolean).length;
      paid = cost[to];
      path.length = legs.length = 0;
      for (let i = to; i >= 0; i = via[i]) {
        path.unshift(JUNCTIONS[i]);
        if (via[i] >= 0) legs.unshift(ROADS.find(({ a, b }) => (a === i && b === via[i]) || (b === i && a === via[i]))!);
      }
      route.path(path);
      nav.drive(path);
      sfx('whoosh');
      if (trip === 0 && gambles === 0) tell('The way goes out on the topic /plan, and the rover follows it. Tap ROS 2 to look.');
    };
    const plan = () => {
      const { from, to, battery: full } = TRIPS[trip];
      cost.fill(Infinity);
      via.fill(-1);
      closed.fill(false);
      charge = full + SLACK;
      used = front = target = gambles = 0;
      route.wipe();
      zone.pos.set(JUNCTIONS[to].x, JUNCTIONS[to].y, 0.03);
      cost[from] = 0;
      for (let i = 0; i < cost.length; i++) {
        spots[i].label.color = 'signal';
        show(i);
      }
      visit(from);
    };
    plan();

    return {
      closed, cost, trip: () => trip, planning: () => !nav.driving && !ended,
      step(dt) {
        const before = nav.driven;
        nav.step();
        front = Math.min(target, front + 14 * dt);
        if (ended) return;
        scout.enabled = !nav.driving;
        if (nav.driving) {
          const { cost: price, length, ground } = legs[Math.min(nav.leg, legs.length - 1)];
          used += ((nav.driven - before) * price) / length;
          nav.speed = ground === SAND ? 0.2 : 0.4;
          if (used > charge) {
            ended = true;
            nav.speed = 0;
            face.mood = 'dizzy';
            fail('Battery empty: a cheaper way was still open when you closed a junction.');
          }
          return;
        }
        if (nav.arrivals > arrivals) {
          arrivals = nav.arrivals;
          if (gambles > 0) {
            ended = true;
            return fail('It arrived, but by luck: you closed a junction while a lower number was open.');
          }
          viz.pop('Cheapest way!', rover.pos, 'goal');
          sfx('ding');
          face.mood = 'happy';
          if (++trip === TRIPS.length) ended = true;
          else {
            plan();
            tell('A new trip from here. Every number starts again.');
          }
          return;
        }
        let near = -1;
        for (let i = 0; i < JUNCTIONS.length; i++) if (distance(JUNCTIONS[i], scout.value) < 0.13) near = i;
        // Only a scout that rests here counts, not one that is dragged across on its way.
        const resting = distance(rest, scout.value) < 0.03;
        if (!resting) Object.assign(rest, { x: scout.value.x, y: scout.value.y });
        dwell = near === over && resting ? dwell + dt : 0;
        over = near;
        if (near >= 0 && cost[near] < Infinity) looked = near;
        if (near < 0 || closed[near] || dwell < 0.3 || dwell - dt >= 0.3) return;
        if (cost[near] < Infinity) visit(near);
        else tell('No price yet: first visit a junction next to it.');
      },
      progress: () => trip / TRIPS.length,
      live(n) {
        // The junction under the scout: where does its number come from?
        const from = via[looked];
        n.n = cost[looked];
        n.c = from < 0 ? 0 : cost[from];
        n.r = n.n - n.c;
        n.open = cost.filter((price, i) => price < Infinity && !closed[i]).length;
        n.goal = paid;
        n.closed = finished;
        return from < 0 ? { unknown: ['n', 'c', 'r'] } : undefined;
      },
      frame() {
        ring.visible = scout.enabled;
        ring.position.set(scout.value.x, scout.value.y, 0.006);
        battery.set(Math.max(0, charge - used));
        // The wave runs along the roads: as far from the start as the highest price that is final.
        for (let i = 0; i < ROADS.length; i++) {
          const { a, b, cost: price } = ROADS[i], p = JUNCTIONS[a], q = JUNCTIONS[b];
          const fromA = closed[a] ? Math.min(1, Math.max(0, (front - cost[a]) / price)) : 0;
          const fromB = closed[b] ? Math.min(1 - fromA, Math.max(0, (front - cost[b]) / price)) : 0;
          tip.x = p.x + (q.x - p.x) * fromA;
          tip.y = p.y + (q.y - p.y) * fromA;
          wave.set(2 * i, p, tip);
          tip.x = q.x + (p.x - q.x) * fromB;
          tip.y = q.y + (p.y - q.y) * fromB;
          wave.set(2 * i + 1, q, tip);
        }
      },
    };
  },
  *solution(s) {
    s.say('Each open number is the battery needed to get there.');
    yield s.wait(1);
    const lines = ['Lowest number first, even if it leads away from the goal.', 'New start, new numbers. The same rule.'];
    for (let trip = 0; trip < TRIPS.length; trip++) {
      yield s.until(() => s.run.trip() === trip && s.run.planning() && s.controls.scout.enabled);
      s.say(lines[trip]);
      while (s.run.planning()) {
        const { cost, closed } = s.run;
        let next = -1;
        // On a tie the goal comes first: nothing cheaper is left.
        for (let i = 0; i < cost.length; i++) {
          if (!closed[i] && (next < 0 || cost[i] < cost[next] || (cost[i] === cost[next] && i === TRIPS[trip].to))) next = i;
        }
        yield s.set('scout', [JUNCTIONS[next].x, JUNCTIONS[next].y, 0.03], 0.6);
        yield s.until(() => closed[next]);
      }
      s.say('The goal is the lowest number left, so no cheaper way exists.');
      yield s.until(() => s.run.trip() > trip, 20);
    }
  },
});
