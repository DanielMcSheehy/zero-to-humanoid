import { bench, defineChallenge, v } from '@kit';
import { boxGeoms, gridFrom, wallsOf } from './l7b-plan-map.ts';
import type { Box } from './l7b-plan-map.ts';
import { MapView, publishGrid, rightShare, sees, truthOf, VoteMap } from './l7b-localize-grid.ts';
import { Base, lidarRover, mapFrame, roverParts, steer, teleop, truePose, WALL_HEIGHT } from './l7b-localize-rover.ts';
import type { Fan } from './l7b-localize-rover.ts';

const ROOM = [
  '################',
  '#......#.......#',
  '#......#.......#',
  '#......#...##..#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#...#.....#....#',
  '#...#.....#....#',
  '#...#.....#....#',
  '################',
];
const BIG = 0.1, CELL = 0.05; // metres: one letter above, one square of the map
const WALLS = wallsOf(gridFrom(ROOM, BIG), 0.004);
/** Boxes that get moved behind the rover's back: where each stands, and how far it moves along x. */
const CRATES = [{ x: -0.55, y: 0.4, by: 0.2 }, { x: 0.55, y: -0.4, by: -0.2 }];
const HALF = 0.048;
const FAN: Fan = { rays: 27, view: 62, reach: 1.1, noise: 0.006 };
const NEEDED = 0.95; // share of squares that must be right
const START = { x: -0.1, y: 0 };

