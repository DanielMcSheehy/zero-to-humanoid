import { Mesh, MeshBasicMaterial, RingGeometry } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { Bars } from './l7b-plan-draw.ts';
import { boxGeoms, GridMap } from './l7b-plan-map.ts';
import type { Box } from './l7b-plan-map.ts';
import { Navigation, ROVER_RADIUS, roverBody, roverMotors } from './l7b-plan-rover.ts';
import { Dots } from './l7b-follow-draw.ts';
import { RoadMap } from './l7b-follow-roadmap.ts';

const HALF = { x: 1.1, y: 0.6 }; // half the size of the building
const WALLS: Box[] = [-0.37, 0.37].flatMap((x) => [
  { x, y: 0, hx: 0.03, hy: 0.21 }, { x, y: 0.54, hx: 0.03, hy: 0.06 }, { x, y: -0.54, hx: 0.03, hy: 0.06 },
]);
const RIM: Box[] = [
  { x: 0, y: HALF.y + 0.015, hx: HALF.x + 0.03, hy: 0.015 }, { x: 0, y: -HALF.y - 0.015, hx: HALF.x + 0.03, hy: 0.015 },
  { x: HALF.x + 0.015, y: 0, hx: 0.015, hy: HALF.y }, { x: -HALF.x - 0.015, y: 0, hx: 0.015, hy: HALF.y },
];
/** Four doors. In every round one door of each wall is open. */
const DOORS: Box[] = [
  { x: -0.37, y: 0.345, hx: 0.022, hy: 0.133 }, { x: -0.37, y: -0.345, hx: 0.022, hy: 0.133 },
  { x: 0.37, y: 0.345, hx: 0.022, hy: 0.133 }, { x: 0.37, y: -0.345, hx: 0.022, hy: 0.133 },
];
const STATIONS = [{ x: -0.85, y: -0.35 }, { x: 0, y: 0.05 }, { x: 0.85, y: 0.35 }];
const ROUNDS = [{ open: [0, 3], orders: [2, 0] }, { open: [1, 2], orders: [2, 1] }];
const ROOM = ROVER_RADIUS + 0.017; // metres: room for the rover, and for cutting a corner a little
const SHUT = 0.045, SUNK = -0.06; // height of a door's middle
const POINTS = 80, RATE = 14, RING = 0.15; // points per round, per second, and how far (m) they scatter
const PASS = { x: 0.03 + ROOM, y: 0.135 - ROOM }; // half the size of the strip in a doorway where the middle of the rover fits

