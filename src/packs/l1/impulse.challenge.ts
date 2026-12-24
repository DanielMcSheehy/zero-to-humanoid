import { bench, defineChallenge, v } from '@kit';

/** Eggs in the order they come: the lowest height (m) of the tube that drops them, and how much `rng` may add. */
const EGGS = [1.08, 1.165, 1.25] as const, MORE = 0.02;
const KG = 0.3, LIMIT = 9; // mass of an egg, and the force (N) that breaks it
const LOW = 0.2, HIGH = 0.8; // reach of the tray
const TRAY_SPEED = 2.2; // m/s
const FOLLOW = 0.08; // seconds that the tray lags behind the hand
const DELAY = 1.2; // seconds from the tap to the drop
const G = 1.62; // the Moon
const R = 0.045;

export default defineChallenge({
  hook: 'Hold the tray still and the egg breaks. Can you catch it softly?',
  goal: 'Catch three eggs, each from higher up. Never press harder than 9 N.',
  why: 'A robot bends its knees when it lands: the same stop, spread over more time, needs less force.',
  hints: ['Start high. Move the tray down together with the egg.', 'Slow down bit by bit. A sudden stop is a big force.', 'Start down just before the egg arrives, nearly as fast as the egg. Slow motion helps.'],
  simplified: 'The egg does not really shatter: it counts as broken as soon as the force passes 9 N.',
  camera: { from: [0, -2.1, 0.9], look: [0, 0, 0.62] },
  mat: { size: [1.6, 1] },
  controls: {
    tray: { type: 'handle', label: 'Tray', at: [0.2, -0.1, 0.4], z: [LOW, HIGH], geoms: ['tray', 'rim_l', 'rim_r'] },
    drop: { type: 'tap', label: 'Drop the egg', key: 'Space' },
  },
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <geom class="ghost" type="box" size=".012 .012 .66" pos="-.3 .12 .66" material="steel"/>
      <geom class="ghost" type="box" size=".07 .07 .012" pos="-.3 .12 .012" material="graphite"/>
      <body name="tube" mocap="true" pos="0 0 ${EGGS[0]}">
        <geom class="ghost" type="box" size=".15 .012 .012" pos="-.15 .12 .06" material="steel"/>
        <geom class="ghost" type="box" size=".012 .06 .012" pos="0 .08 .06" material="steel"/>
        <geom class="ghost" type="cylinder" size=".062 .05" pos="0 0 .07" material="glass"/>
        <geom class="ghost" type="cylinder" size=".066 .008" pos="0 0 .12" material="graphite"/>
      </body>
      <body name="robot" pos="0 .05 0">
        <geom class="ghost" type="box" size=".13 .09 .02" pos="0 0 .02" material="graphite"/>
        <geom class="ghost" type="box" size=".08 .055 .04" pos="0 0 .08" material="sky"/>
        <geom class="ghost" type="cylinder" size=".02 .02" pos="0 0 .12" material="graphite"/>
      </body>
      <body name="lift" pos="0 0 0" gravcomp="1">
        <joint name="tray" type="slide" axis="0 0 1" armature="4"/>
        <geom name="tray" type="box" size=".13 .1 .008" pos="0 0 -.008" mass=".5" material="player" solref=".06 1" priority="1"/>
        <geom name="rim_l" type="box" size=".006 .1 .02" pos="-.13 0 .012" mass=".02" material="player"/>
        <geom name="rim_r" type="box" size=".006 .1 .02" pos=".13 0 .012" mass=".02" material="player"/>
      </body>
      <body name="egg" pos="0 0 ${EGGS[0] + 0.07}">
        <joint name="egg" type="slide" axis="0 0 1"/>
        <geom name="egg" type="ellipsoid" size=".036 .036 ${R}" mass="${KG}" material="shell"/>
      </body>
    </worldbody>
    <actuator><position name="tray" joint="tray" kp="8000" dampratio="1"/></actuator>`, { gravity: `0 0 -${G}`, timestep: 0.001 }),
  start({ sim, controls, viz, hud, rng, tell, sfx }) {
    const egg = sim.joint('egg'), eggBody = sim.body('egg'), trayJoint = sim.joint('tray'), servo = sim.actuator('tray');
    const tray = sim.geom('tray'), shell = sim.geom('egg'), tube = sim.body('tube'), robot = sim.body('robot');
    const { tray: knob, drop } = controls;
    const face = viz.face(robot, v(0, -0.058, 0.082), 0.062);
    const push = viz.arrow('force', { scale: 0.03 }), speed = viz.arrow('velocity', { scale: 0.15 });
    const plot = hud.plot({ label: 'Force on the egg', unit: 'N', min: 0, max: 20, seconds: 3, lines: [{ label: 'Force', color: 'force' }], goal: [0, LIMIT] });
    const impulse = hud.gauge({ label: 'Impulse', unit: 'N·s', min: 0, max: 1.5, digits: 2, color: 'signal' });
    const count = viz.label('');
    const arms = [-1, 1].map((side) => ({ side, upper: viz.line('signal', { width: 0.012 }), fore: viz.line('signal', { width: 0.012 }) }));
    const a = v(0, 0, 0), b = v(0, 0, 0), c = v(0, 0, 0), up = v(0, 0, 0), at = v(0, 0, 0), tubeAt = v(0, 0, EGGS[0]);
    const eggs = EGGS.map((low) => low + rng.range(0, MORE)); // each lands faster than the last one
    const zero = EGGS[0] + 0.07; // height of the egg when its joint reads 0
    let turn = 0, t = 0, force = 0, calm = 0, caught = false, peak = 0, landed = 0, from = 0;
    let stopping = 0, took = 0, stopped = false; // seconds and N·s until the egg stood still, broken or not
    let phase: 'ready' | 'count' | 'fall' | 'broken' | 'saved' = 'ready';

    servo.ctrl = trayJoint.pos = knob.value.z;

    return {
      turn: () => turn,
      ready: () => phase === 'ready' && tubeAt.z === eggs[turn],
      falling: () => phase === 'fall',
      step(dt) {
        // The arms smooth the hand's motion, so that a slow screen does not make the tray jerk.
        servo.ctrl += Math.max(-TRAY_SPEED, Math.min(TRAY_SPEED, (knob.value.z - servo.ctrl) / FOLLOW)) * dt;
        force = sim.contactForce(tray, shell);
        plot.push(force);
        if (turn === EGGS.length) return;
        const top = eggs[turn];
        tubeAt.z += Math.max(-0.5 * dt, Math.min(0.5 * dt, top - tubeAt.z));
        tube.place(tubeAt);
        drop.enabled = phase === 'ready' && tubeAt.z === top;
        t += dt;
        if (caught) peak = Math.max(peak, force);
        if (caught && !stopped) {
          stopping += dt;
          took += force * dt;
          stopped = force > 0 && Math.abs(egg.vel) < 0.04;
        }
        if (phase === 'ready' || phase === 'count') {
          egg.pos = tubeAt.z + 0.07 - zero;
          egg.vel = 0;
          if (phase === 'ready') {
            if (!drop.value) return;
            phase = 'count';
            face.mood = 'worried';
            t = 0;
            calm = peak = stopping = took = 0;
            caught = stopped = false;
          } else if (t > DELAY) {
            phase = 'fall';
            from = trayJoint.pos;
            sfx('pop', 0.5);
          }
          return;
        }
        if (phase === 'fall') {
          if (force > 0 && !caught) {
            caught = true;
            landed = t;
            peak = force; // it may break at once
            sfx('tap');
          }
          if (force > LIMIT || eggBody.pos.z < 0.07) {
            phase = 'broken';
            t = 0;
            plot.mark('danger');
            sfx('thud');
            viz.pop('Crack!', eggBody.pos, 'danger');
            viz.puff(eggBody.pos, undefined, { count: 16, size: 0.03, spread: 1 });
            viz.tint('egg', 0xd8a13a);
            face.mood = 'dizzy';
            tell(trayJoint.pos < LOW + 0.04 ? 'The tray was already down: nowhere left to give way. Start later.'
              : Math.abs(trayJoint.vel) < 0.15 ? 'The tray stood still: all the stopping happened in one moment.'
                : t - landed >= 0.1 ? 'Stopped too suddenly. Give way for longer.'
                  : from - trayJoint.pos < 0.15 ? 'The tray had hardly started when the egg landed. Start a bit earlier.' : 'The egg was much faster than the tray. Move down faster.');
            return;
          }
          calm = caught && force > 0 && Math.abs(egg.vel) < 0.04 ? calm + dt : 0;
          if (calm < 0.4) return;
          phase = 'saved';
          t = 0;
          viz.pop(`Soft: ${peak.toFixed(1)} N`, eggBody.pos, 'goal');
          sfx('ding');
          face.mood = 'happy';
          if (turn === EGGS.length - 1) turn++;
          return;
        }
        if (t < 1.1) return;
        if (phase === 'saved') turn++;
        phase = 'ready';
        viz.tint('egg', 0xf5f6fa);
        face.mood = 'calm';
      },
      progress: () => turn / EGGS.length,
      live(n) {
        n.t = stopping;
        n.J = took;
        n.F = stopping > 0 ? took / stopping : 0;
        n.peak = peak;
        return stopping > 0 ? undefined : { unknown: ['F', 't', 'J'] }; // nothing has been caught yet
      },
      frame() {
        const { pos, vel } = eggBody;
        at.x = 0.02;
        at.y = -0.05;
        at.z = pos.z;
        speed.set(at, vel);
        if (phase === 'ready' || phase === 'count') speed.hide();
        up.z = force;
        at.x = -0.06;
        push.set(at, up);
        impulse.set(took);
        count.visible = phase === 'count';
        if (count.visible) count.number(Math.max(0, DELAY - t), 's', 1).at(pos, 0.13);
        // Two arms from the shoulders to the tray, with elbows that go outwards.
        const z = trayJoint.pos - 0.02, half = (z - 0.09) / 2, out = Math.sqrt(Math.max(0, 0.42 ** 2 - half ** 2)) * 0.6;
        for (const { side, upper, fore } of arms) {
          a.x = side * 0.09;
          a.y = b.y = c.y = 0.05;
          a.z = 0.09;
          b.x = side * (0.1 + out);
          b.z = 0.09 + half;
          c.x = side * 0.1;
          c.z = z;
          upper.set(a, b);
          fore.set(b, c);
        }
      },
    };
  },
  *solution(s) {
    const tray = s.sim.joint('tray'), egg = s.sim.body('egg');
    s.say('A tray that stands still: a short stop, a big force.');
    yield s.wait(0.5);
    yield s.tap('drop');
    yield s.wait(DELAY + 1);
    yield s.until(() => s.run.ready());
    for (const [gap, seconds, text] of [
      [0.12, 0.9, 'Start high, and give way as the egg lands.'],
      [0.23, 0.9, 'Higher, so faster: give way earlier.'],
      [0.3, 0.85, 'The same stop, spread over more time, needs less force.'],
    ] as const) {
      const before = s.run.turn();
      s.say(text);
      yield s.set('tray', [0, 0, HIGH], 0.8);
      yield s.until(() => s.run.ready());
      yield s.tap('drop');
      yield s.until(() => s.run.falling() && egg.pos.z - R - tray.pos < gap);
      yield s.set('tray', [0, 0, LOW], seconds);
      yield s.until(() => s.run.turn() > before);
    }
  },
});
