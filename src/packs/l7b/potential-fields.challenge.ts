import { bench, defineChallenge, QOS, QUANTITY, v } from '@kit';
import { goalMark } from './l7b-plan-draw.ts';
import { boxGeoms, distance, inside } from './l7b-plan-map.ts';
import type { Box } from './l7b-plan-map.ts';
import { roverBody, roverMotors } from './l7b-plan-rover.ts';
import { Base, limit, serveMap, wrap } from './l7b-follow-base.ts';
import { Darts } from './l7b-follow-draw.ts';

const HALF = { x: 1.1, y: 0.6 }; // half the size of the room
const WALLS: Box[] = [
  { x: -0.4, y: 0.35, hx: 0.08, hy: 0.25 }, { x: -0.4, y: -0.35, hx: 0.08, hy: 0.25 }, // a gate
  { x: 0.5, y: 0, hx: 0.04, hy: 0.2 }, // a shelf in front of the second goal
];
const RIM: Box[] = [
  { x: 0, y: HALF.y + 0.015, hx: HALF.x + 0.03, hy: 0.015 }, { x: 0, y: -HALF.y - 0.015, hx: HALF.x + 0.03, hy: 0.015 },
  { x: HALF.x + 0.015, y: 0, hx: 0.015, hy: HALF.y }, { x: -HALF.x - 0.015, y: 0, hx: 0.015, hy: HALF.y },
];
const START = { x: -0.95, y: 0.4 };
// The first goal is near the shelf: a post set there beforehand, for the second one, pushes the rover away from it.
const GOALS = [{ x: 0.15, y: 0 }, { x: 0.92, y: 0 }];
const BODY = 0.05, FEEL = 0.25; // metres: half the rover's width, and how far from it a wall is felt
const EXTRA = 1.8, WIDE = 0.4; // push of the yellow post, and how far (m) it is felt
const COLS = 22, ROWS = 12, GAP = 0.1; // the drawn field
const FAST = 0.35; // m/s

