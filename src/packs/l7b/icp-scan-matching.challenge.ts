import { bench, defineChallenge, QOS, v } from '@kit';
import { Bars, goalMark } from './l7b-plan-draw.ts';
import { boxGeoms, gridFrom, wallsOf } from './l7b-plan-map.ts';
import { Claw, CLAW, CLAW_WELD } from './l7b-localize-claw.ts';
import { Dots } from './l7b-localize-draw.ts';
import { Icp, Points } from './l7b-localize-icp.ts';
import { Autopilot, Base, compose, lidarRover, mapFrame, roverParts, seenFrom, truePose, turned, WALL_HEIGHT } from './l7b-localize-rover.ts';
import type { Fan, Pose } from './l7b-localize-rover.ts';

const ROOM = [
  '###############',
  '#.............#',
  '#.............#',
  '#..........####',
  '#.............#',
  '#.............#',
  '#.............#',
  '#..##.........#',
  '#..##.........#',
  '#.............#',
  '###############',
];
const FAN: Fan = { rays: 90, view: 360, reach: 3, noise: 0.004 };
const HOME: Pose = { x: 0, y: -0.05, yaw: 0 };
/** Where the crane puts the rover down. */
const TRIPS: readonly Pose[] = [{ x: -0.16, y: 0.13, yaw: 0.3 }, { x: 0.5, y: -0.3, yaw: -2 }];
const REACH = 0.17; // metres: points further apart are not paired
const EVERY = 0.22; // seconds between two rounds of matching
const STILL = 0.003; // metres and radians: a round that moves the scan less than this was the last
const GOOD = 2.5; // cm: the dots of two scans never hit the same spots
const DEG = Math.PI / 180;

