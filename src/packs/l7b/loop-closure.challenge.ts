import { bench, defineChallenge, QOS, v } from '@kit';
import { Bars } from './l7b-plan-draw.ts';
import { boxGeoms, gridFrom, wallsOf } from './l7b-plan-map.ts';
import type { Spot } from './l7b-plan-map.ts';
import { Dots } from './l7b-localize-draw.ts';
import { relax } from './l7b-localize-graph.ts';
import type { Edge } from './l7b-localize-graph.ts';
import { Icp, Points } from './l7b-localize-icp.ts';
import { Base, compose, lidarRover, mapFrame, roverParts, seenFrom, truePose, turned, WALL_HEIGHT } from './l7b-localize-rover.ts';
import type { Fan, Pose } from './l7b-localize-rover.ts';

/** Two blocks with a corridor around each: an 8. */
const ROOM = Array.from({ length: 11 }, (_, row) => Array.from({ length: 19 }, (_, col) =>
  (row % 10 === 0 || col % 18 === 0 || (row > 3 && row < 7 && ((col > 3 && col < 8) || (col > 10 && col < 15))) ? '#' : '.')).join(''));
const FAN: Fan = { rays: 36, view: 360, reach: 0.6, noise: 0.004 };
const START: Pose = { x: -0.35, y: -0.3, yaw: 0 };
/** Middle of the corridors: around the left block, then around the right one, and all of it again. */
const EIGHT = [[0, -0.3], [0, 0.3], [-0.7, 0.3], [-0.7, -0.3], [0, -0.3], [0.7, -0.3], [0.7, 0.3], [0, 0.3], [0, -0.3]];
const TOUR: readonly Spot[] = [START, ...[...EIGHT, [-0.7, -0.3], [-0.7, 0.3], [0, 0.3], [0.7, 0.3]].map(([x, y]) => ({ x, y }))];
const LENGTHS = TOUR.map((p, i) => (i ? Math.hypot(p.x - TOUR[i - 1].x, p.y - TOUR[i - 1].y) : 0));
const TOTAL = LENGTHS.reduce((a, b) => a + b, 0);
const WEAR = [0, 0.018] as const; // the right wheel is 1.8 % smaller than the robot believes
const EVERY = 0.1, MOST = 110; // metres between two places, and the most places
const RECENT = 12; // places
const PICK = 0.1, RIGHT = 0.12; // metres: reach of the knob, and how far apart two views of one place may be
const FIXED = 6; // cm

