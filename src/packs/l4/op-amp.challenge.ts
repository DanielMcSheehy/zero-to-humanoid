import { CylinderGeometry, Mesh, MeshStandardMaterial, TorusGeometry } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';

/** What to lift: the grip the chip aims for, and the grip that crushes it, in newtons. */
const ITEMS = [
  { name: 'cup', label: 'Paper cup', x: -0.5, kg: 0.03, want: 2.5, crush: 3.2 },
  { name: 'berry', label: 'Raspberry', x: -0.22, kg: 0.005, want: 0.3, crush: 0.39 },
  { name: 'bottle', label: 'Water bottle', x: 0.06, kg: 0.5, want: 20, crush: 26 },
] as const;
const SENSOR = 0.001; // volts for each newton
const RAIL = 3.3, HISS = 0.5, STEP = 0.1; // volts: the most the amplifier can give, the noise below which the chip hears nothing, its step
const GRIP = 0.14, HIGH = 0.3; // height of the pads while gripping, and up
const AMP = 0.42, TUBE = 0.56, FOOT = 0.06, TALL = 0.3; // x of the amplifier and its output tube, tube bottom and height
const OPEN = 0.03; // m that each finger can open from the middle position

// Narrow at the top, so that the fingers can close around a small thing.
const stand = (x: number, top: number, neck: number) => `<geom type="cylinder" size=".055 .03" pos="${x} 0 .03" material="stone"/>
  <geom type="cylinder" size="${neck} ${top / 2}" pos="${x} 0 ${top / 2}" material="stone"/>`;

