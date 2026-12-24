import { bench, defineChallenge, v } from '@kit';

const RAIL = 1.12; // height of the crane rail
const FROM = -0.28, WAY = 0.56; // the trip; each step is half of it
const STEP = 0.45; // seconds for one step
const ROPES = [0.45, 0.95, 0.35]; // metres from the trolley to the middle of the load
const LATE = 2.6; // the second step must come within this time
const CALM = 9; // degrees of swing that count as still
const DEG = 180 / Math.PI, G = 9.81;

/** Share of one step done after `t` seconds, its speed and its acceleration. */
const share = (t: number) => { const k = Math.min(1, Math.max(0, t / STEP)); return k * k * (3 - 2 * k); };
const kick = (t: number) => (t <= 0 || t >= STEP ? 0 : ((6 - (12 * t) / STEP) / STEP ** 2) * (WAY / 2));

export default defineChallenge({
  hook: 'Move a crane fast, and its load swings for ages.',
  goal: 'Two steps per trip. Time the second so the load arrives still, on three ropes.',
  why: 'Cranes and long robot arms split their moves like this: no swing, and no extra sensor needed.',
  hints: ['One step starts a swing. A second step starts another. Let them cancel.', 'Step again just after the load swings forward past the crane: half a swing.', 'Wait 0.7 s on the first rope, 1 s on the long one, 0.62 s on the short one.'],
  camera: { from: [0, -2.4, 0.95], look: [0, 0, 0.62] },
  mat: { size: [1.5, 0.9] },
  controls: { step: { type: 'tap', label: 'Step', key: 'Space' } },
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <geom class="ghost" type="box" size=".55 .02 .02" pos="0 0 ${RAIL + 0.03}" material="steel"/>
      ${[-0.53, 0.53].map((x) => [-0.3, 0.3].map((y) => `<geom class="ghost" type="capsule" size=".016" fromto="${x} 0 ${RAIL + 0.03} ${x} ${y} .01" material="graphite"/>`).join('')).join('')}
      <body name="trolley" pos="${FROM} 0 ${RAIL}">
        <joint name="trolley" type="slide" axis="1 0 0"/>
        <geom class="ghost" type="box" size=".085 .055 .038" pos="0 0 .03" mass="10" material="shell"/>
        <geom class="ghost" type="cylinder" size=".02 .06" pos="-.05 0 .065" euler="90 0 0" mass=".2" material="rubber"/>
        <geom class="ghost" type="cylinder" size=".02 .06" pos=".05 0 .065" euler="90 0 0" mass=".2" material="rubber"/>
        <site name="hook" pos="0 0 -.01"/>
        <body name="line" pos="0 0 0">
          <joint name="swing" axis="0 -1 0" damping=".0015"/>
          <geom class="ghost" type="sphere" size=".014" mass=".02" material="graphite"/>
          <body name="load" pos="0 0 ${-ROPES[0]}">
            <joint name="winch" type="slide" axis="0 0 -1"/>
            <geom class="ghost" type="box" size=".07 .07 .055" pos="0 0 0" mass="1" material="wood"/>
            <geom class="ghost" type="box" size=".072 .072 .01" pos="0 0 .025" mass=".02" material="mint"/>
            <geom class="ghost" type="box" size=".072 .072 .01" pos="0 0 -.025" mass=".02" material="mint"/>
            <site name="lug" pos="0 0 .055"/>
          </body>
        </body>
      </body>
    </worldbody>
    <tendon><spatial width=".004" material="graphite"><site site="hook"/><site site="lug"/></spatial></tendon>
    <actuator>
      <position name="trolley" joint="trolley" kp="60000" dampratio="1"/>
      <position name="winch" joint="winch" kp="20000" dampratio="1"/>
    </actuator>`),

  start({ sim, controls, viz, hud, tell, sfx }) {
    const swing = sim.joint('swing'), trolley = sim.body('trolley'), load = sim.body('load');
    const drive = sim.actuator('trolley'), winch = sim.actuator('winch');
    const face = viz.face(trolley, v(0, -0.058, 0.03), 0.05);
    const bay = viz.zone('box', v(0.085, 0.085, 0.07), v(FROM + WAY, 0, RAIL - ROPES[0]));
    const speed = viz.arrow('velocity', { scale: 0.25 });
    const trail = viz.trail('signal', { beads: 40, every: 0.04, size: 0.007 });
    const plot = hud.plot({
      label: 'Swing', unit: '°', min: -30, max: 30, seconds: 5, goal: [-CALM, CALM],
      lines: [{ label: 'Both', color: 'signal' }, { label: 'Step 1 alone', color: 'velocity' }, { label: 'Step 2 alone', color: 'energy' }],
    });
    const gap = hud.gauge({ label: 'Since step 1', unit: 's', min: 0, max: LATE, digits: 2, color: 'signal' });
    const at = v(0, 0, 0);
    let turn = 0, t = 0, second = 0, height = 0, from = 0;
    // The two swings on their own, as small pendulums: angle and angular speed.
    let a1 = 0, w1 = 0, a2 = 0, w2 = 0;
    let phase: 'ready' | 'first' | 'second' | 'back' = 'ready';
    const waits = [0, 0, 0]; // seconds between the steps of each good trip
    const rope = () => ROPES[Math.min(turn, ROPES.length - 1)];

    return {
      turn: () => turn,
      ready: () => phase === 'ready',
      since: () => (phase === 'first' ? t : 0),
      step(dt) {
        const over = turn === ROPES.length, tap = controls.step.value;
        controls.step.enabled = !over && (phase === 'ready' || phase === 'first');
        // The same equation for both: gravity pulls back, the trolley's push starts it.
        if (phase === 'back' || phase === 'ready') a1 = w1 = a2 = w2 = 0;
        const l = rope(), one = phase === 'back' || phase === 'ready' ? 0 : kick(t), two = phase === 'second' ? kick(t - second) : 0;
        a1 += (w1 += ((-G * a1 - one) / l) * dt) * dt;
        a2 += (w2 += ((-G * a2 - two) / l) * dt) * dt;
        plot.push(swing.pos * DEG, a1 * DEG, a2 * DEG);
        trail.add(load.pos, dt);
        if (over) return;
        t += dt;
        if (phase === 'ready') {
          if (!tap) return;
          phase = 'first';
          t = 0;
          height = 0;
          plot.mark();
          sfx('whoosh', 0.5);
        } else if (phase === 'first') {
          if (tap) {
            phase = 'second';
            second = t;
            plot.mark();
            sfx('whoosh', 0.5);
          } else if (t > LATE) {
            tell('Too slow. Step again while the first swing is on its way.');
            phase = 'back';
            t = 0;
            from = WAY / 2;
          }
        } else if (phase === 'second') {
          const since = t - second - STEP - 0.05;
          if (since > 0) height = Math.max(height, Math.abs(swing.pos) * DEG);
          // Half a swing at least, so that the highest point is in it.
          if (since > 0.55 * 2 * Math.PI * Math.sqrt(l / G)) {
            if (height < CALM) {
              viz.pop('Still!', at.copy(load.pos).setZ(load.pos.z + 0.15), 'goal');
              sfx('ding');
              waits[turn] = second;
              turn++;
              if (turn < ROPES.length) tell(turn === 1 ? 'Longer rope: a slower swing. Find its half.' : 'Short rope: a quick swing.');
            } else {
              sfx('thud', 0.5);
              const half = Math.PI * Math.sqrt(l / G);
              tell(`Still swinging ${height.toFixed(0)}°. Step 2 came too ${second < half ? 'early' : 'late'}.`);
            }
            phase = 'back';
            t = 0;
            from = WAY;
          }
        }
        if (phase === 'first') drive.ctrl = (WAY / 2) * share(t);
        else if (phase === 'second') drive.ctrl = (WAY / 2) * (share(t) + share(t - second));
        else if (phase === 'back' && turn < ROPES.length) {
          // The way back: slow, with a hand on the rope, and the winch sets the new length.
          swing.push(-2 * rope() * swing.vel);
          const k = Math.min(1, t / 1.3);
          drive.ctrl = from * (1 - k * k * (3 - 2 * k));
          const goal = rope() - ROPES[0];
          winch.ctrl += Math.max(-0.5 * dt, Math.min(0.5 * dt, goal - winch.ctrl));
          if (t > 1.5 && Math.abs(swing.pos) < 0.012 && Math.abs(swing.vel) < 0.03 && Math.abs(goal - winch.ctrl) < 1e-6) {
            phase = 'ready';
            sfx('pop', 0.5);
          }
        }
      },
      progress: () => turn / ROPES.length,
      live(n) {
        n.s_1 = a1;
        n.s_2 = a2;
        n.s = a1 + a2;
        n.waiting = phase === 'first' ? 1 : 0;
        [n.first, n.second, n.third] = waits;
      },
      frame() {
        gap.set(phase === 'first' ? t : phase === 'second' ? second : 0);
        bay.pos.z = RAIL - rope();
        bay.visible = turn < ROPES.length;
        speed.set(at.copy(load.pos).setY(-0.09), load.vel);
        face.mood = phase === 'second' && Math.abs(swing.pos) * DEG > CALM + 3 ? 'dizzy' : turn > 0 && phase === 'back' ? 'happy' : 'calm';
      },
    };
  },

  *solution(s) {
    s.say('Two steps in a hurry: one big move, one big swing.');
    yield s.wait(0.5);
    yield s.tap('step');
    yield s.wait(0.25);
    yield s.tap('step');
    yield s.wait(0.5);
    yield s.until(() => s.run.ready());
    for (let i = 0; i < ROPES.length; i++) {
      const half = Math.PI * Math.sqrt(ROPES[i] / G);
      s.say(['Wait half a swing: the second swing cancels the first.', 'Longer rope, slower swing: wait longer.', 'Short rope: be quick.'][i]);
      yield s.wait(0.7);
      yield s.tap('step');
      yield s.until(() => s.run.since() >= half + 0.015);
      yield s.tap('step');
      yield s.wait(0.5);
      yield s.until(() => s.run.ready() || s.run.turn() === ROPES.length);
    }
  },
});
