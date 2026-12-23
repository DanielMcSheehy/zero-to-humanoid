import { BufferAttribute, BufferGeometry, DynamicDrawUsage, InstancedMesh, Matrix4, MeshBasicMaterial } from 'three';
import { bench, defineChallenge, QOS, QUANTITY, v } from '@kit';
import { serveMap } from './l7b-follow-base.ts';
import { Bars, goalMark } from './l7b-plan-draw.ts';
import { boxGeoms, gridFrom, wallsOf } from './l7b-plan-map.ts';
import { Claw, CLAW, CLAW_WELD } from './l7b-localize-claw.ts';
import { Cloud, RangeTable } from './l7b-localize-particles.ts';
import { roomy, route } from './l7b-localize-route.ts';
import { Autopilot, Base, compose, lidarRover, mapFrame, roverParts, seenFrom, steer, teleop, truePose, turned, WALL_HEIGHT } from './l7b-localize-rover.ts';
import type { Fan, Pose } from './l7b-localize-rover.ts';

/** Turned by half a turn it looks the same, except for the block in the far right corner. */
const ROOM = [
  '#################',
  '#......#.......##',
  '#......#........#',
  '#......#........#',
  '#...............#',
  '#...............#',
  '#...............#',
  '#........#......#',
  '#........#......#',
  '#........#......#',
  '#################',
];
const WALLS = wallsOf(gridFrom(ROOM, 0.1), 0.004);
const FAN: Fan = { rays: 36, view: 360, reach: 0.45, noise: 0.006 };
const START: Pose = { x: -0.5, y: 0.3, yaw: -90 * (Math.PI / 180) };
/** The crane goes from the dock to its twin on the other side, where the lidar sees just the same. */
const DOCK = { x: 0.25, y: -0.35 }, TWIN = { x: -0.25, y: 0.35 };
const MOST = 4000, SURE = 0.07; // guesses, metres
let table: RangeTable | undefined; // the same for every attempt

