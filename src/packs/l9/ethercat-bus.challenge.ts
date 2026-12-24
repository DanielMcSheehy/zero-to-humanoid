import { Mesh, MeshBasicMaterial, MeshStandardMaterial, SphereGeometry, Vector3 } from 'three';
import { bench, defineChallenge, QUANTITY, Quaternion, v } from '@kit';
import { Humanoid, humanoid, RobotFace } from '../../kits/legged/index.ts';
import { Cheer } from './l9-body-robot.ts';

const Y = -0.2; // the cables are drawn on a pane in front of the robot
const REACH = 0.09; // how near the plug must come to a socket, metres
const ASIDE = 0.1; // the sockets are drawn this far beside the joints
const LIFT = 0.07; // how high the crane holds the robot
const HOME = [0, Y, 0.8] as const;
/** Every joint box with its two sockets, and the motors that hang on it. */
const NODES = [
  { name: 'left_shoulder', geom: 'left_shoulder_pitch', motors: ['left_shoulder_pitch', 'left_shoulder_roll', 'left_shoulder_yaw'] },
  { name: 'left_elbow', geom: 'left_elbow', motors: ['left_elbow'] },
  { name: 'left_hip', geom: 'left_hip_pitch', motors: ['left_hip_yaw', 'left_hip_roll', 'left_hip_pitch'] },
  { name: 'left_knee', geom: 'left_knee', motors: ['left_knee'] },
  { name: 'left_ankle', geom: 'left_ankle_pitch', motors: ['left_ankle_pitch', 'left_ankle_roll'] },
  { name: 'right_ankle', geom: 'right_ankle_pitch', motors: ['right_ankle_pitch', 'right_ankle_roll'] },
  { name: 'right_knee', geom: 'right_knee', motors: ['right_knee'] },
  { name: 'right_hip', geom: 'right_hip_pitch', motors: ['right_hip_yaw', 'right_hip_roll', 'right_hip_pitch'] },
  { name: 'right_elbow', geom: 'right_elbow', motors: ['right_elbow'] },
  { name: 'right_shoulder', geom: 'right_shoulder_pitch', motors: ['right_shoulder_pitch', 'right_shoulder_roll', 'right_shoulder_yaw'] },
] as const;
const N = NODES.length;
/** Other ways to wire the ten joints, by their place in NODES. Each one ends at another joint. */
const LINES = [
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0], [2, 3, 4, 5, 6, 7, 8, 9, 0, 1], [7, 6, 5, 4, 3, 2, 1, 0, 9, 8],
  [1, 0, 9, 8, 7, 6, 5, 4, 3, 2], [8, 9, 0, 1, 2, 3, 4, 5, 6, 7], [0, 1, 2, 3, 7, 8, 9, 6, 5, 4],
] as const;
const DRILLS = 2; // so often a cable breaks that the player could prepare for
const WARNING = 14; // seconds until then
const PLUGGED = 0.4, STILL = 0.03; // seconds that the plug must rest at a socket, and how far it may move meanwhile: following the cable does not count

