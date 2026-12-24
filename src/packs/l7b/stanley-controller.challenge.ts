import { bench, defineChallenge, QOS, v } from '@kit';
import { Bars, goalMark } from './l7b-plan-draw.ts';
import { Car, carBody, carMotors, LOCK, NOSE } from './l7b-follow-car.ts';
import { limit, wrap } from './l7b-follow-base.ts';
import { Line, servePlan, SPACING } from './l7b-follow-path.ts';

const ASIDE = 0.13; // metres that each part of the lap starts beside the end of the last one
/** Points on a part of a circle around x, 0. */
const bend = (x: number, r: number, from: number) => Array.from({ length: 7 }, (_, i) => { const a = from + (i / 6) * Math.PI; return { x: x + r * Math.cos(a), y: r * Math.sin(a) }; });
/**
 * One lap: slowly along the near side and around the right end, then fast along the far side and around the left end.
 * The lane is a funnel at first. From `gate` on it is `neck` metres wide to each side, and after `open` it is `wide`.
 */
const PARTS = [
  { speed: 0.35, gate: 0.14, open: 0.3, neck: 0.026, wide: 0.035, spots: [{ x: -0.55, y: -0.5 }, { x: -0.1, y: -0.5 }, ...bend(0.5, 0.5, -Math.PI / 2)] },
  { speed: 0.8, gate: 0.26, open: 0.36, neck: 0.022, wide: 0.06, spots: [{ x: 0.45, y: 0.37 }, { x: -0.1, y: 0.37 }, ...bend(-0.6, 0.37, Math.PI / 2)] },
];
const COUNT = 4, RUN_UP = 0.3; // two laps, and metres of the last part that it drives again before a lap

