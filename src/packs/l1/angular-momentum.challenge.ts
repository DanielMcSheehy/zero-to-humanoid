import { bench, defineChallenge, v } from '@kit';

/** Jumps in the order they come: the turn that the springboard gives (rad/s) and the flips asked for. */
const JUMPS = [
  { spin: 0.9, flips: 1 },
  { spin: 1.25, flips: 1 },
  { spin: 1.5, flips: 2 },
] as const;
const G = 1.62; // the Moon
const PAD = 0.72, TOP = 0.1; // x of the pads, and their height
const AIR = 2.04; // seconds in the air
const KICK = 0.1; // seconds that the springboard pushes
const REACH = 0.2; // m that each arm and leg pulls in
const FOOT = 0.03, STAND = 0.36; // from the middle of the robot down to its soles
const STRETCHED = 0.29; // kg·m²: moment of inertia with arms and legs out
const DEG = 180 / Math.PI;

/** A telescopic arm or leg along (x, z). */
const limb = (name: string, x: number, z: number, long: number, end: string) => {
  const n = Math.hypot(x, z), ux = x / n, uz = z / n;
  return `
    <geom type="capsule" size=".02" fromto="${ux * 0.06} 0 ${uz * 0.06} ${ux * (long - REACH)} 0 ${uz * (long - REACH)}" mass=".02" material="steel"/>
    <body name="${name}" pos="${ux * long} 0 ${uz * long}">
      <joint name="${name}" type="slide" axis="${-ux} 0 ${-uz}" range="0 ${REACH}" armature=".05"/>
      <geom type="capsule" size=".013" fromto="0 0 0 ${-ux * REACH} 0 ${-uz * REACH}" mass=".02" material="graphite"/>
      ${end}
    </body>`;
};
const LIMBS = ['hand_l', 'hand_r', 'foot_l', 'foot_r'] as const;
const hand = '<geom type="sphere" size=".042" mass=".5" material="sky"/>';
const foot = `<geom type="box" size=".07 .07 ${FOOT}" mass=".5" material="graphite"/>`;