export default defineChallenge({
  hook: 'The goal pulls, walls push. Where they cancel, the rover is stuck.',
  goal: 'Free the rover twice, and get it to both green goals without a bump.',
  why: 'Potential fields are quick and smooth, but robots do get trapped. A global planner gets them out.',
  hints: [
    'Two pushes can close an open gate. Make the walls push less, but not so little it bumps.',
    'In front of the shelf the push comes straight back. Something must push from the side.',
    'Walls at 0.3 for the gate. Later put the yellow post beside the rover, near the shelf.',
  ],
  simplified: 'The pull and pushes exist only in software: they set the wheel speeds. The ROS 2 graph is a small copy in your browser.',
  camera: { from: [0, -1.1, 2], look: [0, 0.02, 0] },
  mat: { size: [2.4, 1.4] },
  controls: {
    walls: { type: 'slider', label: 'Push of the walls', min: 0, max: 1, step: 0.01, value: 0.8, keys: ['KeyA', 'KeyD'] },
    post: { type: 'handle', label: 'Extra push', at: [-0.95, -0.4, 0.03], x: [-1, 1], y: [-0.5, 0.5] },
  },
  mjcf: bench(`<worldbody><body name="walls">${boxGeoms(WALLS, 0.09)}${boxGeoms(RIM, 0.05, 'wood')}</body>${roverBody(START, -20)}</worldbody>
  <actuator>${roverMotors}</actuator>`),

  start({ sim, controls, viz, hud, ros, tell, fail, sfx }) {
    const base = new Base({ sim, ros }), { rover } = base, { post } = controls, walls = sim.body('walls'), felt = [...WALLS, ...RIM];
    serveMap(ros, WALLS, HALF);
    const face = viz.face(sim.body('rover_head'), v(0, -0.012, 0.004), 0.027);
    const zone = goalMark(viz.zone('disc', v(0.085, 0.085, 0.03), v(GOALS[0].x, GOALS[0].y, 0.03)), 0.085);
    const field = viz.add(new Darts(COLS * ROWS, 0.75));
    const pullArrow = viz.arrow('goal', { scale: 0.16, width: 0.009 }), pushArrow = viz.arrow('force', { scale: 0.16, width: 0.009 });
    const pullName = viz.label('pull', 'goal'), pushName = viz.label('push', 'force');
    const net = hud.plot({ label: 'Pull and push together', min: 0, max: 1.5, seconds: 8, lines: [{ label: 'Left over', color: 'force' }] });
    const pull = v(0, 0, 0), push = v(0, 0, 0), tail = v(0, 0, 0);
    let turn = 0, still = 0, ended = false, share = 0;
    let nearest = FEEL, stuckAt = 0; // for the lesson: room to the nearest wall, and where the rover got stuck last

    /** Fills `pull` and `push` for a rover standing at this spot. */
    const feel = (x: number, y: number) => {
      const goal = GOALS[turn], dx = goal.x - x, dy = goal.y - y, far = Math.hypot(dx, dy), near = Math.min(1, far / 0.08);
      pull.set(far ? (dx / far) * near : 0, far ? (dy / far) * near : 0, 0);
      push.set(0, 0, 0);
      nearest = FEEL;
      for (const { x: bx, y: by, hx, hy } of felt) {
        const ox = x - bx - limit(x - bx, hx), oy = y - by - limit(y - by, hy), d = Math.hypot(ox, oy);
        const room = Math.max(0.012, d - BODY);
        nearest = Math.min(nearest, room);
        if (d === 0 || room > FEEL) continue;
        const force = controls.walls.value * 0.16 * (1 / room - 1 / FEEL); // Khatib's push, which grows fast close to the wall
        push.x += (ox / d) * force;
        push.y += (oy / d) * force;
      }
      const ox = x - post.value.x, oy = y - post.value.y, d = Math.hypot(ox, oy);
      if (d > WIDE || d < 1e-6) return;
      push.x += (ox / d) * EXTRA * (1 - d / WIDE);
      push.y += (oy / d) * EXTRA * (1 - d / WIDE);
    };
    let drawn = -1;
    const drawField = () => {
      const key = controls.walls.value + 10 * post.value.x + 1000 * post.value.y + 1e5 * turn;
      if (key === drawn) return;
      drawn = key;
      for (let i = 0; i < COLS * ROWS; i++) {
        const x = ((i % COLS) - (COLS - 1) / 2) * GAP, y = (Math.floor(i / COLS) - (ROWS - 1) / 2) * GAP;
        feel(x, y);
        const fx = pull.x + push.x, fy = pull.y + push.y, size = Math.min(1, Math.hypot(fx, fy));
        const hidden = felt.some((b) => inside(b, x, y, 0.02));
        field.set(i, x, y, Math.atan2(fy, fx), hidden ? 0 : 0.035 + 0.055 * size, QUANTITY.force);
      }
    };

    // --- /potential_field: adds up the forces where the rover is, and drives that way ---
    const node = ros.node('/potential_field'), command = node.publisher('/cmd_vel', 'geometry_msgs/msg/Twist');
    const goalPose = ros.node('/player').publisher('/goal_pose', 'geometry_msgs/msg/PoseStamped', QOS.latched);
    node.subscribe('/goal_pose', 'geometry_msgs/msg/PoseStamped', null, QOS.latched);
    node.subscribe('/map', 'nav_msgs/msg/OccupancyGrid', null, QOS.latched);
    const sendGoal = () => {
      goalPose.msg.header.frame_id = 'map';
      Object.assign(goalPose.msg.pose.position, GOALS[turn]);
      goalPose.publish();
      zone.pos.set(GOALS[turn].x, GOALS[turn].y, 0.03);
    };
    sendGoal();
    node.subscribe('/odom', 'nav_msgs/msg/Odometry', ({ pose: { pose: { position: p } } }) => {
      feel(p.x, p.y);
      const fx = pull.x + push.x, fy = pull.y + push.y, off = wrap(Math.atan2(fy, fx) - base.heading);
      share = Math.hypot(fx, fy);
      const { linear, angular } = command.msg, go = !ended && share > 0.06;
      linear.x = go ? FAST * Math.min(1, share) * Math.max(0, Math.cos(off)) ** 3 : 0;
      angular.z = go ? limit(7 * off, 5) * Math.min(1, share * 3) : 0;
      command.publish();
    });

    return {
      turn: () => turn,
      stuck: () => still > 0.8,
      step(dt) {
        base.step(dt);
        net.push(Math.min(1.5, share));
        if (ended) return;
        const { x, y } = rover.pos, goal = GOALS[turn];
        if (sim.touching(rover, walls)) {
          ended = true;
          face.mood = 'dizzy';
          sfx('thud');
          return fail(distance(rover.pos, post.value) < WIDE ? 'Bump! The extra push drove it into the wall. Push from the side, not from behind.'
            : 'Bump! Here the pull was stronger than the push of the wall.');
        }
        const before = still;
        still = Math.hypot(rover.vel.x, rover.vel.y) < 0.025 ? still + dt : 0;
        if (before <= 0.8 && still > 0.8) {
          face.mood = 'worried';
          feel(x, y);
          stuckAt = nearest;
          sfx('fail', 0.5);
          tell('Stuck: pull and push cancel here. This is a local minimum.');
        } else if (still === 0) face.mood = 'calm';
        if (Math.hypot(x - goal.x, y - goal.y) > 0.05) return;
        sfx('ding');
        viz.pop('There!', zone.pos, 'goal');
        if (turn + 1 < GOALS.length) {
          turn++;
          still = 0;
          sendGoal();
        } else {
          ended = true;
          face.mood = 'happy';
        }
      },
      progress: () => (ended && face.mood === 'happy' ? 1 : turn / GOALS.length),
      live(n) {
        feel(rover.pos.x, rover.pos.y);
        n.k = controls.walls.value * 0.16;
        n.r = FEEL;
        n.d = nearest;
        n.P = n.k * (1 / nearest - 1 / FEEL);
        n.still = +(still > 0.8);
        n.stuck = stuckAt;
      },
      frame() {
        drawField();
        feel(rover.pos.x, rover.pos.y);
        tail.copy(rover.pos).setZ(0.075);
        pullArrow.set(tail, pull);
        pushArrow.set(tail, push.clampLength(0, 1.6));
        pullName.visible = pullArrow.visible;
        pushName.visible = pushArrow.visible && push.length() > 0.25;
        pullName.at(pull.multiplyScalar(0.22).add(tail));
        pushName.at(push.multiplyScalar(0.22).add(tail));
      },
    };
  },

  *solution(s) {
    const { run } = s;
    s.say('Strong walls: their pushes meet in the gate and close it.');
    yield s.until(run.stuck);
    yield s.wait(0.8);
    s.say('Weaker walls: the pull wins in the middle of the gate.');
    yield s.set('walls', 0.3, 1);
    yield s.until(() => run.turn() === 1);
    s.say('Now a shelf is in the way: straight pull, straight push back.');
    yield s.until(run.stuck);
    yield s.wait(0.6);
    s.say('A push from the side breaks the balance.');
    yield s.set('post', [0.4, -0.08, 0.03], 1.2);
    yield s.wait(8);
  },
});
