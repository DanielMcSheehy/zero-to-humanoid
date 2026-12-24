import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, InstancedMesh, Matrix4, MeshBasicMaterial, SphereGeometry } from 'three';
import { bench, defineChallenge, Quaternion, QUANTITY, v } from '@kit';
import { serveMap } from './l7b-follow-base.ts';
import { boxGeoms } from './l7b-plan-map.ts';
import { CLAW, CLAW_WELD } from './l7b-localize-claw.ts';
import { Cloud, RangeTable } from './l7b-localize-particles.ts';
import { COLS, look, open, PARTS, plan, ROOM, roomAt, ROWS, roomX, roomY, WAYS } from './l7b-localize-rooms.ts';
import { Base, compose, lidarRover, mapFrame, roverParts, seenFrom, truePose, turned, WALL_HEIGHT } from './l7b-localize-rover.ts';
import type { Fan, Pose } from './l7b-localize-rover.ts';

const FAN: Fan = { rays: 36, view: 360, reach: 0.22, noise: 0.004 }; // no further than the walls of one room
const HALF_X = (COLS * ROOM) / 2, HALF_Y = (ROWS * ROOM) / 2;
/**
 * Rooms that look the same, those of them that the rover hides in, and how many rooms the battery lasts. Every round has
 * another way that tells them apart. It never hides in 0 or 23: there any way at all would do.
 */
const ROUNDS = [{ rooms: [2, 4, 14, 16], hides: [2, 4, 14, 16], legs: 1 }, { rooms: [0, 7, 9], hides: [7, 9], legs: 2 }, { rooms: [8, 10, 23], hides: [8, 10], legs: 2 }] as const;
const MOST = 3000, ALIVE = 0.02; // guesses; share of them that makes a place count
const FLOOR = 0.028, TOP = 0.066, HIGH = 0.45, OUT = 0.19; // heights: rover, magnet above it, crane at rest, rover above the roof
const ROOF = WALL_HEIGHT + 0.006, MAP = ROOF + 0.004;
const FLOORS = Array.from({ length: COLS * ROWS }, (_, i) => ({ x: roomX(i), y: roomY(i) }));
let table: RangeTable | undefined; // the same for every attempt

const ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };

export default defineChallenge({
  hook: 'The rover is under this roof. Several rooms look just like its own.',
  goal: 'Drive room by room until only one guess fits, before the battery is empty.',
  why: 'Nav2 finds a robot on its map with AMCL. A lost robot drives on until only one place fits what it sees.',
  hints: [
    'All guesses drive along. Each one expects the walls of its own next room.',
    'Compare the rooms next to the guesses. A way where all look alike tells nothing.',
    'Which walls would each guess see one room further? Go where that differs.',
  ],
  simplified: 'The lidar here reaches only 22 cm and a compass gives the heading. The crane rides on invisible rails.',
  camera: { from: [0, -0.85, 1.7], look: [0, 0.01, 0.1] },
  mat: { size: [1.75, 1.25] },
  controls: { drive: { type: 'pad', label: 'One room further', keys: 'arrows' } },
  mjcf: bench(`<worldbody>${boxGeoms(PARTS, WALL_HEIGHT)}${lidarRover({ x: roomX(ROUNDS[0].rooms[1]), y: roomY(ROUNDS[0].rooms[1]) }, 90, FAN)}${CLAW}
    <geom type="box" size="${HALF_X + 0.02} ${HALF_Y + 0.02} .003" pos="0 0 ${ROOF - 0.003}" contype="0" conaffinity="0" material="shell"/>
    ${PARTS.map(({ x, y, hx, hy }) => `<geom type="box" size="${hx} ${hy} .002" pos="${x} ${y} ${ROOF + 0.002}" contype="0" conaffinity="0" material="graphite"/>`).join('')}
  </worldbody>${CLAW_WELD}${roverParts(FAN)}`),
  start({ sim, controls, viz, hud, ros, rng, tell, fail, sfx }) {
    const base = new Base({ sim, ros, rng, fan: FAN, wear: [0.004, -0.002] }), { rover, odom } = base;
    const claw = sim.body('claw'), weld = sim.equality('claw'), face = viz.face(sim.body('rover_head'), v(0, -0.012, 0.004), 0.027);
    table ??= new RangeTable(PARTS, HALF_X + 0.02, HALF_Y + 0.02, FAN.reach);
    const cloud = new Cloud(MOST, table, rng, COLS * ROWS, roomAt), { groups } = cloud, last: Pose = { ...odom };
    // The first attempt has a fixed order; later ones shuffle the rounds and always hide the rover somewhere else.
    const rounds = ROUNDS.map((r) => ({ ...r, key: rng.next() })).sort((a, b) => a.key - b.key).map(({ rooms, hides, legs }) => ({ rooms, legs, at: hides[Math.floor(rng.next() * hides.length)] }));

    const { node: amcl, send } = mapFrame(ros, '/amcl'), frame: Pose = { x: 0, y: 0, yaw: 0 }, origin: Pose = { x: 0, y: 0, yaw: 0 }, said = amcl.publisher('/amcl_pose', 'geometry_msgs/msg/PoseWithCovarianceStamped');
    said.msg.header.frame_id = 'map';
    serveMap(ros, PARTS, { x: HALF_X, y: HALF_Y });
    // Every guess moves with the wheels. The real AMCL weighs them, too, only once per 25 cm of way.
    amcl.subscribe('/scan', 'sensor_msgs/msg/LaserScan', () => {
      if (phase !== 'drive') return;
      cloud.move(last, odom);
      Object.assign(last, odom);
    }, { reliability: 'best_effort' });
    const legs = ros.node('/leg_driver').publisher('/cmd_vel', 'geometry_msgs/msg/Twist');

    // Guesses are arrows; dots show the last scan as each place would have made it. Red ones do not fit the map.
    const marks = viz.add(new InstancedMesh(new BufferGeometry(), new MeshBasicMaterial({ color: QUANTITY.signal, transparent: true, opacity: 0.5, depthWrite: false, side: 2 }), MOST));
    marks.geometry.setAttribute('position', new BufferAttribute(new Float32Array([0.014, 0, 0, -0.008, 0.0065, 0, -0.008, -0.0065, 0]), 3));
    marks.instanceMatrix.setUsage(DynamicDrawUsage);
    marks.frustumCulled = false;
    const dots = viz.add(new InstancedMesh(new SphereGeometry(0.0065, 8, 6), new MeshBasicMaterial(), COLS * ROWS * FAN.rays));
    dots.frustumCulled = false;
    dots.count = 0;
    const good = new Color(QUANTITY.signal), bad = new Color(QUANTITY.danger), m = new Matrix4(), tags = [0, 1, 2, 3, 4].map(() => viz.label('', 'signal'));
    const fits = hud.gauge({ label: 'Rooms that fit', min: 0, max: 6, digits: 0, color: 'signal', goal: [0, 1] });
    const left = hud.gauge({ label: 'Battery: rooms to go', min: 0, max: 2, digits: 0, color: 'energy' });

    const at = v(0, 0, 0), size = v(1, 1, 1), up = v(0, 0, 1), quat = new Quaternion(), here: Pose = { x: 0, y: 0, yaw: 0 }, target = { x: 0, y: 0, yaw: 0 };
    let phase: 'hide' | 'match' | 'choose' | 'drive' | 'lift' | 'done' = 'hide', t = 0, round = 0, battery = 0, room = 0, places: number[] = [], ready = true, stale = true, sorted = false, quiet = 0;
    let alike = 0, ways = 0, told = 0; // the most rooms that fitted a first look, rooms driven, and drives that ruled a guess out, for the lesson
    const enter = (next: typeof phase) => { phase = next; t = 0; };
    const alive = () => { places = []; for (let i = 0; i < groups.length; i++) if (groups[i].share > ALIVE) places.push(i); };
    const hide = () => {
      room = rounds[round].at;
      battery = rounds[round].legs;
      weld.active = false;
      claw.place(at.set(0, 0, 9)); // out of sight, its shadow too
      rover.place(at.set(roomX(room), roomY(room), FLOOR), quat.setFromAxisAngle(up, Math.PI / 2));
      sim.forward();
      Object.assign(last, truePose(rover, odom));
      cloud.scatter(odom.yaw, FLOORS, ROOM - 0.06);
      alive();
      dots.count = 0;
      stale = true;
      enter('hide');
    };
    hide();

    /** Lays the last scan onto every place that is still possible. */
    const compare = () => {
      let n = 0;
      for (const g of groups) {
        if (g.share < 0.01) continue;
        for (let k = 0; k < FAN.rays; k++) {
          const angle = g.yaw + base.angles[k], expected = table!.at(g.x, g.y, angle), seen = Math.min(FAN.reach, base.ranges[k]);
          if (Math.min(seen, expected) > FAN.reach - 0.005) continue; // nothing there, and nothing expected
          const off = Math.abs(seen - expected) > 0.045, r = Math.min(seen, off && seen >= FAN.reach ? expected : seen);
          dots.setMatrixAt(n, m.makeTranslation(g.x + r * Math.cos(angle), g.y + r * Math.sin(angle), MAP + 0.004));
          dots.setColorAt(n++, off ? bad : good);
        }
      }
      dots.count = n;
      dots.instanceMatrix.needsUpdate = true;
      if (dots.instanceColor) dots.instanceColor.needsUpdate = true;
    };
    /** One room that way, by odometry and compass. Returns true on arrival. */
    const drive = () => {
      const { linear, angular } = legs.msg, dx = target.x - odom.x, dy = target.y - odom.y;
      const ahead = dx * Math.cos(target.yaw) + dy * Math.sin(target.yaw), aside = dy * Math.cos(target.yaw) - dx * Math.sin(target.yaw);
      const off = turned(target.yaw + Math.max(-0.3, Math.min(0.3, 5 * aside)) - odom.yaw), there = ahead < 0.004;
      linear.x = there || Math.abs(off) > 0.3 ? 0 : Math.min(0.4, 0.03 + 4 * ahead);
      angular.z = there ? 0 : Math.max(-6, Math.min(6, 9 * off));
      legs.publish();
      return there;
    };
    return {
      phase: () => phase, round: () => round, places: () => places, battery: () => battery,
      step(dt) {
        t += dt;
        quiet -= dt;
        base.step(dt);
        controls.drive.enabled = phase === 'choose' || phase === 'match'; // an early push counts as soon as the guesses are sorted
        const { x, y } = controls.drive.value;
        if (Math.hypot(x, y) < 0.3) ready = true;
        switch (phase) {
          case 'hide':
            if (t > 1) enter('match');
            break;
          case 'match': {
            // First the scan on every guess, then the ones it does not fit die.
            if (stale) {
              stale = false;
              sorted = false;
              compare();
              sfx('tap');
            }
            if (t > 0.9 && !sorted) {
              sorted = true;
              const before = places.length, first = battery === rounds[round].legs;
              for (const i of places) if (look(i) !== look(room)) viz.puff(at.set(roomX(i), roomY(i), MAP), undefined, { count: 5 });
              cloud.weigh(base);
              alive();
              if (first) alike = Math.max(alike, places.length);
              else if (places.length < before) told++;
              compare();
              sfx('pop');
              const pose = said.msg.pose.pose, best = groups[places[0]];
              pose.position.x = best.x;
              pose.position.y = best.y;
              said.publish();
              send(compose(best, seenFrom(base.odom, origin, frame), frame)); // what the map learns: where the odometry frame lies
              if (!first && places.length === before && battery > 0) tell('Every guess expected just this view, so none died. Look for a way where they differ.');
            }
            if (t < 1.3) break;
            if (places.length === 1) {
              enter('lift');
              sfx('whoosh');
            } else if (battery === 0) {
              enter('done');
              face.mood = 'dizzy';
              fail(`Battery empty, and ${places.length} rooms still fit: they looked alike on that way. Go where they would differ.`);
            } else enter('choose');
            break;
          }
          case 'choose': {
            if (!ready || Math.hypot(x, y) < 0.6) break;
            const way = Math.abs(x) > Math.abs(y) ? (x > 0 ? 1 : 3) : y > 0 ? 0 : 2;
            if (!open(room, way)) {
              if (quiet <= 0) tell('There is a wall on that side. All guesses agree on that.');
              quiet = 2;
              ready = false;
              break;
            }
            ready = false;
            battery--;
            ways++;
            room += WAYS[way].by;
            Object.assign(target, { x: roomX(room), y: roomY(room), yaw: Math.atan2(WAYS[way].y, WAYS[way].x) });
            dots.count = 0;
            sfx('whoosh', 0.5);
            enter('drive');
            break;
          }
          case 'drive':
            if (!drive() || t < 0.3) break;
            cloud.move(last, odom);
            Object.assign(last, odom);
            alive();
            stale = true;
            enter('match');
            break;
          case 'lift': {
            // The crane reaches through the roof where the guesses say.
            const { x: cx, y: cy } = groups[places[0]], low = FLOOR + TOP;
            const z = t < 0.7 ? HIGH + (low - HIGH) * ease(t / 0.6) : low + OUT * ease((t - 0.7) / 0.7);
            claw.place(at.set(cx, cy, z), quat.setFromAxisAngle(up, truePose(rover, here).yaw));
            if (t > 0.65 && !weld.active) {
              if (Math.hypot(here.x - cx, here.y - cy) > 0.06) {
                enter('done');
                fail('The crane reached into an empty room.');
                break;
              }
              weld.active = true;
            }
            if (t > 1.4 && face.mood !== 'happy') {
              face.mood = 'happy';
              viz.pop('Found!', rover.pos, 'goal');
              sfx('ding');
            }
            if (t < 2.2) break;
            round++;
            if (round === rounds.length) enter('done');
            else {
              face.mood = 'calm';
              viz.puff(rover.pos, undefined, { count: 10 });
              tell(`Hidden again. The battery lasts for ${rounds[round].legs === 1 ? 'one room' : `${rounds[round].legs} rooms`}.`);
              hide();
            }
          }
        }
      },
      progress: () => (round === rounds.length ? 1 : (round + (phase === 'lift' ? 0.8 : 0)) / rounds.length),
      frame() {
        size.setScalar(cloud.count > 1500 ? 1 : 2.2); // few guesses are drawn larger
        for (let i = 0; i < cloud.count; i++) marks.setMatrixAt(i, m.makeRotationZ(cloud.yaw[i]).scale(size).setPosition(cloud.x[i], cloud.y[i], MAP));
        marks.count = cloud.count;
        marks.instanceMatrix.needsUpdate = true;
        for (let k = 0; k < tags.length; k++) {
          const g = groups[places[k]];
          tags[k].visible = places.length <= tags.length && k < places.length && phase !== 'lift' && phase !== 'done';
          if (tags[k].visible) tags[k].number(100 * g.share, '%').at(at.set(g.x, g.y + 0.07, MAP));
        }
        fits.set(places.length);
        left.set(battery);
      },
      live(n) {
        n.k = Math.max(1, places.length);
        n.p = 1 / n.k;
        n.fit = alike;
        n.ways = ways;
        n.told = told;
      },
    };
  },
  *solution(s) {
    const { run } = s;
    const lines = [
      'Each guess drives along. One way, their next rooms look different.',
      'Look at the rooms next to the guesses: up, down, left, right.',
      'Two may still look alike. Then the next step must tell them apart.',
    ];
    for (let round = 0; round < ROUNDS.length; round++) {
      s.say(round === 0 ? 'Guesses everywhere. Only rooms with the same walls survive the first look.' : lines[2]);
      while (run.round() === round) {
        yield s.until(() => run.phase() === 'choose' || run.round() !== round);
        if (run.round() !== round) break;
        const { x, y } = WAYS[plan(run.places(), run.battery())];
        yield s.wait(round === 0 ? 1.5 : 0.8);
        s.say(lines[round]);
        yield s.set('drive', { x, y });
        yield s.wait(0.2);
        yield s.set('drive', { x: 0, y: 0 });
        yield s.until(() => run.phase() !== 'choose');
      }
    }
  },
});