export default defineChallenge({
  hook: 'Mid-jump on the Moon: nothing to push against. Can you turn faster?',
  goal: 'Land on your feet three times. The last jump needs two flips.',
  why: 'With nothing to push on, a robot steers its flip by changing shape, just like a falling cat.',
  hints: ['Tuck in to spin fast, stretch out to spin slowly.', 'Too far round? Tuck for a shorter time. Upside down? Tuck longer.', 'Stretch out at about 260°, then 200°, then 640°. Too quick? Use slow motion.'],
  simplified: 'The springboard is one short scripted push, and the magnetic soles are a plain pull near a pad.',
  camera: { from: [0, -3.3, 1.15], look: [0, 0, 0.72] },
  mat: { size: [2.3, 1.1] },
  controls: {
    tuck: { type: 'hold', label: 'Tuck in', key: 'Space' },
    jump: { type: 'tap', label: 'Jump', key: 'Enter' },
  },
  mjcf: bench(`
    <default><default class="robot"><geom contype="2" conaffinity="1"/></default></default>
    <worldbody>
      ${[-1, 1].map((side) => `
        <geom type="cylinder" size=".3 .035" pos="${side * PAD} 0 ${TOP - 0.035}" material="iron"/>
        <geom type="cylinder" size=".24 .034" pos="${side * PAD} 0 .03" material="stone"/>`).join('')}
      <body name="robot" pos="0 0 ${TOP + STAND}" childclass="robot">
        <joint name="x" type="slide" axis="1 0 0"/>
        <joint name="z" type="slide" axis="0 0 1"/>
        <joint name="turn" axis="0 1 0"/>
        <geom type="box" size=".075 .06 .08" mass="1.2" material="shell"/>
        <geom type="cylinder" size=".025 .015" pos="0 0 .09" mass=".02" material="graphite"/>
        <geom type="box" size=".085 .065 .055" pos="0 0 .15" mass=".3" material="shell"/>
        <geom type="sphere" size=".014" pos="0 0 .225" mass=".005" material="rose"/>
        ${limb('hand_l', -0.3, 0.13, 0.38, hand)}${limb('hand_r', 0.3, 0.13, 0.38, hand)}
        ${limb('foot_l', -0.13, -(STAND - FOOT), 0.355, foot)}${limb('foot_r', 0.13, -(STAND - FOOT), 0.355, foot)}
      </body>
    </worldbody>
    <actuator>${LIMBS.map((name) => `<position name="${name}" joint="${name}" kp="4000" dampratio="1" forcerange="-200 200"/>`).join('')}</actuator>
    <sensor><subtreeangmom name="L" body="robot"/></sensor>`, { gravity: `0 0 -${G}` }),
  start({ sim, controls, viz, hud, tell, sfx, hold }) {
    const robot = sim.body('robot'), x = sim.joint('x'), z = sim.joint('z'), turn = sim.joint('turn'), momentum = sim.sensor('L');
    const joints = LIMBS.map((name) => sim.joint(name)), servos = LIMBS.map((name) => sim.actuator(name));
    const feet = [sim.body('foot_l'), sim.body('foot_r')], floor = sim.geom('floor');
    const face = viz.face(robot, v(0, -0.068, 0.15), 0.066);
    const spin = viz.twist('velocity', { full: 6, radius: 0.27 });
    const pad = viz.zone('disc', v(0.3, 0, 0.012), v(PAD, 0, TOP + 0.014));
    const trail = viz.trail('velocity', { every: 0.08, beads: 20 });
    const tag = viz.label('');
    const plot = hud.plot({ label: 'Spin', unit: '°/s', min: 0, max: 600, seconds: 5, lines: [{ label: 'Spin', color: 'velocity' }] });
    const L = hud.gauge({ label: 'Angular momentum', unit: 'kg·m²/s', min: 0, max: 1, digits: 2, color: 'signal' });
    const spinNow = v(0, 0, 0), magnet = v(0, 0, -100), at = v(0, -0.08, 0);
    const steady = hold(0.4);
    let shown = -1, jump = 0, side = -1, t = 0, start = 0, contact = 0;
    let phase: 'ready' | 'air' | 'landed' = 'ready';
    let inertia = STRETCHED, slowest = 0, fastest = 0; // of this jump, for the lesson

    /** Back to the pad of this jump, standing. */
    const ready = () => {
      phase = 'ready';
      shown = -1;
      x.pos = side * PAD;
      z.pos = turn.pos = 0;
      x.vel = z.vel = turn.vel = 0;
      for (const j of joints) j.pos = j.vel = 0;
      pad.pos.x = -side * PAD;
      trail.clear();
      face.mood = 'calm';
    };
    ready();

    return {
      jump: () => jump,
      ready: () => phase === 'ready' && jump < JUMPS.length,
      /** Radians turned since the jump, forwards. */
      turned: () => Math.abs(turn.pos - start),
      step(dt) {
        const inAir = phase === 'air', tucked = inAir && controls.tuck.value;
        for (let i = 0; i < servos.length; i++) {
          const want = tucked ? REACH : 0;
          servos[i].ctrl += Math.max(-2 * dt, Math.min(2 * dt, want - servos[i].ctrl)); // 2 m/s at most
        }
        plot.push(Math.abs(turn.vel) * DEG);
        const down = sim.touching(feet[0]) && sim.touching(feet[1]);
        if (phase !== 'air') for (let i = 0; i < 2; i++) if (feet[i].pos.z < TOP + FOOT + 0.14) feet[i].push(magnet); // magnetic soles
        if (jump === JUMPS.length) return;
        controls.jump.enabled = phase === 'ready';
        const { spin: kick, flips } = JUMPS[jump];
        if (phase === 'ready') {
          if (!controls.jump.value) return;
          phase = 'air';
          t = 0;
          start = turn.pos;
          inertia = STRETCHED;
          slowest = fastest = 0;
          sfx('whoosh');
          viz.puff(robot.pos, undefined, { count: 8, spread: 0.6 });
          return;
        }
        t += dt;
        if (phase === 'air') {
          trail.add(robot.pos, dt);
          if (t <= KICK) {
            // The springboard: one push up and across, and one twist. After this only gravity acts.
            const m = robot.mass;
            x.push((-side * 2 * PAD / AIR / KICK) * m);
            z.push(((G * AIR) / 2 / KICK + G) * m);
            turn.push(-side * (kick / KICK) * 0.36);
            return;
          }
          if (t < 0.4 || (!sim.touching(robot) && !sim.touching(feet[0]) && !sim.touching(feet[1]))) {
            const now = Math.abs(turn.vel);
            slowest = slowest > 0 ? Math.min(slowest, now) : now;
            fastest = Math.max(fastest, now);
            if (now > 0.1) inertia = Math.abs(momentum.at(1)) / now;
            return;
          }
          phase = 'landed';
          contact = Math.abs(turn.pos - start) * DEG;
          t = 0;
          sfx('thud', 0.7);
          return;
        }
        const upright = Math.cos(turn.pos) > 0.95;
        if (steady(upright && down && Math.abs(turn.vel) < 0.3 && !sim.touching(feet[0], floor)) === 1 && Math.round(contact / 360) === flips) {
          viz.pop(flips > 1 ? 'Double flip!' : 'Landed!', robot.pos, 'goal');
          sfx('ding');
          face.mood = 'happy';
          side = -side;
          if (++jump < JUMPS.length) ready();
          return;
        }
        if (!upright) face.mood = 'dizzy';
        if (t < 1.6) return;
        const goal = flips * 360, off = Math.round(contact - goal);
        tell(off < 0 ? `Only ${Math.round(contact)}° of ${goal}°. Tuck longer.` : `${Math.round(contact)}° is past ${goal}°. Tuck for a shorter time.`);
        ready();
      },
      progress: () => jump / JUMPS.length,
      live(n) {
        n.I = inertia;
        n.w = Math.abs(turn.vel);
        n.L = n.I * n.w;
        n.slowest = slowest;
        n.fastest = fastest;
      },
      frame() {
        spinNow.y = turn.vel;
        at.x = robot.pos.x;
        at.z = robot.pos.z;
        spin.set(at, spinNow);
        L.set(Math.abs(momentum.at(1)));
        const turned = phase === 'ready' ? 0 : Math.abs(turn.pos - start) * DEG;
        tag.visible = jump < JUMPS.length;
        const tens = Math.round(turned / 10) * 10;
        if (tag.visible && tens !== shown) tag.text = `${(shown = tens)}° of ${JUMPS[jump].flips * 360}°`;
        at.z += 0.42;
        tag.at(at);
        pad.visible = jump < JUMPS.length;
      },
    };
  },
  *solution(s) {
    const deg = (d: number) => () => s.run.turned() * DEG > d;
    s.say('Stretched out all the way: the turn is too slow.');
    yield s.wait(0.6);
    yield s.tap('jump');
    yield s.wait(1.5);
    yield s.until(() => s.run.ready());
    for (const [open, text] of [
      [260, 'Tuck in: same angular momentum, much more spin. Then stretch out.'],
      [200, 'A stronger kick: stretch out sooner.'],
      [637, 'Two flips: stay tucked for longer.'],
    ] as const) {
      const before = s.run.jump();
      s.say(text);
      yield s.wait(0.8);
      yield s.tap('jump');
      yield s.wait(0.15);
      yield s.hold('tuck', deg(open));
      yield s.until(() => s.run.jump() > before);
    }
  },
});