export default defineChallenge({
  hook: 'Pointing the right way is not enough: you can drive beside the line.',
  goal: 'Drive two laps in the lane. Each jump of the line needs the right correction.',
  why: 'Stanley, the car that won the 2005 DARPA desert race, steered with these two corrections.',
  hints: [
    'Heading alone: the car runs next to the line for ever. It needs some distance correction.',
    'Slow part: the lane gets narrow soon, go for the line hard. Fast part: that would swing.',
    'Change it on the way: about 3.8 before the slow part, about 1.5 before the fast one.',
  ],
  simplified: 'The car is simulated by MuJoCo. The ROS 2 graph is a small copy that runs in your browser.',
  camera: { from: [0, -1.1, 2], look: [0, 0.02, 0] },
  mat: { size: [2.4, 1.4] },
  controls: {
    heading: { type: 'toggle', label: 'Fix heading', key: 'KeyF' },
    distance: { type: 'slider', label: 'Fix distance', min: 0, max: 8, step: 0.1, value: 0, keys: ['KeyA', 'KeyD'] },
    drive: { type: 'tap', label: 'Drive', key: 'Space' },
  },
  mjcf: bench(`<worldbody>${carBody({ x: -0.75, y: -0.37 })}</worldbody><actuator>${carMotors}</actuator>`),

  start({ sim, controls, viz, hud, ros, tell, sfx }) {
    const car = new Car({ sim, ros }), sendPlan = servePlan(ros);
    const face = viz.face(sim.body('car_head'), v(0, -0.012, 0.002), 0.024);
    const plot = hud.plot({ label: 'What Stanley corrects', min: -20, max: 20, seconds: 6, lines: [{ label: 'Distance, cm', color: 'danger' }, { label: 'Heading, degrees', color: 'signal' }] });
    const trail = viz.trail('velocity', { beads: 110, every: 0.04, size: 0.006 });
    const gapLine = viz.line('danger', { width: 0.007 }), looks = viz.arrow('velocity', { scale: 0.2, width: 0.007 }), should = viz.arrow('signal', { scale: 0.2, width: 0.005 });
    const a = v(0, 0, 0), b = v(0, 0, 0);
    /** Half the width of the lane: a funnel first, narrow after that. */
    const lane = ({ gate, open, neck, wide }: (typeof PARTS)[number], along: number) => {
      const before = Math.max(0, Math.min(1, (gate - along) / 0.08)), after = Math.max(0, Math.min(1, (along - open) / 0.08));
      return neck + before * (ASIDE + 0.03 - neck) + after * (wide - neck);
    };
    const lines = PARTS.map((part) => {
      const line = new Line(part.spots), color = part.speed > 0.5 ? 'velocity' : 'signal', left = line.beside(1);
      viz.add(new Bars(260, color, 0.006, 0.004)).path(line.points);
      for (const sign of [1, -1]) {
        viz.add(new Bars(260, color, 0.0022, 0.003)).path(line.points.map(({ x, y }, i) => {
          const wide = sign * lane(part, i * SPACING);
          return { x: x + (left[i].x - x) * wide, y: y + (left[i].y - y) * wide };
        }));
      }
      viz.label(`${part.speed > 0.5 ? 'Fast' : 'Slow'}: ${part.speed} m/s`, 'velocity').at(v(0, part.speed > 0.5 ? 0.16 : -0.24, 0.01));
      return line;
    });
    const zone = goalMark(viz.zone('disc', v(0.075, 0.075, 0.03), v(0, 0, 0.03)), 0.075);
    let done = 0, part = PARTS[0], line = lines[0], ahead = false, going = false, won = false, lost = 0, off = 0, error = 0, swings = 0, side = 0;
    const used = [0, 0]; // for the lesson: the mean distance correction in each jump
    let jumped = 0; // seconds of this jump
    /** Follow part `i` from now on. `ahead` is true on the run-up, which is the end of the part before. */
    const follow = (i: number, near: number) => {
      part = PARTS[(i + 2) % 2];
      line = lines[(i + 2) % 2];
      line.near = near;
      jumped = 0;
      swings = side = off = 0; // measured from the old line: not a swing across the new one
      sendPlan(line);
      const { x, y } = lines[done % 2].points[lines[done % 2].end];
      zone.pos.set(x, y, 0.03);
    };
    const runUp = () => {
      ahead = true;
      const { points, end } = lines[(done + 1) % 2], from = end - Math.round(RUN_UP / SPACING), { x, y } = points[from], turn = Math.atan2(points[from + 1].y - y, points[from + 1].x - x);
      follow(done - 1, from);
      car.place(x - NOSE * Math.cos(turn), y - NOSE * Math.sin(turn), turn);
    };
    runUp();

    // --- /stanley_controller: steering = heading error + arctan(gain x distance / speed) ---
    const node = ros.node('/stanley_controller'), command = node.publisher('/ackermann_cmd', 'ackermann_msgs/msg/AckermannDriveStamped');
    node.subscribe('/plan', 'nav_msgs/msg/Path', null, QOS.latched);
    node.subscribe('/odom', 'nav_msgs/msg/Odometry', () => {
      line.track(car.nose.x, car.nose.y); // Stanley looks at the front axle
      off = line.off;
      error = wrap(line.heading - car.heading);
      const { drive } = command.msg;
      drive.speed = going && lost === 0 ? part.speed : 0;
      drive.steering_angle = going ? limit((controls.heading.value ? error : 0) + Math.atan((-controls.distance.value * off) / Math.max(0.1, car.speed)), LOCK) : 0;
      command.publish();
    });

    const lose = () => {
      lost = 1.4;
      face.mood = 'dizzy';
      sfx('fail');
      const early = line.along < part.open + 0.1;
      if (swings >= 3 || (swings === 2 && early)) tell(controls.heading.value ? 'It overshoots and weaves: too much distance correction for this speed.' : 'It shoots across the line: nothing turns it straight again.');
      else if (controls.distance.value < 0.3) tell('It points the right way, but it stays beside the line.');
      else tell(early ? 'Not back on the line in time. It needs more distance correction.' : 'It drifts out in the bend. It needs more distance correction.');
    };
    return {
      done: () => done,
      ready: () => !going,
      along: () => (ahead ? 0 : line.along),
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
          done -= done % 2; // the whole lap again: one lucky correction at a time would get around as well
          runUp();
          face.mood = 'calm';
          return;
        }
        trail.add(a.copy(car.nose).setZ(0.008), dt);
        plot.push(limit(100 * off, 20), limit((error * 180) / Math.PI, 20));
        if (Math.abs(off) > 0.012 && Math.sign(off) !== side) {
          side = Math.sign(off);
          swings++;
        }
        if (ahead) {
          if (line.near < line.end - 3) return;
          ahead = false;
          return follow(done, 0);
        }
        if (line.along < part.open) {
          jumped += dt;
          used[done % 2] += (controls.distance.value - used[done % 2]) * (dt / jumped);
        }
        if (Math.abs(off) > lane(part, line.along)) return lose();
        if (line.near < line.end - 3) return;
        sfx('ding');
        done++;
        viz.pop(done === COUNT ? 'Two laps!' : 'On the line!', zone.pos, 'goal');
        if (done === COUNT) {
          won = true;
          face.mood = 'happy';
          return;
        }
        follow(done, 0);
        if (done === 1) tell('The line jumps, and the car gets more than twice as fast.');
      },
      progress: () => (won ? 1 : (done + Math.min(0.98, ahead ? 0 : line.near / line.end)) / COUNT),
      live(n) {
        n.h = controls.heading.value ? error : 0;
        n.k = controls.distance.value;
        n.e = -off; // the line is this far to the left
        n.v = going ? Math.max(0.1, car.speed) : part.speed;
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
    const { run } = s;
    s.say('Only the heading is corrected: the car drives beside the line.');
    yield s.set('heading', true);
    yield s.tap('drive');
    yield s.wait(0.5);
    yield s.until(run.ready);
    s.say('Now the distance too. The lane gets narrow soon, so go for the line hard.');
    yield s.set('distance', 3.8, 0.8);
    yield s.tap('drive');
    for (let part = 0; part < COUNT; part++) {
      yield s.until(() => run.done() === part && run.along() > 0.7, 20);
      if (part === 0) s.say('The fast part comes next. The same correction would swing, so use less.');
      if (part === 1) s.say('And more again before it gets slow and narrow.');
      if (part < COUNT - 1) yield s.set('distance', part % 2 ? 3.8 : 1.5, 0.5);
    }
    yield s.wait(12);
  },
});