export default defineChallenge({
  hook: 'The fingertip sensor whispers: one thousandth of a volt per newton.',
  goal: 'Set the gain so that the robot lifts all three without crushing them.',
  why: 'Strain gauges give millivolts. An amplifier must fill the range of the ADC without hitting the supply rail.',
  hints: [
    'The green ring is the signal the chip waits for. It must be inside the tube.',
    'Ring in the dark noise at the bottom: lost. Ring above the tube: it never gets there.',
    'Cup about 54 dB, raspberry about 74 dB, bottle about 36 dB.',
  ],
  simplified: 'The amplifier is a formula: output = gain x sensor, never above 3.3 V. The grip and the friction are real physics.',
  camera: { from: [0, -1.75, 0.75], look: [0, 0, 0.29] },
  mat: { size: [1.6, 0.9] },
  controls: {
    gain: { type: 'slider', label: 'Gain', min: 0, max: 80, value: 0, step: 2, unit: 'dB', keys: ['ArrowLeft', 'ArrowRight'] },
    grip: { type: 'tap', label: 'Grip', key: 'Space' },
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

  start({ sim, controls, viz, hud, tell, sfx }) {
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
    const grip = hud.gauge({ label: 'Real grip', unit: 'N', min: 0, max: 26, digits: 2, color: 'force' });
    const times = viz.label('', 'player').at(amp.position, 0.15), out = viz.label('', 'electric'), whisper = viz.label('', 'electric').at(v(0.29, 0, 0.2), -0.13);
    const squeeze = [viz.arrow('force', { scale: 0.006 }), viz.arrow('force', { scale: 0.006 })], arrow = v(0, 0, 0);
    const used = ITEMS.map(() => 1); // the gain that worked, for the line after the win
    let turn = 0, on = 0, phase: 'wait' | 'down' | 'close' | 'lift' | 'hold' | 'lower' | 'open' = 'wait', clock = 0, felt = 0, command = 0, seen = 0, volts = 0, gain = 1, idle = 0;
    slideX.ctrl = items[0].x;
    sim.joint('x').pos = items[0].x;
    sim.joint('left').pos = sim.joint('right').pos = OPEN;
    const next = (p: typeof phase) => { phase = p; clock = 0; };
    return {
      turn: () => turn,
      ready: () => phase === 'wait' && clock > 0.7,
      step(dt) {
        clock += dt;
        gain = 10 ** (controls.gain.value / 20);
        const item = items[on];
        const force = Math.min(sim.contactForce(pads[0], item.body), sim.contactForce(pads[1], item.body));
        felt += (force - felt) * Math.min(1, dt / 0.03);
        volts = Math.min(RAIL, felt * SENSOR * gain);
        seen = volts < HISS ? 0 : Math.floor(volts / STEP + 1e-6) * STEP;
        plot.push(volts);
        const aim = item.want * SENSOR * gain, enough = seen >= Math.floor(aim / STEP) * STEP && aim >= HISS && aim <= RAIL;
        controls.grip.enabled = phase === 'wait' && clock > 0.6 && turn < items.length;

        // The chip closes gently until it touches. Then it squeezes more and more until it sees enough signal.
        const holding = phase === 'close' || phase === 'lift' || phase === 'hold' || phase === 'lower';
        if (!holding) command = 0;
        else if (force > 0 && !enough && phase !== 'lower') command += 0.8 * item.want * dt;
        const pull = holding ? -Math.max(0.12, command) : 0.8;
        for (let i = 0; i < 2; i++) fingers[i].ctrl = pull;
        const height = phase === 'down' || phase === 'close' || phase === 'lower' || phase === 'open' && clock < 0.35 ? GRIP - HIGH : 0;
        slideZ.ctrl += Math.max(-0.4 * dt, Math.min(0.4 * dt, height - slideZ.ctrl));
        slideX.ctrl += Math.max(-0.5 * dt, Math.min(0.5 * dt, item.x - slideX.ctrl));

        if (holding && felt > item.crush) {
          viz.puff(item.body.pos, undefined, { count: 14, size: 0.03, spread: 0.5 });
          viz.pop('Crushed!', item.body.pos, 'danger');
          sfx('thud');
          tell(aim > RAIL ? 'The output hit the 3.3 V rail, so the chip kept squeezing.' : 'The signal was lost in the noise, so the chip kept squeezing.');
          face.mood = 'dizzy';
          item.body.place(item.home);
          next('open');
        } else if (phase === 'wait') {
          if (controls.grip.value) { next('down'); face.mood = 'calm'; sfx('tap'); }
        } else if (phase === 'down') {
          if (lift.pos < GRIP - HIGH + 0.004) next('close');
        } else if (phase === 'close') {
          idle = enough ? idle + dt : 0;
          if (idle > 0.4) next('lift');
        } else if (phase === 'lift') {
          if (lift.pos > -0.01) next('hold');
        } else if (phase === 'hold') {
          if (clock > 1 && item.body.pos.z > GRIP + 0.1) {
            sfx('ding');
            viz.pop('Safe!', item.body.pos, 'goal');
            face.mood = 'happy';
            used[turn++] = gain;
            next('lower');
          }
        } else if (phase === 'lower') {
          if (lift.pos < GRIP - HIGH + 0.004) next('open');
        } else if (clock > 0.7) {
          on = Math.min(turn, items.length - 1);
          next('wait');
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
      progress: () => turn / items.length,
      frame() {
        const item = items[on], aim = item.want * SENSOR * gain, k = TALL / RAIL;
        fill.scale.z = Math.max(0.001, volts * k);
        fill.position.set(TUBE, 0, FOOT + fill.scale.z / 2);
        ring.position.set(TUBE, 0, FOOT + Math.min(aim * k, TALL + 0.09));
        ring.material.color.setHex(aim > RAIL || aim < HISS ? QUANTITY.danger : QUANTITY.goal);
        ring.material.emissive.copy(ring.material.color);
        ring.visible = turn < items.length;
        viz.tint('rail', volts >= RAIL ? QUANTITY.danger : 0xb9c1cf, volts >= RAIL ? 0.8 : 0);
        times.text = `x ${Math.round(gain)}`;
        whisper.number(felt * SENSOR * 1000, 'mV', 1);
        out.number(volts, 'V', 1).at(ring.position, 0).pos.z = FOOT - 0.02;
        grip.set(felt);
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
    s.say('No gain: the chip feels nothing and squeezes on.');
    yield s.until(s.run.ready);
    yield s.tap('grip');
    yield s.wait(2);
    yield s.until(s.run.ready);
    const plan = [[54, 'Now the wanted grip sits in the middle of the tube.'], [74, 'A soft raspberry needs a tiny grip, so more gain.'], [36, 'A firm grip at this gain would hit the rail. Turn it down.']] as const;
    for (let i = 0; i < plan.length; i++) {
      s.say(plan[i][1]);
      yield s.until(s.run.ready);
      yield s.set('gain', plan[i][0], 0.8);
      yield s.tap('grip');
      yield s.until(() => s.run.turn() > i);
    }
  },
});