export default defineChallenge({
  hook: 'Scatter points once, and every later trip has its roads ready.',
  goal: 'Join all three stations in one road map. Then repair it when the doors change.',
  why: 'One road map serves many trips. Robot arms in a fixed work cell plan this way, over and over.',
  hints: [
    'A point links itself to near points that it can see. Points in a wall are wasted.',
    'Few points fall in a narrow door by luck. Move the ring to an open door and scatter there.',
    'Make a chain: station A, open door, station B, open door, station C.',
  ],
  simplified: 'Real planners scatter the points by themselves; here you choose where. The ROS 2 graph is a small copy in your browser.',
  camera: { from: [0, -1.1, 2], look: [0, 0.02, 0] },
  mat: { size: [2.4, 1.4] },
  seed: 5,
  controls: {
    ring: { type: 'handle', label: 'Where', at: [0, -0.3, 0.03], x: [-1, 1], y: [-0.5, 0.5] },
    scatter: { type: 'hold', label: 'Scatter points', key: 'Space' },
  },
  mjcf: bench(`<worldbody>${boxGeoms(WALLS, 0.09)}${boxGeoms(RIM, 0.03, 'wood')}${roverBody(STATIONS[0], 90)}
    ${DOORS.map(({ x, y, hx, hy }, i) => `<body name="door${i}" mocap="true" pos="${x} ${y} ${SHUT}"><geom type="box" size="${hx} ${hy} .04" material="rose"/></body>`).join('')}
  </worldbody><actuator>${roverMotors}</actuator>`),

  start({ sim, controls, viz, hud, ros, rng, tell, fail, sfx }) {
    const map = new GridMap(44, 24, 0.05), nav = new Navigation({ sim, ros, map }), { ring, scatter } = controls;
    const roads = new RoadMap({ radius: ROOM, reach: 0.4, most: 6 }), { nodes, links, group } = roads;
    const doors = DOORS.map((_, i) => sim.body(`door${i}`)), place = v(0, 0, 0);
    const face = viz.face(sim.body('rover_head'), v(0, -0.012, 0.004), 0.027);
    const left = hud.gauge({ label: 'Points left', min: 0, max: POINTS, color: 'signal', digits: 0 });
    const joined = hud.gauge({ label: 'Stations joined', min: 0, max: 3, color: 'signal', digits: 0, goal: [2.9, 3] });
    const lines = viz.add(new Bars(700, 'signal', 0.003, 0.006)), route = viz.add(new Bars(100, 'goal', 0.01, 0.012));
    const dots = viz.add(new Dots(2 * POINTS + 3, 0.012)), lost = viz.add(new Dots(2 * POINTS, 0.008));
    const circle = viz.add(new Mesh(new RingGeometry(RING - 0.008, RING, 64), new MeshBasicMaterial({ color: QUANTITY.player, transparent: true, opacity: 0.9, depthWrite: false })));
    const zone = viz.zone('disc', v(0.085, 0.085, 0.03), v(0, 0, -1));
    STATIONS.forEach(({ x, y }, i) => {
      viz.add(new Mesh(new RingGeometry(0.075, 0.085, 48), new MeshBasicMaterial({ color: QUANTITY.goal }))).position.set(x, y, 0.003);
      viz.label('ABC'[i], 'goal').at(v(x, y, 0.1));
    });
    let round = 0, order = -1, at = 0, points = POINTS, credit = 0, arrivals = 0, wasted = 0, linked = 1, ended = false;
    let walls: Box[] = [], kept = 0; // links that outlive the change of the doors
    const used = [0, 0];

    const draw = () => {
      lines.wipe();
      links.forEach(({ a, b }, i) => lines.set(i, nodes[a], nodes[b]));
      nodes.forEach(({ x, y }, i) => dots.set(i, x, y, 0.012, i < 3 ? QUANTITY.goal : group[i] === group[at] ? QUANTITY.signal : 0x9aa6c4));
      linked = STATIONS.filter((_, i) => group[i] === group[at]).length;
    };
    const turnDoors = () => {
      const { open } = ROUNDS[round];
      walls = [...WALLS, ...DOORS.filter((_, i) => !open.includes(i))];
      map.data.fill(0);
      map.fill(walls);
      nav.publishMap();
    };
    turnDoors();
    for (const station of STATIONS) roads.add({ ...station }, walls);
    draw();

    const drop = () => {
      const angle = rng.range(0, 2 * Math.PI), far = RING * Math.sqrt(rng.next());
      const x = ring.value.x + far * Math.cos(angle), y = ring.value.y + far * Math.sin(angle);
      points--;
      used[round]++;
      const inside = Math.abs(x) < HALF.x - ROOM && Math.abs(y) < HALF.y - ROOM;
      if (!inside || !roads.add({ x, y }, walls)) {
        lost.set(wasted++, x, y, 0.1, QUANTITY.danger);
        return;
      }
      const before = linked;
      draw();
      sfx(linked > before ? 'pop' : 'tap', linked > before ? 0.6 : 0.12);
      if (linked === 3) deliver(0);
    };
    /** Every order is only a search along links that are there already. */
    const deliver = (next: number) => {
      order = next;
      const to = ROUNDS[round].orders[order], path = roads.path(at, to);
      if (order === 0) tell('One road map. Now every order only needs a search along its links.');
      else viz.pop('0 new points', zone.pos, 'goal');
      zone.pos.set(STATIONS[to].x, STATIONS[to].y, 0.03);
      route.path(path);
      nav.speed = 0.7;
      nav.drive(path);
      at = to;
      face.mood = 'happy';
      sfx('ding');
    };

    return {
      round: () => round,
      planning: () => round < ROUNDS.length && order < 0,
      step(dt) {
        nav.step();
        const open = round < ROUNDS.length ? ROUNDS[round].open : ROUNDS[1].open;
        for (let i = 0; i < doors.length; i++) {
          const { x, y, z } = doors[i].pos, to = open.includes(i) ? SUNK : SHUT;
          if (z !== to) doors[i].place(place.set(x, y, z + Math.max(-0.2 * dt, Math.min(0.2 * dt, to - z))));
        }
        if (nav.arrivals > arrivals) {
          arrivals = nav.arrivals;
          if (order + 1 < ROUNDS[round].orders.length) deliver(order + 1);
          else {
            order = -1;
            route.wipe();
            zone.pos.setZ(-1);
            if (++round < ROUNDS.length) {
              points = POINTS;
              turnDoors();
              roads.recheck(walls);
              kept = links.length;
              draw();
              face.mood = 'worried';
              sfx('thud');
              tell('Other doors are open now. Links through the shut doors are gone, the rest stays.');
            }
          }
        }
        const busy = ended || order >= 0 || round === ROUNDS.length;
        ring.enabled = scatter.enabled = !busy;
        if (busy || !scatter.value) return;
        for (credit += RATE * dt; credit >= 1 && order < 0; credit--) {
          if (points > 0) {
            drop();
            continue;
          }
          ended = true;
          face.mood = 'worried';
          return fail('No points left, and a station is still cut off. Aim at the open doors.');
        }
      },
      live(n) {
        let inside = 0; // of 200 spots in the ways through the open doors, those in the ring
        for (const i of ROUNDS[Math.min(round, ROUNDS.length - 1)].open) for (let k = 0; k < 100; k++) {
          const x = DOORS[i].x + PASS.x * (((k % 10) - 4.5) / 5), y = DOORS[i].y + PASS.y * ((Math.floor(k / 10) - 4.5) / 5);
          if (Math.hypot(x - ring.value.x, y - ring.value.y) < RING) inside++;
        }
        n.n = points;
        n.d = (4 * PASS.x * PASS.y * inside) / 100;
        n.A = Math.PI * RING ** 2;
        n.k = (n.n * n.d) / n.A;
        n.first = used[0];
        n.second = used[1];
        n.links = kept;
        n.trip = order >= 0 || round === ROUNDS.length ? 1 : 0;
        if (n.trip) return { note: 'Map is ready' };
      },
      progress: () => (round + (order >= 0 ? (order + 1) / 3 : 0)) / ROUNDS.length,
      frame() {
        left.set(points);
        joined.set(linked);
        circle.visible = !ended && order < 0 && round < ROUNDS.length;
        circle.position.set(ring.value.x, ring.value.y, 0.005);
      },
    };
  },

  *solution(s) {
    const { run, controls } = s;
    const chains = [
      [[-0.75, -0.1], [-0.6, 0.2], [-0.37, 0.345], [-0.15, 0.2], [0.1, -0.2], [0.37, -0.345], [0.6, -0.15], [0.75, 0.15]],
      [[0.37, 0.345], [0.12, 0.25], [-0.37, -0.345], [-0.15, -0.15], [-0.62, -0.3]],
    ];
    for (let round = 0; round < ROUNDS.length; round++) {
      yield s.until(() => run.round() === round && run.planning() && controls.ring.enabled, 1);
      s.say(round ? 'The rooms keep their roads. Only the doors need new points.' : 'Points link up where they can see each other. A chain towards the open door.');
      for (const [x, y] of [...chains[round], ...chains[round]]) {
        if (!run.planning()) break;
        yield s.set('ring', [x, y, 0.03], 0.5);
        yield s.hold('scatter', 0.32);
      }
      s.say(round ? 'Repaired with a few points.' : 'All joined. The search for each order is quick now.');
      yield s.until(() => run.round() > round, 30);
    }
  },
});
