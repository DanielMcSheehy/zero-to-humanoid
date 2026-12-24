import { BufferGeometry, Float32BufferAttribute, Mesh, MeshBasicMaterial, RingGeometry } from 'three';
import { bench, defineChallenge, QOS, QUANTITY, v } from '@kit';
import { Bars, goalMark } from './l7b-plan-draw.ts';
import { boxGeoms } from './l7b-plan-map.ts';
import type { Box, Spot } from './l7b-plan-map.ts';
import { roverBody, roverMotors } from './l7b-plan-rover.ts';
import { Base, serveMap, wrap } from './l7b-follow-base.ts';

const HALL = { left: -1.1, right: 1.1, near: -0.2, far: 0.64 }; // metres
const RIM: Box[] = [
  { x: 0, y: HALL.far + 0.015, hx: 1.13, hy: 0.015 }, { x: 0, y: HALL.near - 0.015, hx: 1.13, hy: 0.015 },
  { x: HALL.right + 0.015, y: 0.22, hx: 0.015, hy: 0.42 }, { x: HALL.left - 0.015, y: 0.22, hx: 0.015, hy: 0.42 },
];
const PILLARS: Box[] = [{ x: -0.55, y: 0.3, hx: 0.05, hy: 0.05 }, { x: 0, y: 0.14, hx: 0.05, hy: 0.05 }, { x: -0.1, y: 0.44, hx: 0.05, hy: 0.05 }, { x: 0.52, y: 0.3, hx: 0.05, hy: 0.05 }];
/** Two people. They wait at the walls first. On the second trip the shortest way brushes past one of them. */
const PEOPLE = [{ x: 0.07, wait: 0.57, stand: 0.41 }, { x: 0.13, wait: -0.13, stand: 0.19 }];
const REACH = 0.5; // metres of each curve that are checked for room
const NEAR = 0.12; // metres: this close is there
const WIDE = 0.045, POLITE = 0.078; // metres: half a person, and how much room they want
const START = { x: -0.95, y: 0.22 };
const TRIPS = [{ to: { x: 0.95, y: 0.22 }, time: 4.5 }, { to: { x: -0.95, y: 0.22 }, time: 10 }];

// The corners of the mixing board, for how much each wish counts.
const GOAL: Spot = { x: 0, y: -0.29 }, SPEED: Spot = { x: 0.26, y: -0.63 }, ROOM: Spot = { x: -0.26, y: -0.63 };
const BODY = 0.07, ROVER = 0.05; // metres: the rover as a circle when it plans, and its real half width
const FAST = 0.6, TURN = 3.5, GAIN = 1.2, SPIN_UP = 14; // m/s, rad/s, and how quickly they can change
const SOON = 0.12, AHEAD = 1.1; // seconds: the window of speeds, and how far each one is tried ahead
const SPEEDS = 6, TURNS = 13, TRIES = SPEEDS * TURNS, PIECES = 6, FACING = 2, AMPLE = 0.2; // tries, pieces of an arc, the piece where the heading is judged, metres that are plenty of room

/** One wish: a number for each try, compared with the best and the worst try of the same window, as in the 1997 paper. */
class Marks {
  low = 0;
  high = 0;
  private readonly values = new Float64Array(TRIES);
  private readonly least: number;
  /** Differences smaller than `least` between the best and the worst count for less. */
  constructor(least: number) { this.least = least; }
  note(i: number, value: number): void {
    this.values[i] = value;
    this.low = Math.min(this.low, value);
    this.high = Math.max(this.high, value);
  }
  /** 0 for the worst try, up to 1 for the best. */
  of(i: number): number { return (this.values[i] - this.low) / Math.max(this.least, this.high - this.low); }
}

