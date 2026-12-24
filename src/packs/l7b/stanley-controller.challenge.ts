import { bench, defineChallenge, QOS, v } from '@kit';
import { Bars, goalMark } from './l7b-plan-draw.ts';
import { Car, carBody, carMotors, LOCK } from './l7b-follow-car.ts';
import { limit, wrap } from './l7b-follow-base.ts';
import { Line, servePlan, SPACING } from './l7b-follow-path.ts';

const ASIDE = 0.13; // metres that the car starts beside the line
/** Two lines: along the near side, then all the way round and faster. The second starts beside the end of the first. */
const LINES = [
  [{ x: -0.95, y: -0.42 }, { x: -0.6, y: -0.42 }, { x: -0.25, y: -0.42 }, { x: 0.1, y: -0.3 }, { x: 0.42, y: -0.38 }, { x: 0.65, y: -0.25 }, { x: 0.73, y: 0 }],
  [{ x: 0.87, y: -0.02 }, { x: 0.85, y: 0.16 }, { x: 0.73, y: 0.35 }, { x: 0.5, y: 0.45 }, { x: 0.15, y: 0.4 }, { x: -0.2, y: 0.3 }, { x: -0.5, y: 0.34 }, { x: -0.95, y: 0.42 }],
];
const RUNS = [{ speed: 0.35, room: 0.26, wide: 0.027 }, { speed: 0.8, room: 0.7, wide: 0.055 }];