export default defineChallenge({
  hook: 'One worn wheel, and the map bends. Has the rover been here before?',
  goal: 'Close a loop around each block, so that the whole map snaps straight.',
  why: 'Every robot drifts. Seeing a known place again tells it how much, and it can mend the whole way back.',
  hints: [
    'Hold Drive until the rover is back where it has been before.',
    'Where on the old trail does the rover really stand? Put the knob there, tap Same place.',
    'Corners look alike, and a wrong pair bends the map. Join only what is truly one place.',
  ],
  simplified: 'The rover keeps to the middle of the corridors by itself. Its map is made only from wheels and lidar.',
  camera: { from: [0, -0.95, 1.8], look: [0, 0, 0] },
  mat: { size: [2, 1.2] },
  controls: {
    drive: { type: 'hold', label: 'Drive', key: 'Space' },
    place: { type: 'handle', label: 'Old place', at: [-0.35, 0, 0.13], x: [-0.95, 0.95], y: [-0.55, 0.55] },
    close: { type: 'tap', label: 'Same place', key: 'KeyG' },
  },
  mjcf: bench(`<worldbody>${boxGeoms(wallsOf(gridFrom(ROOM, 0.1), 0.004), WALL_HEIGHT)}${lidarRover(START, 0, FAN)}</worldbody>${roverParts(FAN)}`),
  start({ sim, controls, viz, hud, ros, rng, tell, fail, sfx }) {
    const base = new Base({ sim, ros, rng, fan: FAN, wear: WEAR }), { rover } = base;
    const face = viz.face(sim.body('rover_head'), v(0, -0.012, 0.004), 0.027);
    const slam = mapFrame(ros, '/slam_toolbox'), frame: Pose = { x: 0, y: 0, yaw: 0 }, origin: Pose = { x: 0, y: 0, yaw: 0 };
    const said = slam.node.publisher('/pose', 'geometry_msgs/msg/PoseWithCovarianceStamped');
    said.msg.header.frame_id = 'map';
    const scan = slam.node.subscribe('/scan', 'sensor_msgs/msg/LaserScan', null, QOS.sensor), { angles } = base;

    // The pose graph: where the robot thinks each place is, where it really was, and what it saw there.
    const places: Pose[] = [], truth: Pose[] = [], shown: Pose[] = [], views: Points[] = [], edges: Edge[] = [], odomAt: Pose = { x: 0, y: 0, yaw: 0 };
    const now: Pose = { x: 0, y: 0, yaw: 0 }, here: Pose = { x: 0, y: 0, yaw: 0 }, step: Pose = { x: 0, y: 0, yaw: 0 };
    const icp = new Icp(FAN.rays), match: Pose = { x: 0, y: 0, yaw: 0 }, back: Pose = { x: 0, y: 0, yaw: 0 };
    const cloud = viz.add(new Dots(MOST * FAN.rays, 0.0062, 'signal', { onTop: true })), trail = viz.add(new Bars(MOST, 'signal', 0.003, 0.122));
    const beads = viz.add(new Dots(MOST, 0.011, 'signal', { onTop: true })), links = viz.add(new Bars(4, 'goal', 0.006, 0.13));
    const mark = viz.add(new Dots(1, 0.024, 'player', { onTop: true })), overlay = viz.add(new Dots(FAN.rays, 0.0078, 'player', { onTop: true }));
    const ghost = viz.ghost(rover), up = v(0, 0, 1);
    const wrong = hud.gauge({ label: 'Map is off by', unit: 'cm', min: 0, max: 30, color: 'danger', digits: 1, goal: [0, FIXED] });
    const differ = hud.gauge({ label: 'Views differ by', unit: 'cm', min: 0, max: 15, color: 'signal', digits: 1 });

    const addPlace = () => {
      const id = places.length;
      if (id > 0) edges.push({ a: id - 1, b: id, at: { ...seenFrom(odomAt, base.odom, step) }, xy: 0.01, yaw: 0.04 });
      Object.assign(odomAt, base.odom);
      places.push({ ...now });
      shown.push({ ...now });
      truth.push(truePose(rover, { x: 0, y: 0, yaw: 0 }));
      views.push(new Points(FAN.rays).take({ ranges: scan.latest!.ranges, angles }));
      // The first time only: say what coming back looks like.
      if (closed > 0 || nudged || !truth.some((p, i) => i < id - RECENT && Math.hypot(p.x - truth[id].x, p.y - truth[id].y) < 0.07)) return;
      nudged = true;
      tell('It has been here before! Stop. Put the knob on that spot of the old trail, then tap Same place.');
    };
    /** Mean error of the places. */
    const off = () => {
      let sum = 0;
      for (let i = 0; i < places.length; i++) sum += Math.hypot(places[i].x - truth[i].x, places[i].y - truth[i].y);
      return (100 * sum) / Math.max(1, places.length);
    };

    // /corridor_follower: drives along the middle of the corridors.
    const follower = ros.node('/corridor_follower'), velocity = follower.publisher('/cmd_vel', 'geometry_msgs/msg/Twist');
    let along = 0.1;
    const carrot = { x: 0, y: 0 };
    const spotAt = (metres: number) => {
      let left = metres, leg = 1;
      while (leg < TOUR.length - 1 && left > LENGTHS[leg]) left -= LENGTHS[leg++];
      const a = TOUR[leg - 1], b = TOUR[leg], k = Math.min(1, left / LENGTHS[leg]);
      carrot.x = a.x + (b.x - a.x) * k;
      carrot.y = a.y + (b.y - a.y) * k;
      return carrot;
    };
    const joined = [{ E: 0, n: 0 }, { E: 0, n: 0 }]; // for the lesson: the gap (m) that each loop closed, and the steps it had grown over
    let ended = false, nudged = false, closed = 0, since = 0, picked = -1, judge = Infinity, error = 0, wait = 0;
    follower.timer(0.02, () => {
      const go = controls.drive.value && controls.drive.enabled;
      truePose(rover, here);
      while (along < TOTAL && Math.hypot(spotAt(along).x - here.x, carrot.y - here.y) < 0.1) along += 0.005;
      const to = turned(Math.atan2(carrot.y - here.y, carrot.x - here.x) - here.yaw);
      velocity.msg.linear.x = go ? 0.3 * Math.max(0.2, Math.cos(to)) : 0;
      velocity.msg.angular.z = go ? Math.max(-3, Math.min(3, 6 * to)) : 0;
      velocity.publish();
    });

    /** Compares the view from the picked place with the view from the newest one. */
    const compare = () => {
      const last = places.length - 1;
      match.x = match.y = 0;
      match.yaw = turned(places[last].yaw - places[picked].yaw);
      for (let i = 0; i < 25; i++) {
        icp.match(views[picked], views[last], match, 0.15);
        if (icp.move(views[picked], views[last], match) < 1e-4) break;
      }
    };
    /** How far the newest place lies from where the picked one says it is, and the steps since the map was last right. */
    const measure = (out: { E: number; n: number }) => {
      const last = places.length - 1, to = compose(places[picked], match, back);
      out.E = Math.hypot(to.x - places[last].x, to.y - places[last].y);
      out.n = closed > 0 ? Math.max(1, Math.min(since, last - picked)) : last - picked;
    };
    /** Is `at` really where place `b` is, seen from place `a`? */
    const fits = (at: Pose, a: number, b: number) => {
      const real = seenFrom(truth[a], truth[b], step);
      return Math.hypot(real.x - at.x, real.y - at.y) <= RIGHT && Math.abs(turned(real.yaw - at.yaw)) <= 0.5;
    };
    return {
      closed: () => closed, places: () => places.length, error: () => error, true: truth, thought: places,
      step(dt) {
        base.step(dt);
        if (base.scans === 0) return;
        if (places.length === 0) {
          Object.assign(now, base.odom);
          addPlace();
        }
        const last = places.length - 1;
        seenFrom(odomAt, base.odom, step);
        compose(places[last], step, now);
        if (Math.hypot(step.x, step.y) > EVERY && places.length < MOST) {
          addPlace();
          since++;
          error = off();
        }
        controls.drive.enabled = !ended && judge === Infinity;
        controls.close.enabled = controls.drive.enabled && picked >= 0 && places.length > RECENT;
        if ((wait -= dt) <= 0) {
          wait = 0.05;
          compose(now, seenFrom(base.odom, origin, frame), frame);
          slam.send(frame);
          said.msg.pose.pose.position.x = now.x;
          said.msg.pose.pose.position.y = now.y;
          said.publish();
          // Which place does the knob mark? Places from just now do not count.
          const { x, y } = controls.place.value;
          let least = PICK;
          picked = -1;
          for (let i = 0; i < places.length - RECENT; i++) {
            const d = Math.hypot(places[i].x - x, places[i].y - y);
            if (d < least) [picked, least] = [i, d];
          }
          if (picked >= 0) compare();
        }
        if (ended) return;
        if ((judge -= dt) <= 0) {
          judge = Infinity;
          const { at, a, b } = edges[edges.length - 1];
          if (!fits(at, a, b)) {
            ended = true;
            face.mood = 'dizzy';
            return fail('Those were two different places, even if they look alike. The wrong link bent the whole map.');
          }
          closed++;
          since = 0;
          viz.pop(`Loop ${closed} closed`, rover.pos, 'goal');
          sfx('ding');
          face.mood = 'happy';
          if (closed === 1) tell('Mended. Now drive on around the other block: the drift starts again.');
          else ended = true;
        } else if (controls.close.value && picked >= 0 && judge === Infinity) {
          const id = places.length - 1;
          if (closed > 0 && since < 15) return tell('Nothing new to mend yet. Drive on around the other block.');
          compare();
          // The right place, but the matching has slipped: that is not the player's mistake.
          if (Math.hypot(truth[picked].x - truth[id].x, truth[picked].y - truth[id].y) < RIGHT && !fits(match, picked, id)) return tell('The right place, but the two views do not fit from here. Drive a little further.');
          edges.push({ a: picked, b: id, at: { ...match }, xy: 0.008, yaw: 0.02 });
          measure(joined[closed]);
          relax(places, edges);
          links.set(closed, places[picked], places[id]);
          error = off();
          judge = 1;
          sfx('whoosh');
        } else if (along >= TOTAL && judge === Infinity) {
          ended = true;
          face.mood = 'worried';
          fail('The tour is over and the map is still bent. Stop when the rover sees an old place again.');
        }
      },
      live(n) {
        n.picked = picked >= 0 && judge === Infinity && !ended ? 1 : 0;
        n.closed = closed;
        n.E = n.n = n.d = 0;
        if (n.picked) measure(n as { E: number; n: number } & typeof n);
        if (n.picked) n.d = n.E / n.n;
        joined.forEach(({ E, n: steps }, i) => { n[`gap${i}`] = E; n[`steps${i}`] = steps; });
        if (!n.picked) return { unknown: ['E', 'n', 'd'] };
      },
      progress: () => (closed >= 2 ? 1 : (closed + 0.4 * Math.min(1, since / 26)) / 2),
      frame() {
        const { x, y } = now;
        let n = 0;
        for (let i = 0; i < places.length; i++) {
          const p = shown[i], to = places[i], view = views[i];
          p.x += (to.x - p.x) * 0.12;
          p.y += (to.y - p.y) * 0.12;
          p.yaw = turned(p.yaw + turned(to.yaw - p.yaw) * 0.12);
          const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
          for (let k = 0; k < view.count; k++) cloud.put(n++, p.x + c * view.x[k] - s * view.y[k], p.y + s * view.x[k] + c * view.y[k], 0.118);
          beads.put(i, p.x, p.y, 0.125);
          if (i > 0) trail.set(i, shown[i - 1], p);
        }
        ghost.position.set(x, y, 0.03);
        ghost.quaternion.setFromAxisAngle(up, now.yaw);
        const showing = picked >= 0 && picked < views.length;
        mark.visible = overlay.visible = showing;
        if (showing) {
          mark.put(0, shown[picked].x, shown[picked].y, 0.128);
          // The old view, laid over the rover the way the matching has turned it.
          const last = shown[shown.length - 1], view = views[picked], a = seenFrom(match, origin, back), c = Math.cos(last.yaw), s = Math.sin(last.yaw);
          for (let k = 0; k < FAN.rays; k++) {
            if (k >= view.count) {
              overlay.put(k, 0, 0, 0, 0);
              continue;
            }
            const px = a.x + Math.cos(a.yaw) * view.x[k] - Math.sin(a.yaw) * view.y[k], py = a.y + Math.sin(a.yaw) * view.x[k] + Math.cos(a.yaw) * view.y[k];
            overlay.put(k, last.x + c * px - s * py, last.y + s * px + c * py, 0.126);
          }
        }
        wrong.set(Math.min(30, error));
        differ.set(showing ? icp.error * 100 : 0);
      },
    };
  },
  *solution(s) {
    const { run } = s;
    /** The old place that is nearest to where the rover really is. */
    const nearest = () => {
      const last = run.true.length - 1;
      let best = 0, least = Infinity;
      for (let i = 0; i < last - RECENT; i++) {
        const d = Math.hypot(run.true[i].x - run.true[last].x, run.true[i].y - run.true[last].y);
        if (d < least) [best, least] = [i, d];
      }
      return { at: run.thought[best], least };
    };
    s.say('The trail and the dots are the map. One wheel is worn, so they bend more and more.');
    yield s.hold('drive', () => nearest().least < 0.05);
    s.say('Back at the start! Mark that old place on the trail.');
    yield s.set('place', [nearest().at.x, nearest().at.y, 0.13], 1);
    yield s.wait(0.6);
    s.say('Both views fit. Join them, and the error spreads out over the whole loop.');
    yield s.tap('close');
    yield s.until(() => run.closed() === 1);
    yield s.wait(1);
    s.say('Now around the other block.');
    const count = run.places();
    yield s.hold('drive', () => run.places() > count + 16 && nearest().least < 0.05);
    s.say('This crossing is known from the first loop.');
    yield s.set('place', [nearest().at.x, nearest().at.y, 0.13], 1);
    yield s.wait(0.6);
    yield s.tap('close');
    yield s.wait(3);
  },
});
