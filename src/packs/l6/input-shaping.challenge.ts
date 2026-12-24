import { BoxGeometry, Mesh, MeshStandardMaterial } from 'three';
import { bench, defineChallenge, v } from '@kit';

const RAIL = 1.7; // height of the crane rail
const FROM = -0.28, WAY = 0.56; // the trip; each step is half of it
const STEP = 0.45; // seconds for one step
const ROPES = [0.65, 1, 1.5]; // metres from the trolley to the middle of the load
const NEED = 4; // crates on the pile; a load that arrives swinging knocks one off
const LATE = 9; // seconds to look at the first swing before the second step
const CALM = 0.13; // metres of swing that count as still: half the green box, less half the load
const G = 9.81;

/** Share of one step done after `t` seconds, its speed and its acceleration. */
const share = (t: number) => { const k = Math.min(1, Math.max(0, t / STEP)); return k * k * (3 - 2 * k); };
const kick = (t: number) => (t <= 0 || t >= STEP ? 0 : ((6 - (12 * t) / STEP) / STEP ** 2) * (WAY / 2));

export default defineChallenge({
  hook: 'Move a crane fast, and its load swings for ages.',
  goal: 'Two steps per trip. Time the second, so that the load arrives still. Pile up 4.',
  why: 'Cranes and long robot arms split their moves like this: no swing, and no extra sensor needed.',
  hints: ['One step starts a swing. A second step starts another. Let them cancel.', 'No hurry: let it swing to and fro a few times, until you feel the beat.', 'Step again as the load swings forwards, just after it has passed under the crane.'],
  camera: { from: [0, -3.3, 1.25], look: [0, 0, 0.92] },
  mat: { size: [1.8, 0.9] },
  controls: { step: { type: 'tap', label: 'Step', key: 'Space' } },
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <geom class="ghost" type="box" size=".55 .02 .02" pos="0 0 ${RAIL + 0.03}" material="steel"/>
      ${[-0.53, 0.53].map((x) => [-0.36, 0.36].map((y) => `<geom class="ghost" type="capsule" size=".016" fromto="${x} 0 ${RAIL + 0.03} ${x} ${y} .01" material="graphite"/>`).join('')).join('')}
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

  start({ sim, controls, viz, hud, rng, tell, sfx }) {
    const swing = sim.joint('swing'), trolley = sim.body('trolley'), load = sim.body('load');
    const drive = sim.actuator('trolley'), winch = sim.actuator('winch');
    const face = viz.face(trolley, v(0, -0.058, 0.03), 0.05);
    const bay = viz.zone('box', v(CALM + 0.07, 0.085, 0.075), v(FROM + WAY, 0, RAIL - ROPES[0]));
    const speed = viz.arrow('velocity', { scale: 0.25 });
    const trail = viz.trail('signal', { beads: 40, every: 0.04, size: 0.007 });
    const plot = hud.plot({
      label: 'Swing', unit: 'cm', min: -60, max: 60, seconds: 6, goal: [-100 * CALM, 100 * CALM],
      lines: [{ label: 'Both', color: 'signal' }, { label: 'Step 1 alone', color: 'velocity' }, { label: 'Step 2 alone', color: 'energy' }],
    });
    // The delivered crates, next to the crane.
    const box = new BoxGeometry(0.17, 0.17, 0.13), wood = new MeshStandardMaterial({ color: 0xdcb98a, roughness: 0.7 });
    const pile = Array.from({ length: NEED }, (_, i) => {
      const crate = viz.add(new Mesh(box, wood));
      crate.position.set(0.76, 0, 0.07 + 0.134 * i);
      crate.castShadow = crate.receiveShadow = true;
      return crate;
    });
    const at = v(0, 0, 0), ropes = rng.pick([ROPES, [ROPES[0], ROPES[2], ROPES[1]]]);
    let piled = 0, rope = ropes[0], t = 0, second = 0, sway = 0, from = 0, forwards = false, last = 0;
    // The two swings on their own, as small pendulums: angle and angular speed.
    let a1 = 0, w1 = 0, a2 = 0, w2 = 0;
    let phase: 'ready' | 'first' | 'second' | 'back' = 'ready';
    /** Seconds for half a swing. */
    const half = () => Math.PI * Math.sqrt(rope / G);

    return {
      piled: () => piled,
      ready: () => phase === 'ready',
      half,
      waited: () => (phase === 'first' ? t : 0),
      step(dt) {
        const over = piled === NEED, tap = controls.step.value;
        controls.step.enabled = !over && (phase === 'ready' || phase === 'first');
        // The same equation for both: gravity pulls back, the trolley's push starts it.
        if (phase === 'back' || phase === 'ready') a1 = w1 = a2 = w2 = 0;
        const l = rope, one = phase === 'back' || phase === 'ready' ? 0 : kick(t), two = phase === 'second' ? kick(t - second) : 0;
        a1 += (w1 += ((-G * a1 - one) / l) * dt) * dt;
        a2 += (w2 += ((-G * a2 - two) / l) * dt) * dt;
        plot.push(100 * l * swing.pos, 100 * l * a1, 100 * l * a2);
        trail.add(load.pos, dt);
        if (over) return;
        t += dt;
        if (phase === 'ready') {
          if (!tap) return;
          phase = 'first';
          t = sway = 0;
          plot.mark();
          sfx('whoosh', 0.5);
        } else if (phase === 'first') {
          if (tap) {
            phase = 'second';
            second = t;
            forwards = w1 > 0;
            plot.mark();
            sfx('whoosh', 0.5);
          } else if (t > LATE) {
            tell('The crane still waits for its second step.');
            phase = 'back';
            t = 0;
            from = WAY / 2;
          }
        } else if (phase === 'second') {
          const since = t - second - STEP - 0.05;
          if (since > 0) sway = Math.max(sway, Math.abs(rope * Math.sin(swing.pos)));
          // Half a swing at least, so that the highest point is in it.
          if (since > 1.1 * half()) {
            phase = 'back';
            t = 0;
            from = WAY;
            if (sway < CALM) {
              viz.pop('Still!', at.copy(load.pos).setZ(load.pos.z + 0.15), 'goal');
              sfx('ding');
              piled++;
              last = sway;
              const next = ropes[piled % ROPES.length]; // all three must come before the first one is back
              if (piled < NEED) tell(next > rope ? 'A longer rope now: it swings more slowly.' : 'A shorter rope now: it swings faster.');
              rope = next;
            } else {
              sfx('thud', 0.7);
              if (piled > 0) viz.puff(pile[--piled].position, undefined, { count: 10, size: 0.03, spread: 0.3 });
              // How far the first swing was when step 2 came: 1 is half a swing, 2 a whole one, 3 one and a half.
              tell(!forwards ? 'Step 2 came while the load swung backwards, and made it worse.' : (second / half()) % 2 < 1 ? 'Nearly! Step 2 came a little too early.' : 'Nearly! Step 2 came a little too late.');
            }
          }
        }
        if (phase === 'first') drive.ctrl = (WAY / 2) * share(t);
        else if (phase === 'second') drive.ctrl = (WAY / 2) * (share(t) + share(t - second));
        else if (phase === 'back' && !over) {
          // The way back: slow, with a hand on the rope, and the winch sets the new length.
          swing.push(-2 * rope * swing.vel);
          const k = Math.min(1, t / 1.3);
          drive.ctrl = from * (1 - k * k * (3 - 2 * k));
          const goal = rope - ROPES[0];
          winch.ctrl += Math.max(-0.6 * dt, Math.min(0.6 * dt, goal - winch.ctrl));
          if (t > 1.5 && Math.abs(swing.pos) < 0.012 && Math.abs(swing.vel) < 0.03 && Math.abs(goal - winch.ctrl) < 1e-6) {
            phase = 'ready';
            sfx('pop', 0.5);
          }
        }
      },
      progress: () => piled / NEED,
      live(n) {
        n.s_1 = rope * a1;
        n.s_2 = rope * a2;
        n.s = n.s_1 + n.s_2;
        n.waiting = phase === 'first' ? 1 : 0;
        n.last = last;
      },
      frame() {
        for (let i = 0; i < NEED; i++) pile[i].visible = i < piled;
        bay.pos.z = RAIL - rope;
        bay.visible = piled < NEED;
        speed.set(at.copy(load.pos).setY(-0.09), load.vel);
        face.mood = phase === 'second' && Math.abs(rope * swing.pos) > CALM + 0.04 ? 'dizzy' : sway < CALM && phase === 'back' ? 'happy' : 'calm';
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
    for (let i = 0; i < NEED; i++) {
      s.say(['Wait half a swing: the second swing cancels the first.', 'Another rope, another beat: look at the load.', 'Step 2 comes when the load swings forwards.', 'One and a half swings are just as good.'][i]);
      yield s.wait(0.7);
      yield s.tap('step');
      const wait = s.run.half() * (i === NEED - 1 ? 3 : 1);
      yield s.until(() => s.run.waited() >= wait);
      yield s.tap('step');
      yield s.wait(0.5);
      yield s.until(() => s.run.ready() || s.run.piled() === NEED);
    }
  },
});
