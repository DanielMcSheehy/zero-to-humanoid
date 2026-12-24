import { bench, defineChallenge, defineMessage, QOS, v } from '@kit';
import { Bars, goalMark } from './l7b-plan-draw.ts';
import { boxGeoms } from './l7b-plan-map.ts';
import type { Box } from './l7b-plan-map.ts';
import { roverBody, roverMotors } from './l7b-plan-rover.ts';
import { Base, limit, serveMap, wrap } from './l7b-follow-base.ts';
import { Line, servePlan, SPACING } from './l7b-follow-path.ts';

declare module '../../ros/messages.ts' {
  interface Messages {
    'geometry_msgs/msg/PointStamped': { header: { stamp: { sec: number; nanosec: number }; frame_id: string }; point: { x: number; y: number; z: number } };
  }
}
defineMessage('geometry_msgs/msg/PointStamped', () => ({ header: { stamp: { sec: 0, nanosec: 0 }, frame_id: '' }, point: { x: 0, y: 0, z: 0 } }));

const HALF = { x: 1.15, y: 0.6 }; // half the size of the hall
const SHELVES: Box[] = [-0.17, 0.17].map((y) => ({ x: 0, y, hx: 0.68, hy: 0.035 }));
const WIDE = 0.085, NARROW = 0.044; // metres that the middle of the rover may be off the line: along the shelves, and around their ends
/** Half a circle around the end of a shelf, from one aisle to the next. */
const around = (x: number, y: number, side: number) => Array.from({ length: 7 }, (_, i) => { const a = (i / 6 - 0.5) * Math.PI; return { x: x + side * 0.17 * Math.cos(a), y: y + 0.17 * Math.sin(a) }; });
const SPOTS = [{ x: -1.03, y: -0.34 }, { x: -0.2, y: -0.34 }, ...around(0.73, -0.17, 1), { x: 0.2, y: 0 }, { x: -0.2, y: 0 }, ...around(-0.73, 0.17, -1), { x: 0.2, y: 0.34 }, { x: 1.03, y: 0.34 }];
/** Two legs of one line, in metres along it: where the lane is narrow, and the green gate at the end. The rover may drive through a gate at full speed. */
const LEGS = [{ from: 0, bend: [1.76, 2.44], gate: 3.02, time: 8.9 }, { from: 3.02, bend: [3.75, 4.43], gate: 5.72, time: 8.7 }];
const HANDY = 0.3; // metres: after a miss the rover waits until the dot is this close
const UPRIGHT = v(0, 0, 1);
const PACE = 1.5, FAST = 0.8, CLOSE = 0.06; // speed per metre to the dot, top speed (m/s), and where it waits (m)