export default defineChallenge({
  hook: 'Grey squares: nobody knows. The rover maps with a beam like a torch.',
  goal: `Look around until ${NEEDED * 100} % of the map is right. Then a box moves: fix the map.`,
  why: 'Nav2 plans on exactly such a grid: free, full or unknown. Old squares stay wrong until a beam looks again.',
  hints: [
    'Beams stop at walls. Drive around corners to see what is behind.',
    'Dark lids are full squares, white floor is free. Turn on the spot to sweep the beam.',
    'After the box has moved, find a dark lid with nothing below it. Look there for a second.',
  ],
  simplified: 'The rover is told exactly where it is, so only the map is new to it. Hidden rails move the boxes.',
  camera: { from: [0, -0.95, 1.75], look: [0, -0.02, 0] },
  mat: { size: [1.75, 1.25] },
  controls: { drive: { type: 'pad', label: 'Drive', keys: 'arrows' } },
  mjcf: bench(`<worldbody>${boxGeoms(WALLS, WALL_HEIGHT)}${lidarRover(START, 0, FAN)}
      ${CRATES.map(({ x, y }, i) => `<body name="crate${i}" pos="${x} ${y} ${HALF}"><joint name="crate${i}" type="slide" axis="1 0 0" damping="5"/>
        <geom type="box" size="${HALF} ${HALF} ${HALF}" mass=".4" friction=".2" material="card"/><geom type="box" size=".012 ${HALF + 0.0005} ${HALF + 0.0005}" mass=".01" contype="0" conaffinity="0" material="wood"/></body>`).join('')}
    </worldbody>${roverParts(FAN, CRATES.map((_, i) => `<position name="crate${i}" joint="crate${i}" kp="60" dampratio="1" forcerange="-8 8"/>`).join(''))}`),
  start({ sim, controls, viz, hud, ros, rng, tell, sfx }) {
    const base = new Base({ sim, ros, rng, fan: FAN, exact: true, every: 0.08 }), { rover } = base;
    const face = viz.face(sim.body('rover_head'), v(0, -0.012, 0.004), 0.027);
    teleop(ros, controls.drive);
    const grid = new VoteMap(ROOM[0].length * 2, ROOM.length * 2, CELL), { map } = grid;
    const slam = mapFrame(ros, '/slam_toolbox'), origin = { x: 0, y: 0, yaw: 0 }, here = truePose(rover, { x: 0, y: 0, yaw: 0 });
    publishGrid(slam.node, grid);
    // The rover stands here, so the squares under it are free.
    for (let i = 0; i < map.size; i++) if (Math.hypot(map.x(i) - START.x, map.y(i) - START.y) < 0.09) grid.vote(i, -2);
    slam.node.subscribe('/scan', 'sensor_msgs/msg/LaserScan', () => grid.scan(base.odom, base, FAN), { reliability: 'best_effort' });
    slam.node.timer(0.1, () => slam.send(origin));

    const view = new MapView(grid, WALL_HEIGHT + 0.012);
    for (const layer of view.layers) viz.add(layer);
    const rays = [0, FAN.rays - 1].map(() => viz.line('danger', { width: 0.002, shadow: false }));
    const share = hud.gauge({ label: 'Map is right', unit: '%', min: 0, max: 100, color: 'signal', goal: [NEEDED * 100, 100] });
    const redo = hud.gauge({ label: 'Moved box corrected', unit: '%', min: 0, max: 100, color: 'signal', goal: [90, 100] });

    const boxes: Box[] = CRATES.map(({ x, y }) => ({ x, y, hx: HALF, hy: HALF })), solid = [...WALLS, ...boxes];
    let truth = truthOf(map, solid), right = 0, fixed = 0, moved = -1, done = false, wait = 0;
    const changes: number[] = [], servos = CRATES.map((_, i) => sim.actuator(`crate${i}`)), a = v(0, 0, 0), b = v(0, 0, 0);
    /** The box is moved only where the rover cannot see it, before or after. */
    const hidden = ({ x, y, by }: (typeof CRATES)[number]) => {
      for (let k = -1; k <= 3; k++) for (const side of [-0.055, 0.055]) if (sees(WALLS, here, x + (by * k) / 2, y + side, { ...FAN, view: FAN.view + 16, reach: 3 })) return false;
      return Math.hypot(here.x - x, here.y - y) > 0.3 && Math.hypot(here.x - x - by, here.y - y) > 0.3;
    };
    const move = (i: number) => {
      moved = i;
      const { x, y, by } = CRATES[i], old = truth;
      servos[i].ctrl = by;
      solid[WALLS.length + i] = { x: x + by, y, hx: HALF, hy: HALF };
      truth = truthOf(map, solid);
      for (let k = 0; k < map.size; k++) if (old[k] !== truth[k] && truth[k] !== 2) changes.push(k);
      tell('Somebody moved a box. Now the map is wrong: look there again.');
      sfx('whoosh');
    };
    return {
      moved: () => moved, right: () => right, fixed: () => fixed,
      step(dt) {
        base.step(dt);
        truePose(rover, here);
        if ((wait -= dt) > 0) return;
        wait = 0.05;
        right = rightShare(grid, truth);
        if (moved < 0) {
          if (right < NEEDED && !done) return;
          if (!done) {
            done = true;
            viz.pop('Map is good', rover.pos, 'goal');
            sfx('ding');
          }
          for (let i = 0; i < CRATES.length && moved < 0; i++) if (hidden(CRATES[i])) move(i);
          return;
        }
        fixed = changes.reduce((sum, k) => sum + +(truth[k] === 0 ? grid.free(k) : grid.full(k)), 0) / changes.length;
      },
      progress: () => (moved < 0 ? (0.5 * Math.min(1, right / NEEDED)) : fixed >= 0.9 && right >= NEEDED ? 1 : 0.5 + 0.45 * fixed),
      frame() {
        view.update();
        share.set(Math.floor(right * 100));
        redo.set(Math.floor(fixed * 100));
        for (let k = 0; k < 2; k++) {
          const i = k * (FAN.rays - 1), angle = here.yaw + base.angles[i], length = Math.min(FAN.reach, base.ranges[i]);
          rays[k].set(a.set(here.x, here.y, 0.08), b.set(here.x + Math.cos(angle) * length, here.y + Math.sin(angle) * length, 0.08));
        }
        face.mood = moved >= 0 && fixed < 0.9 ? 'worried' : right >= NEEDED ? 'happy' : 'calm';
      },
    };
  },
  *solution(s) {
    const { run } = s, rover = s.sim.body('rover'), here = { x: 0, y: 0, yaw: 0 };
    const drive = function* (x: number, y: number, stop = () => false) {
      for (let k = 0; k < 160 && Math.hypot(truePose(rover, here).x - x, here.y - y) > 0.05 && !stop(); k++) {
        yield s.set('drive', steer(here, { x, y }));
        yield s.wait(0.05);
      }
      yield s.set('drive', { x: 0, y: 0 });
    };
    const spin = function* (seconds: number, way = 1) {
      yield s.set('drive', { x: way, y: 0 });
      yield s.wait(seconds);
      yield s.set('drive', { x: 0, y: 0 });
    };
    s.say('Every beam marks the squares it crosses free, and the last one full.');
    yield* spin(2.8);
    s.say('Behind a wall stays unknown. Go and look.');
    for (const [x, y] of [[-0.3, 0.1], [-0.3, 0.3], [-0.45, 0.05], [-0.6, -0.25], [-0.45, 0.05], [0, -0.1], [0, -0.3], [0.05, 0.1], [0.1, 0.3], [0.2, 0.05], [0.62, 0.05], [0.6, 0.3], [0.62, 0.0], [0.4, -0.2]]) {
      yield* drive(x, y, () => run.right() >= NEEDED);
      if (run.right() < NEEDED) yield* spin(2.7);
      else break;
    }
    if (run.moved() < 0) yield* drive(0, 0, () => run.moved() >= 0);
    yield s.wait(1);
    s.say('A box moved. Its old squares are still full: look again, and new votes win.');
    const crate = CRATES[run.moved()], x = crate.x + crate.by / 2, inFront = crate.y > 0 ? 0.05 : -0.1;
    yield* drive(0, 0);
    yield* drive(x, inFront);
    yield* drive(x, crate.y, () => Math.abs(steer(truePose(rover, here), { x, y: crate.y }).x) < 0.1);
    yield s.wait(1);
    for (const side of [0.12, -0.12, 0.2, -0.2]) yield* drive(x + side, crate.y - Math.sign(crate.y) * 0.24, () => run.fixed() >= 0.9);
    yield s.wait(1);
  },
});
