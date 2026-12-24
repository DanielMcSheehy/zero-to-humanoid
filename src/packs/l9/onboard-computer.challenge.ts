import { bench, defineChallenge, heat, v } from '@kit';
import { RobotFace, humanoid } from '../../kits/legged/index.ts';
import { clamp } from '../../kits/legged/robot.ts';
import { BodyRobot, Cheer } from './l9-body-robot.ts';

const START = -1.95, GOAL = 1.95, SPEED = 0.32; // metres, m/s
/** Share of the computer that each job takes, in percent. */
const BALANCE = 30, JOB = 50;
/** Seconds that a job needs to load its network, and between two balance results when the computer is overloaded. */
const LOAD = 0.5, LATE = 0.075;
/** What lies in the way, in turn: boxes on the floor, and lanes that a cart crosses. */
const BOXES = [-1.1, 0.75] as const, LANES = [-0.3, 1.5] as const;
const BOX = { x: 0.06, y: 0.09, z: 0.05 }, SIDE = -0.32; // half sizes, and how far the robot steps aside
const SIGHT = 0.95; // metres that the networks see
const TRAVEL = 0.62, ROLL = 0.65, NEAR = 0.5; // a cart rolls from one side to the other, m/s, when the robot is this near

export default defineChallenge({
  hook: 'One computer, too many jobs. What does the robot need right now?',
  goal: 'Switch the vision jobs so that the robot gets past every box and cart.',
  why: 'Seeing and deciding eat most of a robot computer. Vision gets a GPU of its own, so that balance never has to wait.',
  hints: [
    'Boxes need "See boxes". Rolling carts need "Track carts".',
    'Both together overload the computer. Balance comes too late, and it falls.',
    'Switch one job off, then the other on, half a step before the next thing in the way.',
  ],
  simplified: 'The computer load is a small model, and seeing is computed, not filmed. The robot knows its own state exactly.',
  camera: { from: [START + 0.5, -2.9, 1.6], look: [START + 0.5, 0, 0.62], follow: 'torso' },
  mat: { size: [4.5, 1.6], grid: 0.25 },
  controls: {
    boxes: { type: 'toggle', label: 'See boxes', key: 'Digit1' },
    carts: { type: 'toggle', label: 'Track carts', key: 'Digit2' },
  },
  mjcf: bench(`${humanoid({ x: START })}<worldbody>
    ${BOXES.map((x, i) => `<geom name="box${i}" type="box" size="${BOX.x} ${BOX.y} ${BOX.z}" pos="${x} 0 ${BOX.z}" contype="1" material="wood"/>`).join('')}
    ${LANES.map((x, i) => `
      <geom type="box" size=".13 ${TRAVEL + 0.12} .001" pos="${x} 0 .001" contype="0" conaffinity="0" material="stone"/>
      <body name="cart${i}" pos="${x} 0 .09"><joint name="cart${i}" type="slide" axis="0 1 0" damping="1"/>
        <geom name="cart${i}" type="box" size=".09 .1 .05" mass="14" contype="1" material="rose"/>
        <geom type="box" size=".05 .06 .02" pos="0 0 .07" mass=".5" contype="1" material="graphite"/>
        ${[-1, 1].map((s) => `<geom type="cylinder" size=".035 .095" pos="0 ${0.06 * s} -.05" euler="0 90 0" mass=".1" contype="0" conaffinity="0" material="rubber"/>`).join('')}
      </body>`).join('')}
  </worldbody>
  <actuator>${LANES.map((_, i) => `<position name="cart${i}" joint="cart${i}" kp="3000" dampratio="1"/>`).join('')}</actuator>`),
  start({ sim, controls, viz, hud, fail, tell, sfx, hold }) {
    const robot = new BodyRobot(sim), cheer = new Cheer(robot), face = new RobotFace(viz, robot);
    const boxes = BOXES.map((x, i) => ({ x, geom: sim.geom(`box${i}`), seen: false }));
    const carts = LANES.map((x, i) => ({ x, started: false, body: sim.body(`cart${i}`), motor: sim.actuator(`cart${i}`) }));
    const jobs = [controls.boxes, controls.carts].map((control) => ({ control, ready: 0, on: false }));
    const disc = viz.zone('disc', v(0.24, 0, 0.01), v(GOAL, 0, 0.01)), arrived = hold(0.5);
    const gauge = hud.gauge({ label: 'Computer load', unit: '%', min: 0, max: 150, digits: 0, color: 'electric', goal: [0, 100] });
    const plot = hud.plot({ label: 'Balance result is this old', unit: 'ms', min: 0, max: 100, seconds: 5, lines: [{ label: 'age', color: 'signal' }] });
    const look = viz.line('signal', { width: 0.006, shadow: false }), status = viz.label('', 'signal');
    const eye = v(0, 0, 0), spot = v(0, 0, 0);
    LANES.forEach((_, i) => { sim.joint(`cart${i}`).pos = carts[i].motor.ctrl = TRAVEL; });
    let over = false, won = false, awake = false, punctual = 9, waiting = false, age = 0, watching = -1, looking = -1, told = false;
    let running = 0, switches = 0, most = 0, overloaded = 0; // for the lesson

    return {
      robot,
      waiting: () => waiting,
      step(dt) {
        const { command, com } = robot;
        for (const cart of carts) {
          if (cart.x - com.x < NEAR) cart.started = true;
          if (cart.started) cart.motor.ctrl = Math.max(-TRAVEL, cart.motor.ctrl - ROLL * dt);
        }
        let load = BALANCE;
        running = 0;
        for (const job of jobs) {
          if (!won && job.on !== job.control.value) switches++;
          job.on = job.control.value;
          if (job.on) running++;
          load += job.control.value ? JOB : 0;
          job.ready = job.control.value ? Math.min(1, job.ready + dt / LOAD) : 0;
        }
        const late = load > 100, seesBoxes = jobs[0].ready === 1 && !late, seesCarts = jobs[1].ready === 1 && !late;
        // Boxes: the plan goes round every box that the network has found.
        let y = 0;
        looking = -1;
        for (let i = 0; i < boxes.length; i++) {
          const box = boxes[i], ahead = box.x - com.x;
          if (seesBoxes && ahead > 0 && ahead < SIGHT) { box.seen = true; looking = i; }
          if (box.seen && ahead > -0.3) y = SIDE;
        }
        // Carts: the robot waits in front of the lane as long as the network says so.
        waiting = false;
        watching = -1;
        for (let i = 0; i < carts.length; i++) {
          const { x, started, body } = carts[i], ahead = x - com.x;
          if (!seesCarts || ahead < 0.2 || ahead > SIGHT || body.pos.y < -0.4) continue;
          if (watching < 0) watching = i;
          if (started) waiting = true;
        }
        if (running > 0) awake = true; // it waits for the first job, or nobody could be quick enough for the first box
        const go = awake && !over && com.x < GOAL && sim.time > 0.4;
        command.forward = go ? (waiting ? 0 : SPEED) : 0;
        command.side = go ? clamp(2 * (y - com.y), 0.25) : 0;
        if (waiting && Math.abs(command.side) < 0.04) command.side = 0;
        command.turn = go && !waiting ? clamp(-1.5 * robot.yaw, 0.4) : 0;
        robot.late = late ? LATE : 0;
        age = late ? (age + dt) % LATE : 0;
        plot.push(1000 * age);
        if (won) cheer.step(dt);
        robot.step();
        punctual = late ? 0 : punctual + dt; // seconds since the last overload
        if (!won) most = Math.max(most, load);
        if (late && !won) overloaded += dt;
        if (late && !told) { told = true; tell('Overload! Balance results come too late.'); }
        if (over) return;
        for (const { geom, seen } of boxes) if (sim.touching(robot.trunk, geom)) {
          over = true;
          sfx('thud');
          fail(seen ? 'It saw the box too late to step around it. Look for boxes sooner.' : 'It never saw that box: no job was looking for boxes.');
        }
        for (const { body } of carts) if (!over && sim.touching(robot.trunk, body)) {
          over = true;
          sfx('thud');
          fail(controls.carts.value ? 'The cart hit it: tracking started too late.' : 'The cart hit it: no job was tracking carts.');
        }
        if (!over && robot.fallen) {
          over = true;
          fail(punctual < 3 ? 'Overload: the balance program came too late, and it fell.' : 'It fell.');
        }
      },
      progress() {
        const share = arrived(!over && robot.com.x > GOAL - 0.2);
        disc.fill = share;
        if (share > 0.99) won = true;
        return over ? 0 : 0.9 * clamp((robot.com.x - START) / (GOAL - 0.2 - START), 1) + 0.1 * share;
      },
      live(n) {
        const { x } = robot.com, box = BOXES.find((at) => at > x) ?? Infinity, lane = LANES.find((at) => at > x) ?? Infinity;
        n.B = BALANCE / 100;
        n.J = JOB / 100;
        n.n = running;
        n.L = n.B + n.n * n.J;
        n.late = n.L > 1 ? 1000 * LATE : 0;
        n.kind = box < lane ? 1 : lane < box ? 2 : 0;
        n.ahead = n.kind ? Math.min(box, lane) - x : 0;
        n.most = most / 100;
        n.over = overloaded;
        n.switches = switches;
      },
      frame() {
        const load = BALANCE + jobs.reduce((sum, job) => sum + (job.control.value ? JOB : 0), 0), late = load > 100;
        gauge.set(load);
        boxes.forEach((box, i) => viz.tint(`box${i}`, box.seen ? 0x2f9e63 : 0xc99a5e, box.seen ? 0.3 : 0));
        eye.copy(robot.head.pos).z += 0.09;
        const target = looking >= 0 ? boxes[looking].geom.pos : watching >= 0 ? carts[watching].body.pos : undefined;
        if (target) look.set(eye, spot.copy(target));
        look.visible = target !== undefined;
        status.color = late ? 'danger' : 'signal';
        const loading = jobs.some((job) => job.control.value && job.ready < 1);
        status.text = late ? 'Overload' : loading ? 'Loading...' : waiting ? 'Wait for the cart' : looking >= 0 ? 'Box!' : watching >= 0 ? 'Cart!' : load > BALANCE ? 'Looking' : awake ? 'Blind' : 'Blind: it waits for a job';
        status.at(eye, 0.3);
        for (const motor of robot.motors) if (sim.idOf('GEOM', motor.name) >= 0) viz.tint(motor.name, late ? heat(1) : 0x59626e, late ? 0.4 : 0);
        face.update();
        if (late && !robot.fallen) face.face.mood = 'dizzy';
        else if (robot.com.x > GOAL - 0.2 && !over) face.face.mood = 'happy';
      },
    };
  },
  *solution(s) {
    const { robot } = s.run, past = (x: number) => () => robot.com.x > x;
    s.say('First a box. Run only the job that looks for boxes.');
    yield s.set('boxes', true);
    yield s.until(past(-0.95));
    s.say('Now a cart. Boxes off first: both together are too much.');
    yield s.set('boxes', false);
    yield s.set('carts', true);
    yield s.until(past(-0.3), 20);
    s.say('Across the lane, and another box comes. Switch in time.');
    yield s.set('carts', false);
    yield s.set('boxes', true);
    yield s.until(past(0.8), 20);
    s.say('And the last cart.');
    yield s.set('boxes', false);
    yield s.set('carts', true);
    yield s.until(past(GOAL - 0.15));
    yield s.wait(1);
  },
});
