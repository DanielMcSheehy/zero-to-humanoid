import { bench, defineChallenge, QOS, v } from '@kit';
import { Bars, Tiles } from './l7b-plan-draw.ts';
import { boxGeoms, FREE, GridMap, gridFrom, WALL, wallsOf } from './l7b-plan-map.ts';
import type { Box, Spot } from './l7b-plan-map.ts';
import { MapView, publishGrid, rightShare, truthOf, VoteMap } from './l7b-localize-grid.ts';
import { ROOM_TO_TURN, route } from './l7b-localize-route.ts';
import { Autopilot, Base, lidarRover, mapFrame, roverParts, WALL_HEIGHT } from './l7b-localize-rover.ts';
import type { Fan } from './l7b-localize-rover.ts';

const ROOM = [
  '###################',
  '#...#....#........#',
  '#...#....#........#',
  '#...#....#........#',
  '#............##...#',
  '#............##...#',
  '#............##...#',
  '#...##...#........#',
  '#....#...#........#',
  '#....#...#........#',
  '###################',
];
const WALLS = wallsOf(gridFrom(ROOM, 0.1), 0.004), DOOR: Box = { x: 0, y: 0, hx: 0.025, hy: 0.155 };
const FAN: Fan = { rays: 72, view: 360, reach: 0.42, noise: 0.004 };
const START = { x: -0.3, y: 0 };
const NEEDED = 0.97, BATTERY = 6.8; // share of a wing, metres of driving
const FEWEST = 3; // squares in a frontier

