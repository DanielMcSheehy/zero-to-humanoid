import { CylinderGeometry, Mesh, MeshStandardMaterial, TorusGeometry } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';

/** What to lift: the grip the chip aims for, and the grip that crushes it, in newtons. */
const ITEMS = [
  { name: 'cup', label: 'Paper cup', x: -0.5, kg: 0.03, want: 2.5, crush: 3.2 },
  { name: 'berry', label: 'Raspberry', x: -0.22, kg: 0.005, want: 0.3, crush: 0.39 },
  { name: 'bottle', label: 'Water bottle', x: 0.06, kg: 0.5, want: 20, crush: 26 },
] as const;
const SENSOR = 0.001; // volts for each newton
const RAIL = 3.3, HISS = 0.5; // volts: the most the amplifier can give, the noise below which the chip hears nothing
const NEAR = 0.15, STEADY = 1; // how far off a grip may be, as a share of the right one, and s to keep it there
const GRIP = 0.14, HIGH = 0.3; // height of the pads while gripping, and up
const AMP = 0.42, TUBE = 0.56, FOOT = 0.06, TALL = 0.3; // x of the amplifier and its output tube, tube bottom and height
const OPEN = 0.03; // m that each finger can open from the middle position

// Narrow at the top, so that the fingers can close around a small thing.
const stand = (x: number, top: number, neck: number) => `<geom type="cylinder" size=".055 .03" pos="${x} 0 .03" material="stone"/>
  <geom type="cylinder" size="${neck} ${top / 2}" pos="${x} 0 ${top / 2}" material="stone"/>`;