export default defineChallenge({
  hook: 'A crane moved the rover, and its wheels felt nothing. How far was it?',
  goal: 'Lay the yellow scan onto the dark one, then send the rover home. Do it twice.',
  why: 'Wheels slip and lie. Two lidar scans of the same walls show how far a robot really moved.',
  hints: [
    'Hold Match: each dot pulls towards the nearest dark dot, again and again.',
    'Matching only finds the nearest fit. After a long trip, move and turn the scan first.',
    'Second trip: drag the knob to the rover, turn the scan to about -115 degrees, then match.',
  ],
  simplified: 'The crane rides on invisible rails, and the matching is slowed down so that you can watch it.',
  camera: { from: [0, -0.95, 1.6], look: [0, 0, 0] },
  mat: { size: [1.6, 1.2] },
  controls: {
    guess: { type: 'handle', label: 'Move the scan', at: [HOME.x, HOME.y, 0.16], x: [-0.6, 0.6], y: [-0.42, 0.42] },
    turn: { type: 'slider', label: 'Turn the scan', min: -180, max: 180, step: 5, value: 0, unit: '°', keys: ['KeyQ', 'KeyE'] },
    match: { type: 'hold', label: 'Match', key: 'Space' },
    go: { type: 'tap', label: 'Drive home', key: 'KeyG' },
  },
  mjcf: bench(`<worldbody>${boxGeoms(wallsOf(gridFrom(ROOM, 0.1), 0.004), WALL_HEIGHT)}${lidarRover(HOME, 0, FAN)}${CLAW}</worldbody>${CLAW_WELD}${roverParts(FAN)}`),
  start({ sim, controls, viz, hud, ros, rng, tell, fail, sfx }) {
    const base = new Base({ sim, ros, rng, fan: FAN }), { rover } = base, pilot = new Autopilot(ros, 0.3, false), claw = new Claw(sim);
    const face = viz.face(sim.body('rover_head'), v(0, -0.012, 0.004), 0.027), home = goalMark(viz.zone('disc', v(0.09, 0.09, 0.02), v(HOME.x, HOME.y, 0.02)), 0.09, 0.02);
    const slam = mapFrame(ros, '/scan_matcher'), frame: Pose = { x: 0, y: 0, yaw: 0 }, origin: Pose = { x: 0, y: 0, yaw: 0 };
    slam.node.timer(0.1, () => slam.send(frame));
    const scan = slam.node.subscribe('/scan', 'sensor_msgs/msg/LaserScan', null, QOS.sensor), { angles } = base;
    const old = new Points(FAN.rays), now = new Points(FAN.rays), icp = new Icp(FAN.rays), guess: Pose = { x: 0, y: 0, yaw: 0 };
    const oldDots = viz.add(new Dots(FAN.rays, 0.0085, 'signal', { onTop: true })), newDots = viz.add(new Dots(FAN.rays, 0.0085, 'player', { onTop: true }));
    const pulls = viz.add(new Bars(FAN.rays, 'velocity', 0.0022, 0.125));
    const ghost = viz.ghost(rover);
    const gap = hud.gauge({ label: 'Mean gap between dots', unit: 'cm', min: 0, max: 16, color: 'signal', digits: 1, goal: [0, GOOD] });

    let phase: 'look' | 'carry' | 'match' | 'drive' | 'done' = 'look', trip = 0, t = 0, wait = 0, settled = false, slider = 0, scans = 0;
    const local: Pose = { x: 0, y: 0, yaw: 0 }, p = v(0, 0, 0), q = v(0, 0, 0), up = v(0, 0, 1);
    /** The guess as seen from home, where the old scan was made. */
    const inHome = () => seenFrom(HOME, guess, local);
    const start = { off: 0, turn: 0, rounds: 0 }; // of this trip, for the lesson: the player's first guess, in m and degrees off, and rounds from there
    const seen = v(0, 0, 0), knob = controls.guess.value, here: Pose = { x: 0, y: 0, yaw: 0 };
    const reset = () => {
      guess.x = HOME.x;
      guess.y = HOME.y;
      guess.yaw = 0;
      slider = controls.turn.value;
      seen.copy(knob.set(HOME.x, HOME.y, knob.z));
      settled = false;
      start.rounds = 0;
      icp.pair.fill(-1);
    };
    const enter = (next: typeof phase) => {
      phase = next;
      t = 0;
    };
    reset();
    return {
      phase: () => phase, trip: () => trip, settled: () => settled, error: () => icp.error * 100,
      step(dt) {
        t += dt;
        claw.step(dt);
        base.step(dt);
        const matching = phase === 'match';
        controls.guess.enabled = controls.turn.enabled = controls.match.enabled = matching;
        controls.go.enabled = matching && settled;
        if (phase === 'look' && t > 0.5) {
          if (trip === 0) {
            old.take({ ranges: scan.latest!.ranges, angles });
            for (let i = 0; i < old.count; i++) oldDots.put(i, HOME.x + old.x[i], HOME.y + old.y[i], 0.125);
          }
          claw.carry(TRIPS[trip]);
          sfx('whoosh');
          enter('carry');
        } else if (phase === 'carry' && !claw.busy && t > 3.6) {
          if (scans === 0) scans = base.scans;
          else if (base.scans >= scans + 2) {
            now.take({ ranges: scan.latest!.ranges, angles });
            scans = 0;
            reset();
            enter('match');
            tell(trip === 0 ? 'The wheels say: not moved at all. So the new scan does not fit.' : 'Carried far and turned a lot. Matching alone will not find that: lay the scan roughly right first.');
          }
        } else if (matching) {
          if (knob.x !== seen.x || knob.y !== seen.y) {
            guess.x = knob.x;
            guess.y = knob.y;
            settled = false;
            start.rounds = 0;
          }
          if (controls.turn.value !== slider) {
            slider = controls.turn.value;
            guess.yaw = turned(slider * DEG);
            settled = false;
            start.rounds = 0;
          }
          if (controls.match.value && !settled) {
            if ((wait -= dt) <= 0) {
              wait = EVERY;
              if (start.rounds++ === 0) {
                truePose(rover, here);
                start.off = Math.hypot(guess.x - here.x, guess.y - here.y);
                start.turn = turned(guess.yaw - here.yaw) / DEG;
              }
              icp.match(old, now, inHome(), REACH);
              const moved = icp.move(old, now, local);
              compose(HOME, local, guess);
              if (moved < STILL) {
                settled = true;
                sfx(icp.error * 100 < GOOD ? 'ding' : 'thud');
                tell(icp.error * 100 < GOOD ? 'Everything fits. Now it knows where it stands.' : 'Stuck: the pairs no longer change, but the walls do not fit. Move or turn the scan.');
              } else sfx('tap', 0.4);
            }
          } else wait = 0;
          icp.match(old, now, inHome(), REACH);
          seen.copy(knob.set(Math.max(-0.6, Math.min(0.6, guess.x)), Math.max(-0.42, Math.min(0.42, guess.y)), knob.z));
          if (controls.go.value && settled) {
            // The robot is at `guess` on the map, so the odometry frame lies here:
            compose(guess, seenFrom(base.odom, origin, frame), frame);
            slam.send(frame);
            pilot.go([HOME]);
            sfx('whoosh');
            enter('drive');
          }
        } else if (phase === 'drive') {
          truePose(rover, here);
          const off = Math.hypot(here.x - HOME.x, here.y - HOME.y);
          if (pilot.driving && t < 8) return;
          if (pilot.driving) pilot.stop();
          if (t < 0.6) return;
          if (off > 0.05) {
            enter('done');
            face.mood = 'dizzy';
            return fail(`It believed a wrong match and missed home by ${Math.round(off * 100)} cm. Check the gap first.`);
          }
          home.fill = (trip + 1) / TRIPS.length;
          viz.pop('Home', rover.pos, 'goal');
          sfx('ding');
          if (++trip < TRIPS.length) enter('look');
          else {
            face.mood = 'happy';
            enter('done');
          }
        }
      },
      live(n) {
        const on = phase === 'match' || phase === 'drive' || phase === 'done';
        n.on = phase === 'match' ? 1 : 0;
        n.home = phase === 'drive' || phase === 'done' ? 1 : 0;
        n.n = now.count || FAN.rays;
        n.e = n.gap = on ? icp.error : 0;
        n.S = n.e * n.n;
        Object.assign(n, start);
        if (!on) return { unknown: ['S', 'e'] };
        if (phase !== 'match') return { note: 'Last match' };
      },
      progress: () => trip / TRIPS.length + (phase === 'match' ? 0.3 * Math.max(0, 1 - icp.error * 10) : phase === 'drive' ? 0.4 : 0),
      frame() {
        const on = phase === 'match' || phase === 'drive';
        ghost.visible = newDots.visible = on;
        pulls.visible = phase === 'match';
        gap.set(on ? icp.error * 100 : 0);
        if (!on) return;
        const c = Math.cos(guess.yaw), s = Math.sin(guess.yaw);
        for (let i = 0; i < FAN.rays; i++) {
          if (i >= now.count) {
            newDots.put(i, 0, 0, 0, 0);
            pulls.hide(i);
            continue;
          }
          const x = guess.x + c * now.x[i] - s * now.y[i], y = guess.y + s * now.x[i] + c * now.y[i], k = icp.pair[i];
          newDots.put(i, x, y, 0.125);
          if (k < 0) pulls.hide(i);
          else pulls.set(i, p.set(x, y, 0), q.set(HOME.x + old.x[k], HOME.y + old.y[k], 0));
        }
        ghost.position.set(guess.x, guess.y, 0.03);
        ghost.quaternion.setFromAxisAngle(up, guess.yaw);
      },
    };
  },
  *solution(s) {
    const { run } = s;
    s.say('First scan at home. Then the crane takes the rover away.');
    yield s.until(() => run.phase() === 'match');
    yield s.wait(1);
    s.say('Each yellow dot pulls to its nearest dark dot. Repeat until nothing moves.');
    yield s.hold('match', run.settled);
    yield s.wait(0.6);
    s.say('A small gap: a good match. Home!');
    yield s.tap('go');
    yield s.until(() => run.trip() === 1);
    yield s.until(() => run.phase() === 'match');
    s.say('Far away and turned: the nearest dots are the wrong ones, so start with a good guess.');
    yield s.set('guess', [TRIPS[1].x - 0.02, TRIPS[1].y + 0.03, 0.16], 1);
    yield s.set('turn', -105, 1.2);
    yield s.wait(0.3);
    s.say('Now matching does the fine work.');
    yield s.hold('match', run.settled);
    yield s.wait(0.6);
    yield s.tap('go');
    yield s.until(() => run.trip() === 2);
  },
});