export default defineChallenge({
  hook: 'Ten joints, one cable. Without data a joint goes limp.',
  goal: 'Wire all ten joints. Then see to it that no broken cable makes it fall.',
  why: 'One data frame runs through every joint, a thousand times a second. Closed to a ring, the network survives a broken cable.',
  hints: [
    'Drag the plug from joint to joint, always the nearest: down one side, up the other.',
    'After the break, the last joint of the line still has a free socket. Feed it from there.',
    'New line? Follow it from the computer to its very end, and plug in there before it breaks.',
  ],
  simplified: 'Cables and data are drawn, and slowed down: a real frame passes all joints in microseconds. MuJoCo moves the robot.',
  camera: { from: [0, -2.35, 0.9], look: [0, 0, 0.61] },
  mat: { size: [1.3, 0.9] },
  controls: {
    plug: { type: 'handle', label: 'Plug', at: HOME, x: [-0.45, 0.45], z: [0.04, 1.3] },
    undo: { type: 'tap', label: 'Take out last plug', key: 'Backspace' },
  },
  mjcf: bench(`${humanoid({ heading: -90 })}
    <worldbody><body name="hook" mocap="true" pos="0 0 1"><geom type="sphere" size=".01" contype="0" conaffinity="0" group="4"/></body></worldbody>
    <equality><weld name="crane" body1="hook" body2="pelvis" active="false" solref=".02 1"/></equality>`),

  start({ sim, controls, viz, hud, tell, sfx, rng }) {
    const robot = new Humanoid(sim), cheer = new Cheer(robot), face = new RobotFace(viz, robot);
    const { plug, undo } = controls;
    const hook = sim.body('hook'), crane = sim.equality('crane'), pelvis = sim.body('pelvis'), torso = sim.body('torso');
    const ball = new SphereGeometry(0.03, 20, 14);
    const nodes = NODES.map(({ name, geom, motors }) => {
      const paint = new MeshStandardMaterial({ roughness: 0.4 });
      return { name, geom: sim.geom(geom), motors: motors.map((m) => robot.motor(m)), at: v(0, Y, 0), box: viz.add(new Mesh(ball, paint)), paint, tether: viz.line('signal', { width: 0.003 }), alive: false, flash: 0 };
    });
    const wired = new Set(nodes.flatMap((n) => n.motors));
    const free = robot.motors.filter((m) => !wired.has(m)); // neck and waist sit next to the computer
    const pc = v(0, Y, 0);
    const locate = () => {
      for (let i = 0; i < N; i++) {
        const { x, z } = nodes[i].geom.pos;
        nodes[i].at.set(x + (i < N / 2 ? ASIDE : -ASIDE), Y, z);
      }
      pc.copy(torso.pos);
      pc.y = Y;
      pc.z += 0.2;
    };
    sim.forward();
    locate();
    let best = nodes[0].at.distanceTo(pc);
    for (let i = 1; i < N; i++) best += nodes[i].at.distanceTo(nodes[i - 1].at);
    const TOTAL = 1.13 * best;

    const box = viz.add(new Mesh(new SphereGeometry(0.036, 20, 14), new MeshStandardMaterial({ color: QUANTITY.signal, roughness: 0.4 })));
    const cables = Array.from({ length: N + 1 }, () => viz.line('electric', { width: 0.008 })), loose = viz.line('player', { width: 0.007 }), tight = viz.line('danger', { width: 0.007 });
    const stubs = [viz.line('danger', { width: 0.008 }), viz.line('danger', { width: 0.008 })], rope = viz.line('signal', { width: 0.006 });
    const frames = [0, 1].map(() => viz.add(new Mesh(new SphereGeometry(0.02, 16, 12), new MeshBasicMaterial({ color: QUANTITY.player }))));
    const left = hud.gauge({ label: 'Cable left', unit: 'm', min: 0, max: TOTAL, digits: 2, color: 'electric' });
    const online = hud.gauge({ label: 'Joints online', min: 0, max: N, digits: 0, color: 'goal', goal: [N - 0.5, N] });
    const says = viz.label('', 'danger');

    const start = pelvis.pos.clone(), upright = pelvis.quat.clone(), hang = start.clone(), turn = new Quaternion(), up = v(0, 0, 0), a = v(0, 0, 0), b = v(0, 0, 0), halt = v(0, 0, 0);
    /** Which nodes hang on the cable, in this order. The computer comes first. */
    const chain: number[] = [];
    let phase: 'wire' | 'lower' | 'stand' | 'fall' | 'mend' | 'ready' | 'done' = 'wire', t = 0, used = 0, cut = -1, ring = false, armed = false, complained = 0, hold = 0;
    /** The first cable is mended; breaks survived since then; the last line in LINES; the joint at which the plug rests, and for how long. It rests at `halt`. */
    let mended = false, drills = 0, line = -1, socket = -1, rest = 0;

    const go = (next: typeof phase) => { phase = next; t = 0; };
    const grabRobot = () => {
      hang.copy(pelvis.pos);
      turn.copy(pelvis.quat);
      hook.place(hang, turn);
      crane.active = true;
    };
    const wake = () => {
      for (let i = 0; i < N; i++) nodes[i].alive = false;
      for (let i = 0; i < chain.length; i++) nodes[chain[i]].alive = cut < 0 || i < cut || ring;
    };
    const complain = (text: string) => { if (complained <= 0) { tell(text); sfx('thud', 0.4); complained = 2.5; } };
    /** Somebody wires the robot anew: another line, which ends at another joint. */
    const rewire = () => {
      line = (line + 1 + Math.floor(rng.next() * (LINES.length - 1))) % LINES.length;
      chain.length = 0;
      for (let i = 0; i < N; i++) chain.push(LINES[line][i]);
      cut = socket = -1;
      ring = armed = false;
      wake();
    };
    const snap = () => {
      cut = 3 + Math.floor(rng.next() * 4);
      wake();
      a.copy(nodes[chain[cut - 1]].at).lerp(nodes[chain[cut]].at, 0.5);
      viz.pop('Snap!', a, 'danger');
      viz.puff(a, undefined, { count: 8, size: 0.02 });
      sfx('pop');
    };
    const closeRing = () => {
      ring = true;
      wake();
      viz.pop('Ring closed', nodes[chain[N - 1]].at, 'goal');
      sfx('ding');
    };
    /** Alive joints go to the standing pose, the others hang loose. */
    const drive = () => {
      for (let i = 0; i < N; i++) for (let k = 0; k < nodes[i].motors.length; k++) {
        const m = nodes[i].motors[k];
        m.enabled = true;
        m.drive(nodes[i].alive ? m.fullLimit * (0.9 * (m.target - m.pos) - 0.06 * m.vel) : 0);
      }
      for (let i = 0; i < free.length; i++) free[i].drive(free[i].fullLimit * (0.9 * (free[i].target - free[i].pos) - 0.06 * free[i].vel));
    };
    hook.place(start, upright);
    grabRobot();

    return {
      node: (name: string) => nodes.find((n) => n.name === name)!.at,
      last: () => nodes[chain[chain.length - 1]].at,
      online: () => chain.length,
      phase: () => phase,
      /** A new line waits for its second cable. */
      waiting: () => phase === 'ready' && !ring,
      step(dt) {
        t += dt;
        complained -= dt;
        locate();
        const wiring = phase === 'wire' || phase === 'mend' || phase === 'ready' && !ring && cut < 0;
        if (!wiring) plug.value.set(HOME[0], HOME[1], HOME[2]);
        plug.enabled = wiring;
        undo.enabled = phase === 'wire' && chain.length > 0;
        const p = plug.value;

        if (phase === 'wire') {
          if (undo.value && chain.length > 0) {
            const i = chain.pop()!, from = chain.length > 0 ? nodes[chain[chain.length - 1]].at : pc;
            used -= from.distanceTo(nodes[i].at);
            nodes[i].flash = -1; // the plug must leave this socket first
            wake();
            sfx('pop', 0.5);
          }
          const from = chain.length > 0 ? nodes[chain[chain.length - 1]].at : pc;
          for (let i = 0; i < N; i++) {
            const n = nodes[i], near = n.at.distanceTo(p) < REACH;
            if (n.flash < 0) { if (!near) n.flash = 0; continue; }
            if (!near || chain.includes(i)) continue;
            const more = from.distanceTo(n.at);
            if (used + more > TOTAL) { complain('Too far for what is left of the cable. Take out a plug and find a shorter way.'); continue; }
            used += more;
            chain.push(i);
            wake();
            n.flash = 1;
            sfx('tap');
            if (chain.length === N) { go('lower'); viz.pop('All online', pc, 'goal'); sfx('ding'); }
            break;
          }
        } else if (phase === 'mend') {
          armed ||= p.distanceTo(nodes[chain[N - 1]].at) > 1.5 * REACH;
          for (let i = 0; i < N; i++) {
            if (nodes[i].at.distanceTo(p) > REACH) continue;
            if (i !== chain[N - 1]) { complain('Both sockets of this joint are taken. Which joint has a free one?'); continue; }
            if (!armed) continue;
            closeRing();
            go('lower');
            tell('Now the data comes from both ends, right up to the break.');
          }
        } else if (phase === 'ready' && wiring) {
          // One cable, one try: the plug has to rest at a socket.
          let near = -1;
          for (let i = 0; i < N; i++) if (nodes[i].at.distanceTo(p) < REACH) near = i;
          if (near >= 0 && near === socket && halt.distanceTo(p) < STILL) rest += dt;
          else { rest = 0; halt.copy(p); }
          socket = near;
          if (rest > PLUGGED) {
            nodes[near].flash = 1;
            if (near === chain[N - 1]) closeRing();
            else { viz.pop('No free socket', nodes[near].at, 'danger'); sfx('thud', 0.4); snap(); }
            t = 0;
          } else if (t > WARNING) snap();
          if (cut >= 0) go('fall');
        } else if (phase === 'ready' && t > 0.8) {
          snap();
          go('stand');
        }

        if (phase === 'stand' || phase === 'done' || phase === 'fall' || phase === 'ready') {
          for (let i = 0; i < N; i++) for (let k = 0; k < nodes[i].motors.length; k++) nodes[i].motors[k].enabled = nodes[i].alive;
          if (phase === 'done') cheer.step(dt);
          robot.step();
        } else {
          // The crane carries it: up while joints are dead, down to the floor when all are awake.
          const down = phase === 'lower' && t > 0.8;
          a.copy(start);
          if (!down) a.z += LIFT;
          up.subVectors(a, hang);
          hang.addScaledVector(up, Math.min(1, (0.25 * dt) / Math.max(1e-6, up.length())));
          turn.rotateTowards(upright, 0.8 * dt);
          hook.place(hang, turn);
          drive();
          if (down && t > 2 && hang.distanceTo(start) < 1e-4 && turn.angleTo(upright) < 1e-3) {
            robot.reset();
            crane.active = false;
            go('stand');
          }
        }

        if (phase === 'stand' && t > 1.6) {
          if (mended && !ring) go('ready');
          else if (!ring) { snap(); go('fall'); }
          else if (!mended || ++drills < DRILLS) {
            viz.pop(mended ? 'It did not even notice!' : 'It stands!', robot.head.pos, 'goal');
            sfx('ding');
            tell(mended ? 'Once more: another line, and it will break too.' : 'It got a new line, and that will break too. Make it safe before that happens!');
            mended = true;
            rewire();
            go('ready');
          } else { go('done'); viz.pop('Nothing can stop it!', robot.head.pos, 'goal'); sfx('ding'); }
        } else if (phase === 'fall' && (pelvis.pos.z < start.z - 0.14 || t > 1.5)) {
          grabRobot();
          armed = false;
          if (!mended) { go('mend'); tell('The cable broke: no data after the break. Here is a second cable.'); }
          else { rewire(); go('lower'); tell('No ring, so the data ended at the break. Here is a new line: find its end in time.'); }
        }
        hold = ring && phase === 'stand' ? Math.min(1, t / 1.6) : 0;
      },
      progress: () => phase === 'done' ? 1 : mended ? 0.6 + (0.4 * drills) / DRILLS : ring ? 0.5 : cut >= 0 ? 0.45 : (0.4 * chain.length) / N,
      live(n) {
        n.a = cut < 0 ? chain.length : cut;
        n.b = ring && cut >= 0 ? N - cut : 0;
        n.n = n.a + n.b;
      },
      frame() {
        locate();
        let alive = 0;
        for (let i = 0; i < N; i++) {
          const n = nodes[i];
          n.box.position.copy(n.at);
          n.tether.set(n.at, n.geom.pos);
          n.flash = n.flash > 0 ? Math.max(0, n.flash - 0.06) : n.flash;
          n.box.scale.setScalar(1 + 0.5 * Math.max(0, n.flash));
          n.paint.color.setHex(n.alive ? QUANTITY.electric : cut >= 0 ? QUANTITY.danger : 0x8a93a6);
          n.paint.emissive.copy(n.paint.color);
          n.paint.emissiveIntensity = n.alive ? 0.4 : 0.1;
          if (n.alive) alive++;
        }
        box.position.copy(pc);
        for (let i = 0; i < N; i++) {
          cables[i].visible = i < chain.length && i !== cut;
          if (i < chain.length && i !== cut) cables[i].set(i === 0 ? pc : nodes[chain[i - 1]].at, nodes[chain[i]].at);
        }
        cables[N].visible = ring;
        if (ring) cables[N].set(pc, nodes[chain[N - 1]].at);
        for (let k = 0; k < 2; k++) {
          stubs[k].visible = cut >= 0;
          if (cut < 0) continue;
          const from = nodes[chain[cut - k]].at, to = nodes[chain[cut - 1 + k]].at;
          a.copy(from).lerp(to, 0.32);
          a.z -= 0.025;
          stubs[k].set(from, a);
        }
        const wiring = phase === 'wire' || phase === 'mend' || phase === 'ready' && !ring, spare = phase === 'mend' || phase === 'ready', tail = spare || chain.length === 0 ? pc : nodes[chain[chain.length - 1]].at;
        const reach = used + tail.distanceTo(plug.value) <= TOTAL || spare;
        loose.visible = wiring && reach;
        tight.visible = wiring && !reach;
        if (loose.visible) loose.set(tail, plug.value);
        if (tight.visible) tight.set(tail, plug.value);
        says.visible = tight.visible;
        if (tight.visible) { says.text = 'Cable too short'; says.at(plug.value, 0.08); }
        else if (phase === 'ready' && !ring) {
          says.visible = true;
          says.text = `Breaks in ${Math.max(0, Math.ceil(WARNING - t))} s`;
          says.at(robot.head.pos, 0.22);
        }
        rope.visible = crane.active;
        if (crane.active) rope.set(a.set(torso.pos.x, torso.pos.y + 0.12, torso.pos.z + 0.3), b.set(hang.x, 0.12, 2.4));
        // The data frame runs out along the line and back; after a break one runs from each end.
        const first = cut < 0 ? chain.length : cut;
        for (let f = 0; f < 2; f++) {
          const n = f === 0 ? first : ring && cut >= 0 ? N - cut : 0;
          frames[f].visible = n > 0;
          if (n === 0) continue;
          let s = (sim.time * 7) % (2 * n);
          if (s > n) s = 2 * n - s;
          const i = Math.min(n - 1, Math.floor(s));
          const from = i === 0 ? pc : nodes[chain[f === 0 ? i - 1 : N - i]].at, to = nodes[chain[f === 0 ? i : N - 1 - i]].at;
          frames[f].position.copy(from).lerp(to, s - i);
          frames[f].position.y = Y - 0.03;
        }
        left.set(cut >= 0 || mended ? 0 : TOTAL - used);
        online.set(alive);
        face.update();
        face.face.mood = phase === 'done' || hold > 0 ? 'happy' : phase === 'fall' || phase === 'mend' ? 'dizzy' : alive < N ? 'worried' : 'calm';
      },
    };
  },

  *solution(s) {
    const to = (at: Vector3, seconds: number) => s.set('plug', at, seconds);
    s.say('From joint to joint, always to the nearest one.');
    for (const [i, { name }] of NODES.entries()) {
      if (i === 5) s.say('Across the feet, and up the other side.');
      yield to(s.run.node(name), 0.7);
      yield s.wait(0.15);
      if (s.run.online() <= i) yield to(s.run.node(name), 0.2);
    }
    s.say('All joints hear the computer: the crane can let go.');
    yield s.until(() => s.run.phase() === 'mend', 20);
    yield s.wait(1.5);
    s.say('The last joint has a free socket. Feed it, and the data runs both ways.');
    yield to(s.run.last(), 1.2);
    yield s.wait(0.2);
    yield to(s.run.last(), 0.2);
    yield s.until(() => s.run.phase() === 'ready', 20);
    for (const text of ['A new line. Follow it to its end, and close the ring before it breaks.', 'Another line, another end.']) {
      yield s.until(() => s.run.waiting(), 20);
      s.say(text);
      yield s.wait(0.8);
      yield to(s.run.last(), 1);
      yield s.wait(0.6);
    }
    yield s.until(() => s.run.phase() === 'done', 20);
  },
});