export default defineChallenge({
  hook: 'The fingertip sensor whispers: one thousandth of a volt per newton.',
  goal: 'Squeeze until the signal reaches the ring. Lift all three, crush none.',
  why: 'Strain gauges give millivolts. An amplifier must fill the range of the ADC without hitting the supply rail.',
  hints: [
    'You feel only what the tube shows. The ring is the right grip: get it inside the tube.',
    'Ring in the dark noise: more gain. Ring above the tube: less gain.',
    'A raspberry whispers far more softly than a bottle. So each one needs its own gain.',
  ],
  simplified: 'The amplifier is a formula: output = gain x sensor, never above 3.3 V. The grip and the friction are real physics.',
  camera: { from: [0, -1.75, 0.75], look: [0, 0, 0.29] },
  mat: { size: [1.6, 0.9] },
  controls: {
    gain: { type: 'slider', label: 'Gain', min: 0, max: 80, value: 0, step: 2, unit: 'dB', keys: ['ArrowLeft', 'ArrowRight'] },
    grip: { type: 'hold', label: 'Squeeze', key: 'Space' },
  },
  mjcf: bench(`
    <default><geom solref=".006 1"/><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      ${stand(ITEMS[0].x, GRIP - 0.045, 0.034)}${stand(ITEMS[1].x, GRIP - 0.015, 0.009)}${stand(ITEMS[2].x, GRIP - 0.075, 0.034)}
      <geom class="ghost" type="capsule" size=".012" fromto="-.66 .1 .52 .22 .1 .52" material="steel"/>
      <geom class="ghost" type="capsule" size=".012" fromto="-.66 .1 .52 -.66 .1 0" material="steel"/>
      <geom class="ghost" type="capsule" size=".012" fromto=".22 .1 .52 .22 .1 0" material="steel"/>
      <body name="cup" pos="${ITEMS[0].x} 0 ${GRIP}"><freejoint/>
        <geom name="cup" type="cylinder" size=".034 .045" mass="${ITEMS[0].kg}" material="card" condim="4"/>
        <geom class="ghost" type="cylinder" size=".037 .004" pos="0 0 .045" mass=".0001" material="shell"/></body>
      <body name="berry" pos="${ITEMS[1].x} 0 ${GRIP}"><freejoint/>
        <geom name="berry" type="sphere" size=".015" mass="${ITEMS[1].kg}" material="rose" condim="4" friction="1 .005 .001"/>
        <geom class="ghost" type="cylinder" size=".007 .003" pos="0 0 .015" mass=".0001" material="mint"/></body>
      <body name="bottle" pos="${ITEMS[2].x} 0 ${GRIP}"><freejoint/>
        <geom name="bottle" type="cylinder" size=".033 .075" mass="${ITEMS[2].kg}" material="sky" condim="4"/>
        <geom class="ghost" type="cylinder" size=".014 .015" pos="0 0 .088" mass=".0001" material="shell"/></body>
      <body name="robot" pos="0 0 0"><joint name="x" type="slide" axis="1 0 0" damping="5"/>
        <geom class="ghost" type="box" size=".04 .03 .025" pos="0 .1 .52" mass=".5" material="graphite"/>
        <body name="hand" pos="0 0 ${HIGH}"><joint name="z" type="slide" axis="0 0 1" damping="5"/>
          <geom class="ghost" type="capsule" size=".01" fromto="0 .07 .11 0 .07 .3" mass=".1" material="steel"/>
          <geom class="ghost" type="box" size=".055 .04 .04" pos="0 .03 .115" mass=".4" material="shell"/>
          <geom class="ghost" type="box" size=".09 .02 .008" pos="0 .01 .067" mass=".1" material="graphite"/>
          ${[-1, 1].map((s) => `<body name="${s < 0 ? 'left' : 'right'}" pos="${s * 0.035} 0 0">
            <joint name="${s < 0 ? 'left' : 'right'}" type="slide" axis="${s} 0 0" range="-.03 ${OPEN}" limited="true" damping="2"/>
            <geom class="ghost" type="box" size=".006 .014 .034" pos="${s * 0.012} 0 .03" mass=".03" material="graphite"/>
            <geom name="${s < 0 ? 'left' : 'right'}" type="box" size=".006 .018 .016" pos="${s * 0.006} 0 0" mass=".02" material="rubber" friction="1" condim="4" priority="1"/>
          </body>`).join('')}
        </body>
      </body>
      <geom class="ghost" type="box" size=".2 .06 .02" pos="${(AMP + TUBE) / 2 - 0.02} 0 .02" material="graphite"/>
      <geom class="ghost" type="cylinder" size=".034 ${TALL / 2}" pos="${TUBE} 0 ${FOOT + TALL / 2}" material="glass"/>
      <geom class="ghost" type="cylinder" size=".036 ${(HISS / RAIL) * TALL / 2}" pos="${TUBE} 0 ${FOOT + (HISS / RAIL) * TALL / 2}" material="graphite"/>
      <geom name="rail" class="ghost" type="cylinder" size=".04 .006" pos="${TUBE} 0 ${FOOT + TALL + 0.006}" material="steel"/>
    </worldbody>
    <equality><joint joint1="left" joint2="right" solref=".004 1"/></equality>
    <actuator>
      <position name="x" joint="x" kp="800" dampratio="1"/>
      <position name="z" joint="z" kp="3000" dampratio="1"/>
      <motor name="left" joint="left"/><motor name="right" joint="right"/>
    </actuator>`),

  start({ sim, controls, viz, hud, rng, tell, sfx }) {
    const hand = sim.body('hand'), face = viz.face(hand, v(0, -0.012, 0.115), 0.046);
    const slideX = sim.actuator('x'), slideZ = sim.actuator('z'), lift = sim.joint('z');
    const fingers = [sim.actuator('left'), sim.actuator('right')], pads = [sim.geom('left'), sim.geom('right')];
    const items = ITEMS.map((item) => {
      const body = sim.body(item.name);
      return { ...item, body, home: body.pos.clone(), tag: viz.label(item.label).at(v(item.x, 0, 0), 0.03) };
    });
    const paint = () => new MeshStandardMaterial({ color: QUANTITY.electric, roughness: 0.4 });
    const amp = viz.add(new Mesh(new CylinderGeometry(0.1, 0.1, 0.05, 3), new MeshStandardMaterial({ color: 0xa8c8e8, roughness: 0.45 })));
    amp.position.set(AMP - 0.03, 0, 0.2);
    amp.rotation.set(0, Math.PI / 2, 0);
    amp.castShadow = true;
    const fill = viz.add(new Mesh(new CylinderGeometry(0.029, 0.029, 1, 24).rotateX(Math.PI / 2), paint()));
    const ring = viz.add(new Mesh(new TorusGeometry(0.042, 0.005, 10, 40), new MeshStandardMaterial({ color: QUANTITY.goal, emissive: QUANTITY.goal, emissiveIntensity: 0.3 })));
    const wireIn = viz.line('electric', { width: 0.004 }), wireOut = viz.line('electric', { width: 0.007 });
    wireIn.set(v(0.24, 0, 0.2), v(AMP - 0.08, 0, 0.2));
    wireOut.set(v(AMP + 0.06, 0, 0.2), v(TUBE - 0.034, 0, 0.2));
    const plot = hud.plot({ label: 'Amplifier output', unit: 'V', min: 0, max: 3.5, lines: [{ label: 'Output', color: 'electric' }] });
    const times = viz.label('', 'player').at(amp.position, 0.15), out = viz.label('', 'electric'), whisper = viz.label('', 'electric').at(v(0.29, 0, 0.2), -0.13);
    const squeeze = [viz.arrow('force', { scale: 0.006 }), viz.arrow('force', { scale: 0.006 })], arrow = v(0, 0, 0);
    const used = ITEMS.map(() => 1); // the gain that worked, for the line after the win
    let good = 0, on = 0, phase: 'down' | 'close' | 'lift' | 'hold' | 'lower' | 'open' | 'over' = 'open', clock = 0, felt = 0, command = 0, volts = 0, gain = 1, steady = 0, pace = rng.range(0.3, 0.5);
    slideX.ctrl = items[0].x;
    sim.joint('x').pos = items[0].x;
    sim.joint('left').pos = sim.joint('right').pos = OPEN;
    const next = (p: typeof phase) => { phase = p; clock = 0; };
    return {
      good: () => good,
      /** The hand is around the thing, and the player squeezes. */
      ready: () => phase === 'close' && clock > 0.3,
      /** The grip now and the right one, in volts at the output. */
      volts: () => volts,
      aim: () => items[on].want * SENSOR * gain,
      step(dt) {
        clock += dt;
        const before = gain;
        gain = 10 ** (controls.gain.value / 20);
        if (gain !== before) steady = 0; // a signal that still moves tells nothing
        const item = items[on];
        felt += (Math.min(sim.contactForce(pads[0], item.body), sim.contactForce(pads[1], item.body)) - felt) * Math.min(1, dt / 0.03);
        volts = Math.min(RAIL, felt * SENSOR * gain);
        plot.push(volts);
        const aim = item.want * SENSOR * gain, seen = aim * (1 - NEAR) >= HISS && aim <= RAIL;
        controls.grip.enabled = phase === 'close';

        // The player squeezes, and a loose hand slowly eases off. Once the chip knows the grip, it keeps it.
        const holding = phase === 'close' || phase === 'lift' || phase === 'hold' || phase === 'lower';
        if (!holding) command = 0;
        else if (phase === 'close') command = Math.max(0, command + (controls.grip.value ? pace : -0.1) * item.want * dt);
        const pull = holding ? -Math.max(0.12, command) : 0.8;
        for (let i = 0; i < 2; i++) fingers[i].ctrl = pull;
        const height = phase === 'down' || phase === 'close' || phase === 'lower' || phase === 'open' && clock < 0.35 ? GRIP - HIGH : 0;
        slideZ.ctrl += Math.max(-0.5 * dt, Math.min(0.5 * dt, height - slideZ.ctrl));
        slideX.ctrl += Math.max(-0.5 * dt, Math.min(0.5 * dt, item.x - slideX.ctrl));

        if (phase === 'close' && felt > item.crush) {
          viz.puff(item.body.pos, undefined, { count: 14, size: 0.03, spread: 0.5 });
          viz.pop('Crushed!', item.body.pos, 'danger');
          sfx('thud');
          tell(aim > RAIL ? 'The output sat at the 3.3 V rail long before, so nobody saw the grip grow.' : seen ? 'The signal climbed past the ring.' : 'The signal was still lost in the noise, so nobody saw the grip grow.');
          face.mood = 'dizzy';
          item.body.place(item.home);
          next('open');
        } else if (phase === 'down') {
          if (lift.pos < GRIP - HIGH + 0.004) next('close');
        } else if (phase === 'close') {
          steady = seen && Math.abs(felt / item.want - 1) < NEAR ? steady + dt : 0;
          if (steady > STEADY) {
            command = item.want;
            used[on] = gain;
            face.mood = 'happy';
            sfx('pop');
            next('lift');
          }
        } else if (phase === 'lift') {
          if (lift.pos > -0.01) next('hold');
        } else if (phase === 'hold') {
          if (clock > 0.4 && item.body.pos.z > GRIP + 0.1) {
            sfx('ding');
            viz.pop('Safe!', item.body.pos, 'goal');
            good++;
            next('lower');
          }
        } else if (phase === 'lower') {
          if (lift.pos < GRIP - HIGH + 0.004) next('open');
        } else if (phase === 'open' && clock > 0.7) {
          on = Math.min(good, items.length - 1);
          if (good === items.length) next('over');
          else if (Math.abs(slideX.ctrl - items[on].x) < 0.005) {
            pace = rng.range(0.3, 0.5);
            steady = 0;
            face.mood = 'calm';
            next('down');
          }
        }
      },
      live(n) {
        n.V_in = felt * SENSOR;
        n.G = gain;
        n.U = RAIL;
        n.V_out = volts;
        n.want = items[on].want * SENSOR * 1000;
        [n.G1, n.G2, n.G3] = used;
      },
      progress: () => good / items.length,
      frame() {
        const item = items[on], aim = item.want * SENSOR * gain, k = TALL / RAIL;
        fill.scale.z = Math.max(0.001, volts * k);
        fill.position.set(TUBE, 0, FOOT + fill.scale.z / 2);
        ring.position.set(TUBE, 0, FOOT + Math.min(aim * k, TALL + 0.09));
        ring.material.color.setHex(aim > RAIL || aim * (1 - NEAR) < HISS ? QUANTITY.danger : QUANTITY.goal);
        ring.material.emissive.copy(ring.material.color);
        ring.visible = good < items.length;
        viz.tint('rail', volts >= RAIL ? QUANTITY.danger : 0xb9c1cf, volts >= RAIL ? 0.8 : 0);
        times.text = `x ${Math.round(gain)}`;
        whisper.number(felt * SENSOR * 1000, 'mV', 2);
        out.number(volts, 'V', 1).at(ring.position, 0).pos.z = FOOT - 0.02;
        for (let i = 0; i < items.length; i++) items[i].tag.visible = i === on;
        for (let i = 0; i < 2; i++) {
          arrow.x = i === 0 ? felt : -felt;
          const at = pads[i].pos;
          at.x += i === 0 ? -0.012 - felt * 0.006 : 0.012 + felt * 0.006;
          at.y -= 0.02;
          squeeze[i].set(at, arrow);
        }
      },
    };
  },

  *solution(s) {
    const plan = [[56, 'Enough gain to lift the ring out of the noise. Now squeeze up to it.'], [76, 'The raspberry whispers far more softly: more gain.'], [38, 'The bottle is loud. With this gain it would hit the rail: turn it down.']] as const;
    for (let i = 0; i < plan.length; i++) {
      s.say(plan[i][1]);
      yield s.until(s.run.ready);
      yield s.set('gain', plan[i][0], 0.8);
      yield s.hold('grip', () => s.run.volts() > 0.97 * s.run.aim());
      yield s.until(() => s.run.good() > i);
    }
  },
});