export default defineChallenge({
  hook: 'Pointing the right way is not enough: you can drive beside the line.',
  goal: 'Get the car onto the line and keep it in the lane: once slow, once fast.',
  why: 'Stanley, the car that won the 2005 DARPA desert race, steered with these two corrections.',
  hints: [
    'Heading alone: the car runs next to the line for ever. It needs some distance correction.',
    'Too much distance correction makes it weave, most of all when it is fast.',
    'Fix heading on. Distance about 3 for the slow run, and about 1.5 for the fast one.',
  ],
  simplified: 'The car is simulated by MuJoCo. The ROS 2 graph is a small copy that runs in your browser.',
  camera: { from: [0, -1.1, 2], look: [0, 0.02, 0] },
  mat: { size: [2.4, 1.4] },
  controls: {
    heading: { type: 'toggle', label: 'Fix heading', key: 'KeyF' },
    distance: { type: 'slider', label: 'Fix distance', min: 0, max: 8, step: 0.1, value: 0, keys: ['KeyA', 'KeyD'] },
    drive: { type: 'tap', label: 'Drive', key: 'Space' },
  },
  mjcf: bench(`<worldbody>${carBody({ x: LINES[0][0].x, y: LINES[0][0].y + ASIDE })}</worldbody><actuator>${carMotors}</actuator>`),

  start({ sim, controls, viz, hud, ros, tell, sfx }) {
    const car = new Car({ sim, ros }), { body } = car, sendPlan = servePlan(ros);
    const face = viz.face(sim.body('car_head'), v(0, -0.012, 0.002), 0.024);
    const plot = hud.plot({ label: 'What Stanley corrects', min: -20, max: 20, seconds: 6, lines: [{ label: 'Distance, cm', color: 'danger' }, { label: 'Heading, degrees', color: 'velocity' }] });
    const middle = viz.add(new Bars(260, 'signal', 0.006, 0.004)), edges = [viz.add(new Bars(260, 'signal', 0.0022, 0.003)), viz.add(new Bars(260, 'signal', 0.0022, 0.003))];
    const trail = viz.trail('velocity', { beads: 150, every: 0.04, size: 0.006 });
    const gapLine = viz.line('danger', { width: 0.007 }), looks = viz.arrow('velocity', { scale: 0.2, width: 0.007 }), should = viz.arrow('signal', { scale: 0.2, width: 0.005 });
    const zone = goalMark(viz.zone('disc', v(0.085, 0.085, 0.03), v(0, 0, 0.03)), 0.085);
    const a = v(0, 0, 0), b = v(0, 0, 0);
    let run = 0, line = new Line(LINES[0]), going = false, won = false, lost = 0, off = 0, error = 0, swings = 0, side = 0;
    const used = [0, 0]; // for the lesson: the distance correction of each run
    let startX = body.pos.x, startY = body.pos.y, startTurn = 0;
    /** Half the width of the lane here: a funnel first, narrow after that. */
    const lane = (along: number) => {
      const { wide, room } = RUNS[Math.min(run, 1)];
      return wide + Math.max(0, Math.min(1, 2.5 * (1 - along / room))) * (ASIDE + 0.02);
    };
    const show = () => {
      line = new Line(LINES[run]);
      middle.path(line.points);
      const at = line.points.map((_, i) => lane(i * SPACING));
      const left = line.beside(1), { points } = line;
      [1, -1].forEach((sign, k) => edges[k].path(points.map(({ x, y }, i) => ({ x: x + (left[i].x - x) * sign * at[i], y: y + (left[i].y - y) * sign * at[i] }))));
      zone.pos.set(points[line.end].x, points[line.end].y, 0.03);
      sendPlan(line);
      line.track(car.nose.x, car.nose.y);
    };
    show();

    // --- /stanley_controller: steering = heading error + arctan(gain x distance / speed) ---
    const node = ros.node('/stanley_controller'), command = node.publisher('/ackermann_cmd', 'ackermann_msgs/msg/AckermannDriveStamped');
    node.subscribe('/plan', 'nav_msgs/msg/Path', null, QOS.latched);
    node.subscribe('/odom', 'nav_msgs/msg/Odometry', () => {
      line.track(car.nose.x, car.nose.y); // Stanley looks at the front axle
      off = line.off;
      error = wrap(line.heading - car.heading);
      const { drive } = command.msg, { speed } = RUNS[Math.min(run, 1)];
      drive.speed = going && lost === 0 ? speed : 0;
      drive.steering_angle = going ? limit((controls.heading.value ? error : 0) + Math.atan((-controls.distance.value * off) / Math.max(0.1, car.speed)), LOCK) : 0;
      command.publish();
    });

    const lose = () => {
      lost = 1.4;
      face.mood = 'dizzy';
      sfx('fail');
      const early = line.along < 2 * RUNS[run].room;
      if (swings >= 3 || (swings === 2 && early)) tell(controls.heading.value ? 'It overshoots and weaves: too much distance correction for this speed.' : 'It shoots across the line: nothing turns it straight again.');
      else if (controls.distance.value < 0.3) tell('It points the right way, but it stays beside the line.');
      else tell(early ? 'Not back on the line in time. It needs more distance correction.' : 'It drifts out in the bend. It needs more distance correction.');
    };
    return {
      run: () => run,
      ready: () => !going,
      step(dt) {
        car.step(dt);
        controls.drive.enabled = !going && !won;
        if (won) return;
        if (controls.drive.value && !going) {
          going = true;
          swings = side = 0;
          sfx('whoosh', 0.5);
          trail.clear();
        }
        if (!going) return;
        if (lost > 0) {
          lost -= dt;
          if (lost > 0) return;
          lost = 0;
          going = false;
          car.place(startX, startY, startTurn);
          line = new Line(LINES[run]);
          face.mood = 'calm';
          return;
        }
        trail.add(a.copy(car.nose).setZ(0.008), dt);
        plot.push(limit(100 * off, 20), limit((error * 180) / Math.PI, 20));
        if (Math.abs(off) > 0.012 && Math.sign(off) !== side) {
          side = Math.sign(off);
          swings++;
        }
        used[run] = controls.distance.value;
        if (Math.abs(off) > lane(line.along)) return lose();
        if (line.near < line.end - 3) return;
        sfx('ding');
        viz.pop('On the line!', zone.pos, 'goal');
        if (++run === RUNS.length) {
          won = true;
          face.mood = 'happy';
          return;
        }
        going = false;
        [startX, startY, startTurn] = [body.pos.x, body.pos.y, car.heading];
        show();
        tell('A new line, 13 cm to the side, and more than twice as fast.');
      },
      progress: () => (won ? 1 : (run + Math.min(0.98, going ? line.near / line.end : 0)) / RUNS.length),
      live(n) {
        n.h = controls.heading.value ? error : 0;
        n.k = controls.distance.value;
        n.e = -off; // the line is this far to the left
        n.v = going ? Math.max(0.1, car.speed) : RUNS[Math.min(run, 1)].speed;
        n.d = n.h + Math.atan((n.k * n.e) / n.v);
        n.fixed = +controls.heading.value;
        [n.slow, n.fast] = used;
        if (!going) return { note: 'At the start' };
      },
      frame() {
        const here = line.points[line.near];
        a.copy(car.nose).setZ(0.05);
        gapLine.set(b.set(here.x, here.y, 0.02), a.setZ(0.02));
        gapLine.visible = Math.abs(off) > 0.008;
        should.set(a.setZ(0.06), b.set(Math.cos(line.heading), Math.sin(line.heading), 0));
        looks.set(a, b.set(Math.cos(car.heading), Math.sin(car.heading), 0));
        if (lost === 0 && !won) face.mood = Math.abs(off) > 0.05 ? 'worried' : 'calm';
      },
    };
  },

  *solution(s) {
    const { run, controls } = s;
    s.say('Only the heading is corrected: the car drives beside the line.');
    yield s.set('heading', true);
    yield s.tap('drive');
    yield s.wait(0.5);
    yield s.until(run.ready);
    s.say('Now the distance too: far from the line, steer more towards it.');
    yield s.set('distance', 3.2, 0.8);
    yield s.tap('drive');
    yield s.until(() => run.run() === 1 && controls.drive.enabled, 20);
    s.say('Fast now. The same correction would make it weave, so use less.');
    yield s.set('distance', 1.5, 0.8);
    yield s.tap('drive');
    yield s.wait(12);
  },
});
