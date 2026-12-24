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

const HALF = { x: 1.1, y: 0.6 }; // half the size of the hall
const SHELVES: Box[] = [-0.35, 0.35].map((x) => ({ x, y: 0, hx: 0.05, hy: 0.2 }));
const LANE = 0.1; // metres that the middle of the rover may be off the line
/** Two ways around the shelves: over and under, then back the other way round. */
const TRIPS = [
  [{ x: -0.9, y: -0.35 }, { x: -0.62, y: 0.02 }, { x: -0.35, y: 0.35 }, { x: 0, y: 0 }, { x: 0.35, y: -0.35 }, { x: 0.62, y: -0.02 }, { x: 0.9, y: 0.35 }],
  [{ x: 0.9, y: 0.35 }, { x: 0.35, y: 0.38 }, { x: 0, y: 0 }, { x: -0.35, y: -0.38 }, { x: -0.66, y: 0 }, { x: -0.6, y: 0.4 }, { x: -0.95, y: 0.4 }],
];
const TIME = 17; // seconds per trip
const PACE = 1.5, FAST = 0.4, CLOSE = 0.06; // speed per metre to the dot, top speed (m/s), and where it waits (m)

export default defineChallenge({
  hook: 'You are the dot. The rover always steers an arc right through you.',
  goal: 'Lead the rover along both lines in time, without leaving the lane.',
  why: 'Pure pursuit is one of the controllers in Nav2. It slides this dot along the plan, a set distance ahead.',
  hints: [
    'Drag the yellow dot along the line. The rover starts when the dot is ahead of it.',
    'Dot far away: fast, but the arc cuts the corner. Dot very near: exact, but slow.',
    'Keep the dot on the line, about two squares ahead. Come closer in the bends.',
  ],
  simplified: 'You move the dot that a real controller moves by itself. The ROS 2 graph is a small copy that runs in your browser.',
  camera: { from: [0, -1.1, 2], look: [0, 0.02, 0] },
  mat: { size: [2.4, 1.4] },
  controls: { dot: { type: 'handle', label: 'Dot to chase', at: [-0.88, -0.32, 0.03], x: [-1.05, 1.05], y: [-0.5, 0.5] } },
  mjcf: bench(`<worldbody><body name="shelves">${boxGeoms(SHELVES, 0.09)}</body>${roverBody(TRIPS[0][0], 52)}</worldbody>
  <actuator>${roverMotors}</actuator>`),

  start({ sim, controls: { dot }, viz, hud, ros, tell, fail, sfx }) {
    const base = new Base({ sim, ros }), { rover } = base, shelves = sim.body('shelves'), lines = TRIPS.map((spots) => new Line(spots));
    serveMap(ros, SHELVES, HALF);
    const sendPlan = servePlan(ros);
    const face = viz.face(sim.body('rover_head'), v(0, -0.012, 0.004), 0.027);
    const clock = hud.gauge({ label: 'Time left', unit: 's', min: 0, max: TIME, color: 'signal', digits: 1 });
    const gap = hud.gauge({ label: 'Off the line', unit: 'cm', min: 0, max: 15, color: 'danger', digits: 0, goal: [0, 100 * LANE] });
    const middle = viz.add(new Bars(250, 'signal', 0.006, 0.004)), edges = [viz.add(new Bars(250, 'signal', 0.002, 0.003)), viz.add(new Bars(250, 'signal', 0.002, 0.003))];
    const arc = viz.add(new Bars(16, 'player', 0.007, 0.014)), rod = viz.line('player', { width: 0.004 });
    const zone = goalMark(viz.zone('disc', v(0.085, 0.085, 0.03), v(0, 0, 0.03)), 0.085), low = v(0, 0, 0);
    let trip = 0, line = lines[0], time: number = TIME, going = false, ended = false, won = false, curve = 0, far = 0;
    let aside = 0, worst = 0, driven = 0, sum = 0; // for the lesson: angle to the dot, most off the line, seconds, and the sum of `far` over them
    const show = () => {
      line = lines[trip];
      middle.path(line.points);
      edges[0].path(line.beside(LANE));
      edges[1].path(line.beside(-LANE));
      zone.pos.set(line.points[line.end].x, line.points[line.end].y, 0.03);
      sendPlan(line);
      time = TIME;
      going = false;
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
      const { linear, angular } = command.msg, go = !ended && far > CLOSE;
      linear.x = go && Math.abs(off) < 1.4 ? Math.min(FAST, PACE * far) : 0;
      // The dot is beside or behind: turn on the spot first, as Nav2 does.
      angular.z = !go ? 0 : linear.x > 0 ? limit(linear.x * curve, 6) : 3 * Math.sign(off);
      command.publish();
      Object.assign(seen.msg.point, { x: dot.value.x, y: dot.value.y });
      seen.publish();
    });

    const lose = (reason: string) => {
      ended = true;
      face.mood = 'dizzy';
      sfx('thud');
      fail(reason);
    };
    const spot = { x: 0, y: 0 }, tip = { x: 0, y: 0 };
    return {
      trip: () => trip,
      /** The point of the line this many metres ahead of the rover. */
      ahead: (metres: number) => line.points[Math.min(line.end, line.near + Math.round(metres / SPACING))],
      step(dt) {
        base.step(dt);
        if (ended) return;
        const { x, y } = rover.pos;
        line.track(x, y);
        if (!going && far > CLOSE && base.speed > 0.02) {
          going = true;
          sfx('whoosh', 0.4);
        }
        if (!going) return;
        time = Math.max(0, time - dt);
        driven += dt;
        sum += far * dt;
        worst = Math.max(worst, Math.abs(line.off));
        if (sim.touching(rover, shelves)) return lose('It hit the shelf: the dot was too far ahead, so the arc cut the corner.');
        if (Math.abs(line.off) > LANE) return lose(far > 0.25 ? 'Off the lane: with a dot far ahead, the arc cuts the corner.' : 'Off the lane: keep the dot on the line.');
        if (time === 0) return lose('Too late. A dot that is very near makes the rover creep.');
        const { x: gx, y: gy } = line.points[line.end];
        if (line.near < line.end - 4 || Math.hypot(x - gx, y - gy) > 0.075) return;
        sfx('ding');
        viz.pop('Delivered!', zone.pos, 'goal');
        if (trip + 1 < lines.length) {
          trip++;
          show();
          tell('Now back, the other way round the shelves.');
        } else {
          ended = won = true;
          face.mood = 'happy';
        }
      },
      progress: () => (won ? 1 : Math.min(0.99, (trip + line.near / line.end) / lines.length)),
      live(n) {
        n.L = far;
        n.a = Math.max(aside, 0.002); // straight ahead the circle would be endless
        n.R = far / (2 * Math.sin(n.a));
        n.speed = base.speed;
        n.mean = driven > 0 ? sum / driven : 0;
        n.worst = worst;
        if (aside > 1.4) return { unknown: ['R'] }; // it turns on the spot
      },
      frame() {
        clock.set(time);
        gap.set(100 * Math.abs(line.off));
        rod.set(low.copy(rover.pos).setZ(0.07), dot.value);
        if (!ended) face.mood = Math.abs(line.off) > 0.06 ? 'worried' : 'calm';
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
    s.say('The dot slides along the line, two squares ahead of the rover.');
    for (let trip = 0; trip < TRIPS.length; trip++) {
      if (trip) s.say('Near enough to stay in the lane, far enough to be quick.');
      while (run.trip() === trip) {
        const { x, y } = run.ahead(0.17);
        yield s.set('dot', [x, y, 0.03], 0.1);
      }
    }
  },
});