export default defineChallenge({
  hook: 'You are the dot. The rover always steers an arc right through you.',
  goal: 'Lead the rover through three aisles in time. In the bends the lane is narrow.',
  why: 'Pure pursuit is one of the controllers in Nav2. It slides this dot along the plan, further ahead when it drives fast.',
  hints: [
    'Drag the yellow dot along the line. The rover starts when the dot is ahead of it.',
    'Dot far away: fast, but the arc cuts the corner. Dot very near: exact, but slow.',
    'Four squares ahead along a shelf. Wait at its end, then lead it round two squares ahead.',
  ],
  simplified: 'You move the dot that a real controller moves by itself. The ROS 2 graph is a small copy that runs in your browser.',
  camera: { from: [0, -1.1, 2], look: [0, 0.02, 0] },
  mat: { size: [2.4, 1.4] },
  controls: { dot: { type: 'handle', label: 'Dot to chase', at: [-0.96, -0.34, 0.03], x: [-1.1, 1.1], y: [-0.5, 0.5] } },
  mjcf: bench(`<worldbody><body name="shelves">${boxGeoms(SHELVES, 0.09)}</body>${roverBody(SPOTS[0], 0)}</worldbody>
  <actuator>${roverMotors}</actuator>`),

  start({ sim, controls: { dot }, viz, hud, ros, tell, sfx }) {
    const base = new Base({ sim, ros }), { rover } = base, shelves = sim.body('shelves'), line = new Line(SPOTS);
    serveMap(ros, SHELVES, HALF);
    const sendPlan = servePlan(ros);
    const face = viz.face(sim.body('rover_head'), v(0, -0.012, 0.004), 0.027);
    const clock = hud.gauge({ label: 'Time left', unit: 's', min: 0, max: LEGS[0].time, color: 'signal', digits: 1 });
    const spare = hud.gauge({ label: 'Room left in the lane', unit: 'cm', min: 0, max: 100 * WIDE, color: 'signal', digits: 0 });
    const middle = viz.add(new Bars(330, 'signal', 0.006, 0.004)), edges = [viz.add(new Bars(330, 'signal', 0.002, 0.003)), viz.add(new Bars(330, 'signal', 0.002, 0.003))];
    const arc = viz.add(new Bars(16, 'player', 0.007, 0.014)), rod = viz.line('player', { width: 0.004 });
    const zone = goalMark(viz.zone('disc', v(0.085, 0.085, 0.03), v(0, 0, 0.03)), 0.085), low = v(0, 0, 0);
    let trip = 0, time: number = LEGS[0].time, waits = false, back = 0, going = false, ended = false, won = false, curve = 0, far = 0;
    let aside = 0, worst = 0, kept = 0, driven = 0, sum = 0, slow = 0, near = 0; // for the lesson: angle to the dot, most off the line now and up to the last gate, seconds and sum of `far` along the shelves, and in the bends
    /** Half the width of the lane here. */
    const lane = (along: number) => {
      const [from, to] = LEGS[along < LEGS[0].gate ? 0 : 1].bend;
      return NARROW + (WIDE - NARROW) * Math.min(1, Math.max(0, (from - along) / 0.15, (along - to) / 0.15));
    };
    middle.path(line.points);
    const left = line.beside(1);
    [1, -1].forEach((side, k) => edges[k].path(line.points.map(({ x, y }, i) => ({ x: x + side * lane(i * SPACING) * (left[i].x - x), y: y + side * lane(i * SPACING) * (left[i].y - y) }))));
    sendPlan(line);
    const at = (along: number) => line.points[Math.round(along / SPACING)];
    const show = () => {
      const { gate } = LEGS[trip];
      zone.pos.set(at(gate).x, at(gate).y, 0.03);
      time = LEGS[trip].time;
    };
    show();

    // --- /controller_server: the circle through the rover, along its nose, and through the dot ---
    const node = ros.node('/controller_server'), command = node.publisher('/cmd_vel', 'geometry_msgs/msg/Twist');
    node.subscribe('/plan', 'nav_msgs/msg/Path', null, QOS.latched);
    const seen = node.publisher('/lookahead_point', 'geometry_msgs/msg/PointStamped');
    seen.msg.header.frame_id = 'map';
    node.subscribe('/odom', 'nav_msgs/msg/Odometry', ({ pose: { pose: { position: p } } }) => {
      const dx = dot.value.x - p.x, dy = dot.value.y - p.y, off = wrap(Math.atan2(dy, dx) - base.heading);
      far = Math.hypot(dx, dy);
      aside = Math.abs(off);
      curve = far > 0.02 ? (2 * Math.sin(off)) / far : 0;
      const { linear, angular } = command.msg, go = !ended && back <= 0 && !waits && far > CLOSE;
      linear.x = go && Math.abs(off) < 1.4 ? Math.min(FAST, PACE * far) : 0;
      // The dot is beside or behind: turn on the spot first, as Nav2 does.
      angular.z = !go ? 0 : linear.x > 0 ? limit(linear.x * curve, 6) : 3 * Math.sign(off);
      command.publish();
      Object.assign(seen.msg.point, { x: dot.value.x, y: dot.value.y });
      seen.publish();
    });

    /** Stands still for a moment, then starts again at the last gate. */
    const lose = (reason: string) => {
      back = 1.4;
      face.mood = 'dizzy';
      sfx('fail');
      tell(reason);
    };
    const spot = { x: 0, y: 0 }, tip = { x: 0, y: 0 };
    return {
      trip: () => trip,
      ready: () => !going,
      along: () => line.along,
      off: () => Math.abs(line.off),
      /** The point of the line this many metres ahead of the rover. */
      ahead: (metres: number) => line.points[Math.min(line.end, line.near + Math.round(metres / SPACING))],
      step(dt) {
        base.step(dt);
        if (ended) return;
        if (back > 0) {
          back -= dt;
          if (back > 0) return;
          const { from } = LEGS[trip], here = at(from), next = at(from + SPACING);
          rover.place(low.set(here.x, here.y, 0.028), rover.quat.setFromAxisAngle(UPRIGHT, Math.atan2(next.y - here.y, next.x - here.x)));
          base.speed = base.spin = 0;
          line.near = Math.round(from / SPACING);
          time = LEGS[trip].time;
          worst = kept;
          going = false;
          waits = true;
          face.mood = 'calm';
        }
        const { x, y } = rover.pos;
        if (waits && Math.hypot(dot.value.x - x, dot.value.y - y) < HANDY) waits = false;
        line.track(x, y);
        if (!going && far > CLOSE && base.speed > 0.02) {
          going = true;
          sfx('whoosh', 0.4);
        }
        if (!going) return;
        time = Math.max(0, time - dt);
        if (lane(line.along) > 0.6 * WIDE) {
          driven += dt;
          sum += far * dt;
        } else {
          slow += dt;
          near += far * dt;
        }
        worst = Math.max(worst, Math.abs(line.off));
        if (sim.touching(rover, shelves)) return lose('It hit the shelf: the dot was too far ahead, so the arc cut the corner.');
        if (Math.abs(line.off) > lane(line.along)) return lose(far > 0.2 ? 'Off the lane: with a dot far ahead, the arc cuts the corner.' : 'Off the lane: keep the dot on the line.');
        if (time === 0) return lose('Too late. Along the shelves the dot can run far ahead.');
        if (line.along < LEGS[trip].gate) return;
        sfx('ding');
        viz.pop('Delivered!', zone.pos, 'goal');
        kept = worst;
        if (++trip < LEGS.length) return show();
        ended = won = true;
        face.mood = 'happy';
      },
      progress: () => (won ? 1 : Math.min(0.99, line.along / LEGS[1].gate)),
      live(n) {
        n.L = far;
        n.a = Math.max(aside, 0.002); // straight ahead the circle would be endless
        n.R = far / (2 * Math.sin(n.a));
        n.speed = base.speed;
        n.straight = driven > 0 ? sum / driven : 0;
        n.bend = slow > 0 ? near / slow : 0;
        n.worst = worst;
        if (aside > 1.4) return { unknown: ['R'] }; // it turns on the spot
      },
      frame() {
        clock.set(time);
        const room = lane(line.along);
        spare.set(Math.max(0, 100 * (room - Math.abs(line.off))));
        rod.set(low.copy(rover.pos).setZ(0.07), dot.value);
        if (!ended && back <= 0) face.mood = Math.abs(line.off) > 0.6 * room ? 'worried' : 'calm';
        // The arc that the wheels follow now.
        const half = Math.max(-1, Math.min(1, (curve * far) / 2)), length = curve ? (2 * Math.asin(half)) / curve : far;
        let yaw = base.heading;
        spot.x = rover.pos.x;
        spot.y = rover.pos.y;
        for (let i = 0; i < arc.count; i++) {
          const piece = length / arc.count;
          yaw += (curve * piece) / 2;
          tip.x = spot.x + Math.cos(yaw) * piece;
          tip.y = spot.y + Math.sin(yaw) * piece;
          yaw += (curve * piece) / 2;
          arc.set(i, spot, tip);
          Object.assign(spot, tip);
        }
      },
    };
  },

  *solution(s) {
    const { run } = s;
    s.say('Along the shelf the dot runs far ahead: the rover is quick.');
    let bends = 0;
    for (const [i, { bend: [from, to] }] of LEGS.entries()) {
      while (run.trip() === i) {
        const at = run.along(), close = at > from - 0.3 && at < to - 0.2;
        if (close && bends === i) s.say(bends++ ? 'Near again for the second bend, then off it goes.' : 'At its end the dot waits, then leads the way round close by.');
        // Up to the bend, but no further before the rover is there.
        const { x, y } = run.ahead(at < from ? Math.max(0.18, Math.min(0.45, from + 0.06 - at)) : close ? 0.18 : 0.45);
        yield s.set('dot', [x, y, 0.03], 0.1);
      }
    }
  },
});
