import { BoxGeometry, Color, InstancedMesh, Matrix4, MeshStandardMaterial } from 'three';
import { bench, defineChallenge, Quaternion, v } from '@kit';
import { Bars, goalMark, Tiles } from './l7b-plan-draw.ts';
import { GridMap } from './l7b-plan-map.ts';
import { Navigation, roverBody, roverMotors } from './l7b-plan-rover.ts';
import { Beams, FREE, FULL, UNKNOWN } from './l7b-localize-beams.ts';
import type { Shot } from './l7b-localize-beams.ts';

const COLS = 8, ROWS = 6, CELL = 0.15; // squares, metres
const BOXES = 15, HALF = 0.062, HIGH = 0.1; // boxes under the grey lids, half their width, their height
const BEAMS = 8, ROUNDS = 2;
const EDGE = 0.085, EYE = 0.085; // metres: the lidar stands this far outside the squares, and looks over the rover
const FLIP = 0.05, NOISE = 0.004; // seconds per square, metres
const HALF_X = (COLS * CELL) / 2, HALF_Y = (ROWS * CELL) / 2;
const DARK = 0x3b4668, WHITE = 0xffffff;

export default defineChallenge({
  hook: 'Grey means that nobody has looked. The rover drives on white only.',
  goal: 'Join the rover to the green spot with white squares. You have 8 beams, twice.',
  why: 'Nav2 plans on exactly such a grid: free, full or unknown. What no beam has crossed is never called free.',
  hints: [
    'A beam frees each square it crosses. The one that stops it is full. Behind stays grey.',
    'A box stops the beam? Look at the squares behind it from another side.',
    'First think of a way for the rover. Then shoot along its longest stretch.',
  ],
  simplified: 'This lidar sends one beam at a time instead of a whole fan. Hidden rails move the lidar and the boxes.',
  camera: { from: [0, -1.05, 1.5], look: [0, -0.03, 0] },
  mat: { size: [1.6, 1.3], grid: CELL },
  controls: {
    lidar: { type: 'handle', label: 'Lidar', at: [-CELL / 2, -HALF_Y - EDGE, EYE], x: [-HALF_X - EDGE, HALF_X + EDGE], y: [-HALF_Y - EDGE, HALF_Y + EDGE], knob: false, geoms: ['foot', 'eye'] },
    beam: { type: 'tap', label: 'Beam', key: 'Space' },
  },
  mjcf: bench(`<worldbody>
    ${[-1, 1].map((s) => `<geom type="box" size="${HALF_X + EDGE} .006 .004" pos="0 ${s * (HALF_Y + EDGE)} .004" contype="0" conaffinity="0" material="steel"/>
      <geom type="box" size=".006 ${HALF_Y + EDGE} .004" pos="${s * (HALF_X + EDGE)} 0 .004" contype="0" conaffinity="0" material="steel"/>`).join('')}
    ${Array.from({ length: BOXES }, (_, i) => `<body name="box${i}" mocap="true" pos="0 0 -1"><geom type="box" size="${HALF} ${HALF} ${HIGH / 2}" pos="0 0 ${HIGH / 2}" material="card"/>
      <geom type="box" size=".012 ${HALF + 0.001} ${HIGH / 2 + 0.001}" pos="0 0 ${HIGH / 2}" contype="0" conaffinity="0" material="wood"/></body>`).join('')}
    <body name="lidar" mocap="true" pos="0 ${-HALF_Y - EDGE} 0">
      <geom name="foot" type="cylinder" size=".042 .03" pos="0 0 .035" contype="0" conaffinity="0" material="player"/>
      <geom name="eye" type="cylinder" size=".03 .016" pos="0 0 ${EYE}" contype="0" conaffinity="0" material="graphite"/>
      <geom type="box" size=".008 .012 .008" pos=".026 0 ${EYE}" contype="0" conaffinity="0" material="rose"/>
      <site name="ray" pos="0 0 ${EYE}" zaxis="1 0 0" group="4"/>
    </body>
    ${roverBody({ x: -HALF_X + CELL / 2, y: 0 }, 0)}
  </worldbody><actuator>${roverMotors}</actuator><sensor><rangefinder name="ray" site="ray"/></sensor>`),
  start({ sim, controls, viz, hud, ros, rng, tell, fail, sfx }) {
    const map = new GridMap(COLS, ROWS, CELL), known = map.data, beams = new Beams(map), nav = new Navigation({ sim, ros, map }), { rover } = nav;
    const face = viz.face(sim.body('rover_head'), v(0, -0.012, 0.004), 0.027), boxes = Array.from({ length: BOXES }, (_, i) => sim.body(`box${i}`));
    const lidar = sim.body('lidar'), ray = sim.sensor('ray');
    const scan = ros.node('/lidar').publisher('/scan', 'sensor_msgs/msg/LaserScan');
    scan.msg.header.frame_id = 'laser';

    // Lids lie on every square that nobody has looked at. They shrink away when a beam tells something.
    const lids = viz.add(new InstancedMesh(new BoxGeometry(CELL * 0.95, CELL * 0.95, HIGH + 0.012), new MeshStandardMaterial({ roughness: 0.9 }), map.size));
    lids.castShadow = lids.receiveShadow = true;
    lids.frustumCulled = false;
    const plain = new Color(0x9aa1ae), aimed = new Color(0xffdf94); // yellow lids lie where the next beam would go
    let lit: Shot | undefined;
    for (let i = 0; i < map.size; i++) lids.setColorAt(i, plain);
    const size = new Float32Array(map.size), m = new Matrix4(), tiles = viz.add(new Tiles(map, 0.004, 0.95)), way = viz.add(new Bars(COLS * ROWS, 'goal', 0.008, 0.012));
    const spot = goalMark(viz.zone('disc', v(0.055, 0, 0.02), v(0, 0, 0.02)), 0.055, 0.02), light = viz.line('danger', { width: 0.007, shadow: false });
    const left = hud.gauge({ label: 'Beams left', min: 0, max: BEAMS, digits: 0, color: 'energy' });
    const grey = hud.gauge({ label: 'Unknown squares', min: 0, max: map.size, digits: 0, color: 'signal' });

    const at = v(0, 0, 0), end = v(0, 0, 0), up = v(0, 0, 1), quat = new Quaternion(), hand = controls.lidar.value, before = hand.clone();
    let state: 'aim' | 'shoot' | 'drive' | 'done' = 'aim', round = 0, t = 0, rest = 0, from = 0, to = 0, shot: Shot = beams.shots[0], number = BEAMS, crossed = 0, stopped = false, read = false, shown = 0, path: number[] = [];
    let far = 0; // metres that the last beam got over the squares
    const used = [0, 0]; // beams in each round

    const begin = (start: number, side: 0 | 1) => {
      from = start;
      to = Math.floor(rng.next() * ROWS) * COLS + side * (COLS - 1);
      const full = beams.scatter(rng, BOXES, from, to, BEAMS);
      for (let i = 0, k = 0; i < map.size; i++) if (full[i]) boxes[k++].place(at.set(map.x(i), map.y(i), 0));
      known.fill(UNKNOWN);
      known[from] = known[to] = FREE;
      tiles.wipe();
      tiles.paint(from, WHITE);
      tiles.paint(to, WHITE);
      way.wipe();
      spot.pos.set(map.x(to), map.y(to), 0.02);
      spot.fill = 0;
      number = BEAMS;
      state = 'aim';
      nav.publishMap();
    };
    const row = Math.floor(rng.next() * ROWS);
    rover.place(at.set(map.x(row * COLS), map.y(row * COLS), 0.028));
    begin(row * COLS, 1);
    sim.forward();

    /** The place on the rails that is nearest to the hand. */
    const nearest = () => {
      const sideways = HALF_X + EDGE - Math.abs(hand.x) < HALF_Y + EDGE - Math.abs(hand.y);
      const col = Math.max(0, Math.min(COLS - 1, Math.floor(hand.x / CELL + COLS / 2))), line = Math.max(0, Math.min(ROWS - 1, Math.floor(hand.y / CELL + ROWS / 2)));
      return beams.shots[sideways ? 2 * COLS + 2 * line + (hand.x > 0 ? 1 : 0) : 2 * col + (hand.y > 0 ? 1 : 0)];
    };
    const stand = (out: typeof at) => out.set(map.x(shot.first) - shot.dx * (CELL / 2 + EDGE), map.y(shot.first) - shot.dy * (CELL / 2 + EDGE), 0);
    const flip = (i: number, value: number) => {
      if (known[i] === value) return;
      known[i] = value;
      tiles.paint(i, value === FREE ? WHITE : DARK);
      viz.puff(at.set(map.x(i), map.y(i), HIGH), undefined, { count: 3 });
      sfx(value === FREE ? 'tap' : 'thud', 0.5);
    };
    return {
      state: () => state, round: () => round, left: () => number,
      /** What a player can see: the squares, and where the rover is and wants to go. */
      advice: () => beams.advise(known, from, to), place: stand, aimed: () => shot,
      step(dt) {
        t += dt;
        nav.step();
        controls.beam.enabled = controls.lidar.enabled = state === 'aim';
        if (state === 'aim') {
          shot = nearest();
          rest = before.distanceToSquared(hand) > 1e-10 ? 0 : rest + dt;
          if (rest > 0.3) hand.setX(stand(at).x).setY(at.y); // the hand lets go: it stays on the lidar
          before.copy(hand);
          lidar.place(stand(at), quat.setFromAxisAngle(up, Math.atan2(shot.dy, shot.dx)));
          if (!controls.beam.value) return;
          if (known[shot.first] === FULL) {
            tell('That square is full: no beam gets past it. Look from another side.');
            sfx('thud', 0.4);
            return;
          }
          state = 'shoot';
          t = 0;
          crossed = shown = far = 0;
          read = false;
        } else if (state === 'shoot') {
          if (!read) {
            if (t < 0.01) return; // the lidar stands still now
            read = true;
            // The sensor measures from the middle of the lidar to the first box, or -1 when nothing comes back.
            const range = ray.value < 0 ? Infinity : ray.value + rng.gauss(0, NOISE);
            crossed = Math.min(shot.length, Math.max(0, Math.floor((range - EDGE) / CELL)));
            stopped = crossed < shot.length;
            far = stopped ? range - EDGE : shot.length * CELL;
            used[round]++;
            scan.msg.ranges = [range];
            scan.publish();
            number--;
            sfx('whoosh', 0.6);
          }
          const reached = Math.min(crossed, Math.floor(t / FLIP));
          for (; shown < reached; shown++) flip(shot.first + shown * shot.by, FREE);
          if (t < crossed * FLIP + 0.05) return;
          if (stopped) flip(shot.first + crossed * shot.by, FULL);
          if (t < crossed * FLIP + 0.3) return;
          nav.publishMap();
          path = beams.path(known, from, to);
          if (path.length > 0) {
            const spots = path.map((i) => ({ x: map.x(i), y: map.y(i) }));
            way.path(spots);
            nav.drive(spots);
            viz.pop('A white path!', at.set(map.x(to), map.y(to), 0.1), 'goal');
            sfx('ding');
            state = 'drive';
            t = 0;
          } else if (number === 0) {
            state = 'done';
            face.mood = 'dizzy';
            fail('No beams left, and no white path. Grey squares may be free, but nobody has looked.');
          } else state = 'aim';
        } else if (state === 'drive' && !nav.driving && t > 0.2) {
          round++;
          spot.fill = 1;
          face.mood = 'happy';
          if (round === ROUNDS) state = 'done';
          else {
            tell('Now all boxes stand somewhere else. The old map is worth nothing.');
            sfx('whoosh');
            begin(to, 0);
          }
        }
      },
      progress: () => (round === ROUNDS ? 1 : (round + (state === 'drive' ? 0.9 : 0)) / ROUNDS),
      frame() {
        let unknown = 0;
        for (let i = 0; i < map.size; i++) {
          const goal = known[i] === UNKNOWN && !(state === 'done' && round < ROUNDS) ? 1 : 0; // lost: all lids come off
          if (known[i] === UNKNOWN) unknown++;
          if (size[i] !== goal) {
            size[i] = goal ? 1 : Math.max(0, size[i] - 0.12); // back at once, or the player would see the new places
            lids.setMatrixAt(i, m.makeScale(size[i], size[i], size[i]).setPosition(map.x(i), map.y(i), ((HIGH + 0.012) / 2) * size[i]));
            lids.instanceMatrix.needsUpdate = true;
          }
        }
        stand(at).setZ(EYE);
        const next = state === 'aim' ? shot : undefined;
        if (next !== lit) {
          lit = next;
          for (let i = 0; i < map.size; i++) lids.setColorAt(i, plain);
          if (next) for (let k = 0, i = next.first; k < next.length && known[i] !== FULL; k++, i += next.by) lids.setColorAt(i, aimed);
          lids.instanceColor!.needsUpdate = true;
        }
        light.visible = state === 'shoot';
        if (light.visible) {
          const far = EDGE + Math.min(crossed * CELL + (stopped ? 0.012 : 0), (t / FLIP) * CELL);
          light.set(at, end.set(at.x + shot.dx * far, at.y + shot.dy * far, EYE));
        }
        left.set(number);
        grey.set(unknown);
      },
      live(n) {
        n.r = far; // past the edge of the squares, by the last beam
        n.s = CELL;
        n.c = crossed;
        n.shot = number < BEAMS ? 1 : 0;
        n.stopped = stopped ? 1 : 0;
        n.unknown = 0;
        for (let i = 0; i < map.size; i++) if (known[i] === UNKNOWN) n.unknown++;
        [n.first, n.second] = used;
        return n.shot ? { note: 'Last beam' } : { unknown: ['r', 'c'] };
      },
    };
  },
  *solution(s) {
    const { run } = s, at = v(0, 0, 0), lines = [
      'Shoot along a way that the rover could take. Each square the beam crosses is free.',
      'A box stopped it. Behind the box stays grey: look there from another side.',
      'Now join the white pieces.',
    ];
    for (let round = 0; round < ROUNDS; round++) {
      for (let k = 0; run.round() === round; k++) {
        yield s.until(() => run.state() === 'aim' || run.round() !== round);
        if (run.round() !== round) break;
        if (round > 0 && k === 0) s.say('Other boxes, so everything is unknown again.');
        else if (round === 0 && k < 3) s.say(lines[k]);
        const shot = run.advice()!, x = ((shot.first % COLS) - (COLS - 1) / 2) * CELL, y = (Math.floor(shot.first / COLS) - (ROWS - 1) / 2) * CELL;
        at.set(x - shot.dx * (CELL / 2 + EDGE), y - shot.dy * (CELL / 2 + EDGE), EYE);
        yield s.set('lidar', [at.x, at.y, at.z], 0.7);
        yield s.wait(0.3);
        yield s.tap('beam');
        yield s.until(() => run.state() !== 'aim');
        yield s.until(() => run.state() === 'aim' || run.round() !== round);
      }
    }
  },
});