export default defineChallenge({
  hook: 'Many times a second it tries dozens of moves, and drives the best one.',
  goal: 'Mix what "best" means: cross in time, then return without crowding people.',
  why: 'Nav2 can drive a robot like this. Finding good weights is a real part of a robot engineer\'s job.',
  hints: [
    'Red moves hit something soon, so they are out. Your mix picks one of the others.',
    'In a corner only one wish counts: fast without a goal, or careful and going nowhere.',
    'First between Goal and Speed. With people: between Speed and Room, with a little Goal.',
  ],
  simplified: 'It knows where every box is now; a real robot sees them with its lidar. The ROS 2 graph is a small copy in your browser.',
  camera: { from: [0, -1.1, 2], look: [0, 0.02, 0] },
  mat: { size: [2.4, 1.4] },
  controls: {
    mix: { type: 'handle', label: 'What counts', at: [0, -0.32, 0.02], x: [-0.26, 0.26], y: [-0.63, -0.29] },
    go: { type: 'hold', label: 'Hold to drive', key: 'Space' },
  },
  mjcf: bench(`<worldbody><body name="walls">${boxGeoms(PILLARS, 0.1)}${boxGeoms(RIM, 0.04, 'wood')}</body>${roverBody(START, 0)}
    ${PEOPLE.map(({ x }, i) => `<body name="person${i}" pos="${x} 0 0"><joint name="person${i}" type="slide" axis="0 1 0" damping="1"/>
      <geom type="cylinder" size="${WIDE} .045" pos="0 0 .05" mass="1" material="rose"/><geom type="sphere" size=".034" pos="0 0 .125" mass=".1" material="card"/>
      <body name="head${i}" pos="0 0 .125"/></body>`).join('')}
  </worldbody><actuator>${roverMotors}${PEOPLE.map((_, i) => `<position name="person${i}" joint="person${i}" kp="400" dampratio="1"/>`).join('')}</actuator>`),

  start({ sim, controls, viz, hud, ros, tell, sfx }) {
    const base = new Base({ sim, ros, gain: GAIN, spinUp: SPIN_UP }), { rover } = base, walls = sim.body('walls'), { mix, go } = controls;
    const people = PEOPLE.map((_, i) => ({ body: sim.body(`person${i}`), joint: sim.joint(`person${i}`), motor: sim.actuator(`person${i}`) }));
    PEOPLE.forEach(({ wait }, i) => { people[i].joint.pos = people[i].motor.ctrl = wait; });
    const boxes = PEOPLE.map(({ x, wait }) => ({ x, y: wait, hx: WIDE, hy: WIDE })), all: Box[] = [...PILLARS, ...RIM, ...boxes];
    serveMap(ros, PILLARS, { x: 1.1, y: 0.7 });
    const face = viz.face(sim.body('rover_head'), v(0, -0.012, 0.004), 0.027), faces = people.map((_, i) => viz.face(sim.body(`head${i}`), v(0, -0.032, 0), 0.03));
    const rings = people.map(() => viz.add(new Mesh(new RingGeometry(WIDE + POLITE - 0.004, WIDE + POLITE + 0.004, 48), new MeshBasicMaterial({ color: QUANTITY.danger }))));
    const clock = hud.gauge({ label: 'Time left', unit: 's', min: 0, max: TRIPS[1].time, color: 'signal', digits: 1 });
    const speeds = hud.gauge({ label: 'Speed', unit: 'm/s', min: 0, max: FAST, color: 'velocity', digits: 2 });
    const count = TRIES * PIECES;
    const open = viz.add(new Bars(count, 'signal', 0.0025, 0.012)), shut = viz.add(new Bars(count, 'danger', 0.0015, 0.01)), chosen = viz.add(new Bars(PIECES, 'goal', 0.01, 0.016));
    const zone = goalMark(viz.zone('disc', v(NEAR, NEAR, 0.03), v(TRIPS[0].to.x, TRIPS[0].to.y, 0.03)), NEAR);
    const board = new BufferGeometry();
    board.setAttribute('position', new Float32BufferAttribute([ROOM, SPEED, GOAL].flatMap(({ x, y }) => [x, y, 0.003]), 3));
    viz.add(new Mesh(board, new MeshBasicMaterial({ color: 0xe9edf6, transparent: true, opacity: 0.9 })));
    viz.add(new Bars(3, 'player', 0.006, 0.005)).path([ROOM, SPEED, GOAL, ROOM]);
    viz.label('Goal', 'goal').at(v(GOAL.x - 0.13, GOAL.y - 0.03, 0.01));
    viz.label('Speed', 'velocity').at(v(SPEED.x + 0.13, SPEED.y + 0.03, 0.01));
    viz.label('Room', 'signal').at(v(ROOM.x - 0.13, ROOM.y + 0.03, 0.01));

    /** How much each wish counts, 0 to 1 and 1 together: the place of the knob in the triangle. */
    const share = { goal: 0, speed: 0, room: 0 };
    const weigh = () => {
      const { x, y } = mix.value, goal = Math.max(0, Math.min(1, (y - ROOM.y) / (GOAL.y - ROOM.y)));
      const speed = Math.max(0, Math.min(1 - goal, (x - ROOM.x) / (SPEED.x - ROOM.x) - goal / 2));
      Object.assign(share, { goal, speed, room: 1 - goal - speed });
    };
    let trip = 0, going = false, armed = true, won = false, lost = 0, time: number = TRIPS[0].time;
    let startX = START.x, startY = START.y, startTurn = 0, missed = false;

    // --- /controller_server: the dynamic window approach ---
    const node = ros.node('/controller_server'), command = node.publisher('/cmd_vel', 'geometry_msgs/msg/Twist');
    const local = node.publisher('/local_plan', 'nav_msgs/msg/Path');
    local.msg.header.frame_id = 'map';
    local.msg.poses = Array.from({ length: PIECES }, () => ({
      header: { stamp: { sec: 0, nanosec: 0 }, frame_id: 'map' }, pose: { position: { x: 0, y: 0, z: 0 }, orientation: { x: 0, y: 0, z: 0, w: 1 } },
    }));
    node.subscribe('/odom', 'nav_msgs/msg/Odometry');
    node.subscribe('/map', 'nav_msgs/msg/OccupancyGrid', null, QOS.latched);
    /** Room (m) around a rover that stands here; below 0 it touches something. */
    const roomAt = (x: number, y: number) => {
      let least = Infinity;
      for (const b of all) least = Math.min(least, Math.hypot(Math.max(0, Math.abs(x - b.x) - b.hx), Math.max(0, Math.abs(y - b.y) - b.hy)));
      return least - BODY;
    };
    const from = { x: 0, y: 0 }, to = { x: 0, y: 0 }, best = { speed: 0, turn: 0, score: -Infinity };
    // For the lesson: the marks of the best try, how much each wish counted on each trip, and the least room to a person on the way back.
    const last = { goal: 0, speed: 0, room: 0 }, used = TRIPS.map(() => ({ ...share }));
    let stopped = false, nearest = Infinity;
    /** Drives one pair of speeds ahead in thought. Draws it when asked, and returns the least room on the way. */
    const tryOut = (speed: number, turn: number, bars?: Bars, first = 0) => {
      const { x, y } = rover.pos, piece = AHEAD / PIECES;
      let least = Infinity, yaw = base.heading;
      from.x = x;
      from.y = y;
      for (let i = 0; i < PIECES; i++) {
        yaw += (turn * piece) / 2;
        to.x = from.x + speed * piece * Math.cos(yaw);
        to.y = from.y + speed * piece * Math.sin(yaw);
        yaw += (turn * piece) / 2;
        least = Math.min(least, roomAt(to.x, to.y));
        bars?.set(first + i, from, to);
        Object.assign(from, to);
        if (i === FACING) Object.assign(end, { x: to.x, y: to.y, yaw });
      }
      return least;
    };
    /** Room along the first half metre of the curve that these speeds make, however slowly it is driven. */
    const roomAlong = (speed: number, turn: number) => {
      let { x, y } = rover.pos, yaw = base.heading, least = roomAt(x, y);
      if (speed < 0.01) return least;
      const piece = REACH / PIECES, bend = (turn / speed) * piece;
      for (let i = 0; i < PIECES; i++) {
        yaw += bend / 2;
        x += piece * Math.cos(yaw);
        y += piece * Math.sin(yaw);
        yaw += bend / 2;
        least = Math.min(least, roomAt(x, y));
      }
      return least;
    };
    /** Where the rover would look after a part of the move. */
    const end = { x: 0, y: 0, yaw: 0 }, marks = [new Marks(0.5), new Marks(0.15), new Marks(0.15)], safe = new Uint8Array(TRIES), speedOf = new Float64Array(TRIES), turnOf = new Float64Array(TRIES);
    node.timer(0.08, () => {
      const { linear, angular } = command.msg, goal = TRIPS[Math.min(trip, TRIPS.length - 1)].to;
      open.wipe();
      shut.wipe();
      chosen.wipe();
      best.speed = best.turn = 0;
      best.score = -Infinity;
      if (going && lost === 0 && go.value) {
        weigh();
        // The window: only the speeds that the motors can reach very soon.
        const slowest = Math.max(0, base.speed - GAIN * SOON), fastest = Math.min(FAST, base.speed + GAIN * SOON);
        const right = Math.max(-TURN, base.spin - SPIN_UP * SOON), left = Math.min(TURN, base.spin + SPIN_UP * SOON);
        for (const m of marks) [m.low, m.high] = [Infinity, -Infinity];
        for (let i = 0; i < TRIES; i++) {
          const speed = speedOf[i] = slowest + ((fastest - slowest) * (i % SPEEDS)) / (SPEEDS - 1);
          const turn = turnOf[i] = right + ((left - right) * Math.floor(i / SPEEDS)) / (TURNS - 1), room = tryOut(speed, turn);
          const off = Math.abs(wrap(Math.atan2(goal.y - end.y, goal.x - end.x) - end.yaw));
          safe[i] = room > 0 ? 1 : 0;
          if (!safe[i]) continue;
          marks[0].note(i, -off);
          marks[1].note(i, speed);
          marks[2].note(i, Math.min(AMPLE, roomAlong(speed, turn)));
        }
        for (let i = 0; i < TRIES; i++) {
          tryOut(speedOf[i], turnOf[i], safe[i] ? open : shut, i * PIECES);
          if (!safe[i]) continue;
          const score = share.goal * marks[0].of(i) + share.speed * marks[1].of(i) + share.room * marks[2].of(i);
          if (score <= best.score) continue;
          Object.assign(best, { speed: speedOf[i], turn: turnOf[i], score });
          Object.assign(last, { goal: marks[0].of(i), speed: marks[1].of(i), room: marks[2].of(i) });
        }
        Object.assign(used[Math.min(trip, TRIPS.length - 1)], share);
        stopped = best.score === -Infinity;
        if (best.score > -Infinity) tryOut(best.speed, best.turn, chosen);
      }
      linear.x = best.speed;
      angular.z = best.turn;
      command.publish();
      if (best.score === -Infinity) return;
      local.msg.poses.forEach(({ pose }, i) => {
        const t = ((i + 1) * AHEAD) / PIECES, yaw = base.heading + best.turn * t * 0.5;
        pose.position.x = rover.pos.x + best.speed * t * Math.cos(yaw);
        pose.position.y = rover.pos.y + best.speed * t * Math.sin(yaw);
      });
      local.publish();
    });

    const lose = (reason: string) => {
      lost = 1.5;
      missed = true;
      face.mood = 'dizzy';
      sfx('fail');
      tell(reason);
    };
    /** Why time ran out: the wish that counts most has pushed another one aside. */
    const late = () => (share.room >= Math.max(share.goal, share.speed) ? 'Out of time: Room counts so much that it shuns the gaps.'
      : share.goal >= share.speed ? 'Out of time: Speed counts too little, so it is in no hurry.' : 'Out of time: the goal counts too little, so it wanders.');
    const back = v(0, 0, 0), upright = v(0, 0, 1);
    return {
      trip: () => trip,
      ready: () => !going,
      lost: () => lost > 0,
      step(dt) {
        base.step(dt);
        people.forEach(({ body, motor }, i) => {
          const { wait, stand } = PEOPLE[i];
          motor.ctrl += Math.max(-0.4 * dt, Math.min(0.4 * dt, (trip === 0 ? wait : stand) - motor.ctrl));
          boxes[i].y = body.pos.y;
        });
        mix.enabled = !going && !won; // the mix is set before each drive
        go.enabled = !won && lost === 0 && (going || people.every(({ body }, i) => Math.abs(body.pos.y - (trip === 0 ? PEOPLE[i].wait : PEOPLE[i].stand)) < 0.01));
        if (won) return;
        if (!go.value) armed = true;
        if (go.value && go.enabled && armed && !going) {
          going = true;
          armed = false; // let go before the next trip
          time = TRIPS[trip].time;
          nearest = Infinity;
          face.mood = 'calm';
          sfx('whoosh', 0.5);
        }
        if (!going) return;
        if (lost > 0) {
          lost -= dt;
          if (lost > 0) return;
          lost = 0;
          going = false;
          if (missed && trip > 0) { // there and back again: one lucky mix at a time would get there as well
            trip = 0;
            [startX, startY, startTurn] = [START.x, START.y, 0];
            zone.pos.set(TRIPS[0].to.x, TRIPS[0].to.y, 0.03);
          }
          missed = false;
          for (const person of faces) person.mood = 'calm';
          time = TRIPS[trip].time;
          rover.place(back.set(startX, startY, 0.028), rover.quat.setFromAxisAngle(upright, startTurn));
          base.speed = base.spin = 0;
          return;
        }
        time = Math.max(0, time - dt);
        for (let i = 0; i < people.length; i++) {
          const { x, y } = people[i].body.pos, far = Math.hypot(rover.pos.x - x, rover.pos.y - y) - WIDE - ROVER;
          if (trip > 0) nearest = Math.min(nearest, far);
          if (far > (trip === 0 ? 0 : POLITE)) continue;
          faces[i].mood = 'worried';
          return lose('Too close! It took the short way past a person. Give Room more weight.');
        }
        if (sim.touching(rover, walls)) return lose('It touched a wall. Give Room more weight.');
        if (time === 0) return lose(late());
        const { to: goal } = TRIPS[trip];
        if (Math.hypot(rover.pos.x - goal.x, rover.pos.y - goal.y) > NEAR) return;
        if (share.goal < 0.07) return lose('It only came by here: the goal does not count, so it would never stop. Add some Goal.');
        sfx('ding');
        viz.pop('Made it!', zone.pos, 'goal');
        if (++trip === TRIPS.length) {
          won = true;
          face.mood = 'happy';
          return;
        }
        lost = 0.9; // a moment to brake, then it stands ready on the spot for the way back
        zone.pos.set(TRIPS[trip].to.x, TRIPS[trip].to.y, 0.03);
        [startX, startY, startTurn] = [goal.x, goal.y, Math.PI];
        tell('Now back, with more time. But people are in the way: stay out of their red rings.');
      },
      progress: () => trip / TRIPS.length,
      live(n) {
        if (!won) weigh();
        Object.assign(n, { a: share.goal, b: share.speed, c: share.room, G: last.goal, V: last.speed, R: last.room });
        n.S = n.a * n.G + n.b * n.V + n.c * n.R;
        n.stopped = +stopped;
        n.speedThere = used[0].speed;
        n.roomBack = used[1].room;
        n.nearest = nearest < Infinity ? nearest : 0;
        if (!going) return { note: 'Your mix', unknown: ['S', 'G', 'V', 'R'] };
      },
      frame() {
        clock.set(time);
        rings.forEach((ring, i) => {
          ring.visible = trip > 0;
          ring.position.set(people[i].body.pos.x, people[i].body.pos.y, 0.004);
        });
        speeds.set(base.speed);
      },
    };
  },

  *solution(s) {
    const { run, controls } = s;
    /** The place on the board for these shares; the rest is Room. */
    const at = (goal: number, speed: number) => [ROOM.x + (SPEED.x - ROOM.x) * (speed + goal / 2), ROOM.y + (GOAL.y - ROOM.y) * goal, 0.02] as const;
    s.say('Only the goal counts: it points there, and is in no hurry.');
    yield s.hold('go', () => run.lost());
    yield s.until(() => run.ready() && controls.mix.enabled);
    s.say('Speed counts too now. Red moves are always out.');
    yield s.set('mix', at(0.45, 0.45), 0.8);
    yield s.hold('go', () => run.trip() === 1);
    yield s.until(() => controls.go.enabled && controls.mix.enabled);
    s.say('This mix brushes past people. Keep more room from everything.');
    yield s.set('mix', at(0.14, 0.3), 0.8);
    yield s.hold('go', () => run.trip() === 2);
  },
});