export default defineChallenge({
  hook: 'The rover has the map, but not the little "you are here" arrow.',
  goal: 'Drive until all guesses agree, then send it to the dock. Do it again.',
  why: 'Nav2 finds a robot on its map with AMCL. When someone carries the robot away, it must start guessing anew.',
  hints: [
    'Each arrow is a guess: place and heading. Guesses move with the wheels; bad ones die.',
    'Two groups left? The room looks the same from both ends. Visit the far right corner.',
    'After the crane, the guesses are sure and wrong. Scatter them, then drive around again.',
  ],
  simplified: 'The lidar here reaches only 45 cm, and the crane rides on invisible rails.',
  camera: { from: [0, -0.9, 1.7], look: [0, 0, 0] },
  mat: { size: [1.8, 1.2] },
  controls: {
    drive: { type: 'pad', label: 'Drive', keys: 'arrows' },
    scatter: { type: 'tap', label: 'Scatter', key: 'KeyG' },
    dock: { type: 'tap', label: 'To the dock', key: 'Space' },
  },
  mjcf: bench(`<worldbody>${boxGeoms(WALLS, WALL_HEIGHT)}${lidarRover(START, -90, FAN)}${CLAW}</worldbody>${CLAW_WELD}${roverParts(FAN)}`),
  start({ sim, controls, viz, hud, ros, rng, tell, fail, sfx }) {
    const base = new Base({ sim, ros, rng, fan: FAN, wear: [0.02, -0.01] }), { rover } = base, claw = new Claw(sim);
    const pilot = new Autopilot(ros, 0.28), steering = teleop(ros, controls.drive, 0.32);
    const face = viz.face(sim.body('rover_head'), v(0, -0.012, 0.004), 0.027), dock = goalMark(viz.zone('disc', v(0.09, 0.09, 0.02), v(DOCK.x, DOCK.y, 0.02)), 0.09, 0.02);
    const amcl = mapFrame(ros, '/amcl'), frame: Pose = { x: 0, y: 0, yaw: 0 }, origin: Pose = { x: 0, y: 0, yaw: 0 };
    table ??= new RangeTable(WALLS, 0.85, 0.55, FAN.reach);
    const cloud = new Cloud(MOST, table, rng), last: Pose = { ...base.odom };
    const said = amcl.node.publisher('/amcl_pose', 'geometry_msgs/msg/PoseWithCovarianceStamped');
    said.msg.header.frame_id = 'map';
    serveMap(ros, WALLS, { x: 0.85, y: 0.55 });
    amcl.node.subscribe('/map', 'nav_msgs/msg/OccupancyGrid', null, QOS.latched);
    // The real AMCL also waits until the robot has moved a little: the same view twice tells nothing new.
    amcl.node.subscribe('/scan', 'sensor_msgs/msg/LaserScan', () => {
      const { odom } = base;
      if (claw.busy || (Math.hypot(odom.x - last.x, odom.y - last.y) < 0.03 && Math.abs(turned(odom.yaw - last.yaw)) < 0.25)) return;
      cloud.update(last, odom, base);
      Object.assign(last, odom);
      compose(cloud.best, seenFrom(odom, origin, frame), frame);
      amcl.send(frame);
      const { pose, covariance } = said.msg.pose;
      pose.position.x = cloud.best.x;
      pose.position.y = cloud.best.y;
      pose.orientation.z = Math.sin(cloud.best.yaw / 2);
      pose.orientation.w = Math.cos(cloud.best.yaw / 2);
      covariance[0] = covariance[7] = cloud.spread ** 2 / 2;
      said.publish();
    }, { reliability: 'best_effort' });
    amcl.node.service('/reinitialize_global_localization', 'std_srvs/srv/Empty', () => cloud.scatter());
    const anew = ros.node('/player_panel').client('/reinitialize_global_localization', 'std_srvs/srv/Empty');

    const marks = viz.add(new InstancedMesh(new BufferGeometry(), new MeshBasicMaterial({ color: QUANTITY.signal, transparent: true, opacity: 0.6, depthWrite: false, side: 2 }), MOST));
    marks.geometry.setAttribute('position', new BufferAttribute(new Float32Array([0.016, 0, 0, -0.009, 0.0075, 0, -0.009, -0.0075, 0]), 3));
    marks.instanceMatrix.setUsage(DynamicDrawUsage);
    marks.frustumCulled = false;
    const m = new Matrix4(), path = viz.add(new Bars(40, 'goal', 0.006, 0.01)), ghost = viz.ghost(rover), up = v(0, 0, 1);
    const spread = hud.gauge({ label: 'Guesses lie apart', unit: 'cm', min: 0, max: 90, color: 'signal', goal: [0, SURE * 100] });
    const number = hud.gauge({ label: 'Number of guesses', min: 0, max: MOST, color: 'signal', digits: 0 });
    const grid = roomy(34, 22, 0.05, WALLS);

    const here: Pose = { x: 0, y: 0, yaw: 0 };
    let phase: 'drive' | 'dock' | 'wait' | 'carry' | 'done' = 'drive', round = 0, t = 0;
    const enter = (next: typeof phase) => { phase = next; t = 0; steering(next === 'drive'); };
    let told = false;
    return {
      phase: () => phase, round: () => round, sure: () => cloud.spread < SURE, spread: () => cloud.spread, best: cloud.best,
      step(dt) {
        t += dt;
        claw.step(dt);
        base.step(dt);
        const free = phase === 'drive';
        controls.drive.enabled = controls.scatter.enabled = free;
        controls.dock.enabled = free && cloud.spread < SURE;
        if (free) {
          if (controls.scatter.value) {
            anew.call({});
            sfx('pop');
          }
          if (!told && cloud.spread < SURE) {
            told = true;
            tell('The guesses agree, so AMCL can say on /amcl_pose where the rover is. Send it to the dock.');
          }
          if (!controls.dock.value || cloud.spread >= SURE) return;
          const plan = route(grid, cloud.best, DOCK);
          plan.push(DOCK);
          path.path(plan);
          pilot.go(plan);
          sfx('whoosh');
          enter('dock');
        } else if (phase === 'dock' && (!pilot.driving || t > 14)) {
          if (pilot.driving) pilot.stop();
          const { x, y } = rover.pos;
          if (Math.hypot(x - DOCK.x, y - DOCK.y) > 0.07) {
            enter('done');
            face.mood = 'dizzy';
            return fail(round === 0 ? 'All guesses agreed on the wrong place. First visit the far right corner, which has no twin.'
              : 'Sure, but wrong: the guesses never left the old place. Scatter them after the crane.');
          }
          path.wipe();
          dock.fill = ++round / 2;
          viz.pop(round === 1 ? 'Docked' : 'Docked again', rover.pos, 'goal');
          sfx('ding');
          face.mood = 'happy';
          enter(round === 2 ? 'done' : 'wait');
        } else if (phase === 'wait' && t > 1) {
          truePose(rover, here);
          claw.carry({ ...TWIN, yaw: turned(here.yaw + Math.PI) });
          tell('The crane takes the rover. Its wheels feel nothing, so its guesses stay.');
          face.mood = 'worried';
          sfx('whoosh');
          enter('carry');
        } else if (phase === 'carry' && !claw.busy && t > 3.4) enter('drive');
      },
      progress: () => (round + (round < 2 ? 0.7 * Math.max(0, 1 - cloud.spread / 0.6) * +(phase === 'drive' || phase === 'dock') : 0)) / 2,
      frame() {
        for (let i = 0; i < cloud.count; i++) marks.setMatrixAt(i, m.makeRotationZ(cloud.yaw[i]).setPosition(cloud.x[i], cloud.y[i], 0.006));
        marks.count = cloud.count;
        marks.instanceMatrix.needsUpdate = true;
        ghost.visible = cloud.spread < SURE;
        ghost.position.set(cloud.best.x, cloud.best.y, 0.03);
        ghost.quaternion.setFromAxisAngle(up, cloud.best.yaw);
        spread.set(cloud.spread * 100);
        number.set(cloud.count);
        if (phase === 'drive') face.mood = cloud.spread < SURE ? 'calm' : 'worried';
      },
    };
  },
  *solution(s) {
    const { run } = s, rover = s.sim.body('rover'), here: Pose = { x: 0, y: 0, yaw: 0 };
    const tour = function* (spots: readonly (readonly [number, number])[]) {
      for (const [x, y] of spots) {
        for (let k = 0; k < 160 && Math.hypot(truePose(rover, here).x - x, here.y - y) > 0.05; k++) {
          yield s.set('drive', steer(here, { x, y }));
          yield s.wait(0.05);
        }
      }
      yield s.set('drive', { x: 0, y: 0 });
      yield s.wait(0.3);
    };
    /** Turns on the spot until the guesses agree. */
    const look = function* () {
      yield s.set('drive', { x: 0.8, y: 0 });
      yield s.until(() => s.controls.dock.enabled);
      yield s.set('drive', { x: 0, y: 0 });
      yield s.wait(0.3);
    };
    s.say('Guesses everywhere. Drive: only those that fit the lidar survive.');
    yield* tour([[-0.5, 0.1], [-0.3, 0.05]]);
    s.say('Two groups: this room looks the same from both ends. Find what is different.');
    yield* tour([[0.1, 0.05], [0.4, 0.05], [0.55, 0.15]]);
    yield* look();
    s.say('One group left. Now it knows where it is.');
    yield s.tap('dock');
    yield s.until(() => run.round() === 1);
    yield s.until(() => run.phase() === 'carry');
    yield s.until(() => run.phase() === 'drive');
    s.say('Carried away. The guesses still sit at the dock: scatter them.');
    yield s.wait(0.5);
    yield s.tap('scatter');
    yield* tour([[-0.25, 0.05], [0.1, 0.05], [0.4, 0.05], [0.55, 0.15]]);
    yield* look();
    yield s.tap('dock');
    yield s.until(() => run.round() === 2);
  },
});