export default defineChallenge({
  hook: 'Under the grey lies a building that nobody has mapped yet.',
  goal: 'Send the rover to green edges until both halves are mapped. Mind the battery.',
  why: 'Search robots map caves and ruins this way: always go to the edge between known and unknown.',
  hints: [
    'Green squares are frontiers: free floor right beside the unknown. Put the flag there.',
    'Known places show nothing new and cost battery. You can redirect the rover as it drives.',
    'Finish the near edges before you cross the room, so that you drive no way twice.',
  ],
  simplified: 'The rover is told exactly where it is, and its lidar reaches only 42 cm.',
  camera: { from: [0, -0.95, 1.8], look: [0, 0, 0] },
  mat: { size: [2, 1.2] },
  controls: {
    flag: { type: 'handle', label: 'Flag', at: [START.x, START.y, 0.16], x: [-0.85, 0.85], y: [-0.45, 0.45] },
    go: { type: 'tap', label: 'Go there', key: 'Space' },
  },
  mjcf: bench(`<worldbody>${boxGeoms(WALLS, WALL_HEIGHT)}${lidarRover(START, 90, FAN)}
      <body name="door" pos="0 0 ${WALL_HEIGHT / 2}" gravcomp="1"><joint name="door" type="slide" axis="0 0 1" damping="4"/>
        <geom type="box" size="${DOOR.hx} ${DOOR.hy - 0.006} ${WALL_HEIGHT / 2 - 0.001}" mass=".5" contype="0" conaffinity="0" material="wood"/></body>
    </worldbody>${roverParts(FAN, '<position name="door" joint="door" kp="80" dampratio="1" forcerange="-3 3"/>')}`),
  start({ sim, controls, viz, hud, ros, rng, tell, fail, sfx }) {
    const base = new Base({ sim, ros, rng, fan: FAN, exact: true }), { rover } = base, pilot = new Autopilot(ros, 0.34);
    const face = viz.face(sim.body('rover_head'), v(0, -0.012, 0.004), 0.027), door = sim.actuator('door');
    const grid = new VoteMap(38, 22, 0.05), { map } = grid, blocked = new GridMap(38, 22, 0.05);
    const slam = mapFrame(ros, '/slam_toolbox'), origin = { x: 0, y: 0, yaw: 0 };
    publishGrid(slam.node, grid, 0.3);
    for (let i = 0; i < map.size; i++) if (Math.hypot(map.x(i) - START.x, map.y(i) - START.y) < 0.09) grid.vote(i, -2);
    slam.node.subscribe('/scan', 'sensor_msgs/msg/LaserScan', () => grid.scan(base.odom, base, FAN), { reliability: 'best_effort' });
    slam.node.timer(0.1, () => slam.send(origin));

    const view = new MapView(grid, WALL_HEIGHT + 0.012);
    for (const layer of view.layers) viz.add(layer);
    const edges = viz.add(new Tiles(map, 0.006, 0.95));
    edges.renderOrder = 2; // above the white floor, or the green is washed out
    const path = viz.add(new Bars(60, 'goal', 0.005, 0.012));
    const halves = [0, 1].map((half) => truthOf(map, half ? WALLS : [...WALLS, DOOR], (x) => (half ? x > 0.06 : x < -0.04)));
    const gauges = ['Left half mapped', 'Right half mapped'].map((label) => hud.gauge({ label, unit: '%', min: 0, max: 100, color: 'signal', goal: [NEEDED * 100, 100] }));
    const battery = hud.gauge({ label: 'Battery', unit: '%', min: 0, max: 100, color: 'energy' });

    // --- /explore: finds the frontiers, groups of free squares that touch unknown ones ---
    const frontiers: { x: number; y: number; size: number }[] = [], edge = new Uint8Array(map.size), stack: number[] = [], group: number[] = [];
    const unknown = (i: number) => !grid.known(i);
    const findFrontiers = () => {
      frontiers.length = 0;
      edges.wipe();
      for (let i = 0; i < map.size; i++) {
        const col = i % map.cols, row = Math.floor(i / map.cols);
        edge[i] = +(grid.free(i) && col > 0 && row > 0 && col < map.cols - 1 && row < map.rows - 1
          && (unknown(i - 1) || unknown(i + 1) || unknown(i - map.cols) || unknown(i + map.cols)));
      }
      for (let i = 0; i < map.size; i++) {
        if (!edge[i]) continue;
        stack.push(i);
        edge[i] = 0;
        group.length = 0;
        while (stack.length) {
          const at = stack.pop()!;
          group.push(at);
          for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
            const next = at + dr * map.cols + dc; // an edge square is never on the border
            if (!edge[next]) continue;
            edge[next] = 0;
            stack.push(next);
          }
        }
        if (group.length < FEWEST) continue;
        let x = 0, y = 0;
        for (const at of group) {
          edges.paint(at, 0x1fae63);
          x += map.x(at) / group.length;
          y += map.y(at) / group.length;
        }
        frontiers.push({ x, y, size: group.length });
      }
    };
    ros.node('/explore').subscribe('/map', 'nav_msgs/msg/OccupancyGrid', findFrontiers, QOS.latched);

    /** Plans over squares that are known to be free, with room for the rover beside the full ones. */
    const plan = (to: Readonly<Spot>) => {
      const room = ROOM_TO_TURN + map.cell / 2, r = Math.ceil(room / map.cell);
      for (let i = 0; i < map.size; i++) blocked.data[i] = grid.free(i) ? FREE : WALL;
      for (let i = 0; i < map.size; i++) {
        if (!grid.full(i)) continue;
        for (let dr = -r; dr <= r; dr++) for (let dc = -r; dc <= r; dc++) {
          const col = (i % map.cols) + dc, row = Math.floor(i / map.cols) + dr;
          if (Math.hypot(dc, dr) * map.cell < room && col >= 0 && row >= 0 && col < map.cols && row < map.rows) blocked.data[row * map.cols + col] = WALL;
        }
      }
      return route(blocked, rover.pos, to);
    };
    const drive = () => {
      const way = plan(goal);
      if (way.length === 0) return false;
      path.path(way);
      pilot.go(way);
      return true;
    };
    const goal = { x: 0, y: 0 }, last = v(0, 0, 0).copy(rover.pos), share = [0, 0];
    let half = 0, left = BATTERY, wait = 0, again = 0, ended = false, knew = 0;
    const known = () => {
      let n = 0;
      for (let i = 0; i < map.size; i++) n += +grid.known(i);
      return n;
    };
    // For the lesson: what the map knew when the trip began, metres driven on it, how many there were, and the most squares per metre.
    let before = 0, trip = 0, trips = 0, best = 0;
    const found = () => Math.max(0, known() - before);
    const rate = () => (trip > 0.1 ? found() / trip : 0);
    return {
      frontiers, driving: () => pilot.driving, half: () => half, left: () => left,
      step(dt) {
        base.step(dt);
        const moved = Math.hypot(rover.pos.x - last.x, rover.pos.y - last.y);
        if (moved > 0.002) {
          left = Math.max(0, left - moved);
          trip += moved;
          last.copy(rover.pos);
        }
        controls.go.enabled = !ended;
        if (ended) return;
        if (left === 0) {
          ended = true;
          pilot.stop();
          face.mood = 'dizzy';
          return fail('Battery empty. Drive only to green edges, and finish the near ones first.');
        }
        if (controls.go.value) {
          goal.x = controls.flag.value.x;
          goal.y = controls.flag.value.y;
          knew = known();
          again = 0.6;
          if (drive()) {
            sfx('whoosh');
            best = Math.max(best, rate());
            before = knew;
            trip = 0;
            trips++;
          } else tell('No known way leads there yet.');
        } else if (pilot.driving && (again -= dt) <= 0) {
          again = 0.6;
          if (!drive()) pilot.stop();
        }
        if (knew > 0 && !pilot.driving) {
          if (known() - knew < 8) tell('Nothing new here. The unknown begins at the green squares.');
          knew = 0;
          path.wipe();
        }
        if ((wait -= dt) > 0) return;
        wait = 0.1;
        share[0] = Math.max(share[0], rightShare(grid, halves[0]));
        share[1] = half ? rightShare(grid, halves[1]) : 0;
        if (share[half] < NEEDED) return;
        sfx('ding');
        viz.pop(half ? 'All mapped' : 'Left half mapped', rover.pos, 'goal');
        half++;
        face.mood = 'happy';
        if (half === 2) {
          ended = true;
          pilot.stop();
          return;
        }
        door.ctrl = -WALL_HEIGHT - 0.01;
        tell('The door sinks into the floor. Behind it: new frontiers.');
        for (let i = 0; i < map.size; i++) if (Math.abs(map.x(i)) < 0.07 && Math.abs(map.y(i)) < 0.14) grid.forget(i);
      },
      progress: () => (half === 2 ? 1 : (half + 0.98 * share[half] / NEEDED) / 2),
      live(n) {
        n.n = found();
        n.d = Math.max(0.01, trip);
        n.g = n.n / n.d;
        n.left = left;
        n.driven = BATTERY - left;
        n.all = known();
        n.trips = trips;
        n.best = Math.max(best, rate());
        if (trips === 0) return { unknown: ['g', 'n', 'd'] };
        return { note: pilot.driving ? 'This trip' : 'Last trip' };
      },
      frame() {
        view.update();
        for (let i = 0; i < 2; i++) gauges[i].set(Math.floor(share[i] * 100));
        battery.set((100 * left) / BATTERY);
        if (!ended) face.mood = left < BATTERY * 0.2 ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    const { run } = s, rover = s.sim.body('rover');
    s.say('Green squares lie beside the unknown. Send the rover to one.');
    yield s.wait(1.5);
    for (let trip = 0, half = 0; run.half() < 2 && trip < 40; trip++) {
      if (run.half() > half) {
        half = 1;
        s.say('The door is open. Its frontier leads to the other half.');
        yield s.wait(1.2);
      } else if (trip === 1) s.say('Near edges first, big ones before small ones.');
      let best = run.frontiers[0], most = -Infinity;
      for (const f of run.frontiers) {
        const worth = Math.min(f.size, 8) * 0.03 - Math.hypot(f.x - rover.pos.x, f.y - rover.pos.y);
        if (worth > most) [best, most] = [f, worth];
      }
      if (!best) {
        yield s.wait(0.4);
        continue;
      }
      yield s.set('flag', [best.x, best.y, 0.16], 0.4);
      yield s.tap('go');
      yield s.wait(0.3);
      const { x, y } = best, from = half;
      yield s.until(() => !run.driving() || run.half() > from || !run.frontiers.some((f) => Math.hypot(f.x - x, f.y - y) < 0.2));
    }
    yield s.wait(0.5);
  },
});
