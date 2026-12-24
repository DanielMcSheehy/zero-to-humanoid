import { bench, defineChallenge, heat, QOS, v } from '@kit';
import { Eye, geomColors, Monitor, toward } from './l5-vision-eye.ts';

const PAD = { x: -0.1, y: -0.05 }, PITCH = 0.13, TOP = 0.062; // middle of the keypad, distance between keys, top of a key
const KEYS = Array.from({ length: 9 }, (_, i) => ({ x: PAD.x + PITCH * ((i % 3) - 1), y: PAD.y + PITCH * (1 - Math.floor(i / 3)) }));
const ROOM = 21, MUG = 58, LAMP_COUNT = 4; // degrees Celsius
const BLUE = 20.5; // °C: the cold end of the colour range
/** How many keys were pressed, how warm the newest print still is, how much of it each older one kept, and how fast all fade (s). */
const CODES = [
  { keys: 3, warmest: 7, older: 0.62, fade: 90 },
  { keys: 4, warmest: 2.6, older: 0.66, fade: 90 },
] as const;
const FLOOR_K = 0.3; // below this the print drowns in the sensor's noise
const MISTAKES = 3;
const UP = 0.12;

export default defineChallenge({
  hook: 'Someone just typed the secret code. Their warm finger left prints.',
  goal: 'Press the warm keys in the order they were typed: coolest first. Two codes.',
  why: 'Thermal cameras see heat, not light. Robots use them to find people in the dark, hot motors and tiny leaks.',
  hints: ['Every key looks the same to the eye. Look at the heat picture.', 'All blue? Lower the top of the colour range until small differences show.', 'Prints cool down with time, so the warmest key was pressed last.'],
  simplified: 'The warm prints fade by a simple cooling formula, not by MuJoCo. The keys, the finger and the view are MuJoCo.',
  camera: { from: [0.1, -1.4, 1.15], look: [0.06, 0.09, 0.2] },
  mat: { size: [1.2, 0.95] },
  seed: 7,
  controls: {
    finger: { type: 'handle', label: 'Move finger', at: [0.2, -0.24, 0.15], x: [-0.3, 0.24], y: [-0.25, 0.14] },
    range: { type: 'slider', label: 'Red means', min: 22, max: 60, value: 60, step: 0.5, unit: '°C', keys: ['KeyA', 'KeyD'] },
    press: { type: 'tap', label: 'Press key', key: 'Space' },
  },
  mjcf: bench(`
    <default><default class="show"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <geom name="pad" type="box" size=".215 .215 .012" pos="${PAD.x} ${PAD.y} .012" material="graphite"/>
      ${KEYS.map(({ x, y }, i) => `
        <body name="key${i}" pos="${x} ${y} ${TOP - 0.012}">
          <joint name="key${i}" type="slide" axis="0 0 1" range="-.012 0" limited="true" stiffness="150" springref=".004" damping="1.5"/>
          <geom name="key${i}" type="box" size=".05 .05 .012" mass=".03" material="shell"/>
        </body>`).join('')}
      ${Array.from({ length: LAMP_COUNT }, (_, i) => `<geom name="lamp${i}" class="show" type="sphere" size=".014" pos="${PAD.x + 0.06 * (i - 1.5)} ${PAD.y + 0.235} .02" material="stone"/>`).join('')}
      <geom name="mug" type="cylinder" size=".045 .055" pos=".27 .1 .055" material="rose"/>
      <geom name="coffee" class="show" type="cylinder" size=".037 .002" pos=".27 .1 .111" material="wood"/>
      <geom class="show" type="capsule" size=".008" fromto=".315 .1 .085 .345 .1 .055" material="rose"/>
      <geom class="show" type="capsule" size=".008" fromto=".345 .1 .055 .315 .1 .03" material="rose"/>
      <body name="camera" pos=".05 .1 .62">
        <geom class="show" type="box" size=".035 .03 .03" pos="0 0 .035" material="shell"/>
        <geom class="show" type="cylinder" size=".02 .008" material="graphite"/>
        <geom class="show" type="box" size=".01 .19 .01" pos="0 .2 .05" material="steel"/>
        <geom class="show" type="cylinder" size=".01 .33" pos="0 .39 -.29" material="steel"/>
        <site name="lens" pos="0 0 -.01" euler="-12 0 0"/>
      </body>
      <body name="slide" gravcomp="1">
        <joint name="x" type="slide" axis="1 0 0"/><joint name="y" type="slide" axis="0 1 0"/>
        <geom class="show" type="box" size=".034 .028 .03" pos="0 0 .25" mass=".5" material="sky"/>
        <body name="finger" gravcomp="1">
          <joint name="z" type="slide" axis="0 0 1"/>
          <geom class="show" type="cylinder" size=".007 .1" pos="0 0 .12" mass=".05" material="steel"/>
          <geom name="tip" type="sphere" size=".014" pos="0 0 .014" mass=".05" material="rubber"/>
        </body>
      </body>
    </worldbody>
    <actuator>
      <position name="x" joint="x" kp="2000" dampratio="1"/><position name="y" joint="y" kp="2000" dampratio="1"/>
      <position name="z" joint="z" kp="600" dampratio="1" forcerange="-8 8"/>
    </actuator>`),

  start({ sim, controls, viz, ros, rng, sfx, tell, fail }) {
    const eye = new Eye(sim, { width: 88, height: 66, fovy: 54 }), lens = sim.site('lens'), { width, height, count } = eye;
    const colors = geomColors(sim, 0xa98aa6);
    const dark = new Monitor(viz, width, height, { at: v(-0.4, 0.42, 0.22), width: 0.42, tilt: 0.12 });
    const warm = new Monitor(viz, width, height, { at: v(0.18, 0.42, 0.3), width: 0.68, tilt: 0.12 });
    viz.label('Lights off').at(v(-0.46, 0.42, 0.42));
    const scale = viz.label('').at(v(0.18, 0.42, 0.6));

    const node = ros.node('/thermal_camera');
    const image = node.publisher('/thermal/image_raw', 'sensor_msgs/msg/Image', QOS.sensor);
    const centikelvin = new Uint16Array(count);
    Object.assign(image.msg, { width, height, encoding: 'mono16', step: 2 * width, data: new Uint8Array(centikelvin.buffer) });
    image.msg.header.frame_id = 'thermal_optical_frame';

    // --- The heat: one fading print per key, and a mug of coffee ---
    const keys = KEYS.map((k, i) => ({ ...k, joint: sim.joint(`key${i}`), geom: sim.geom(`key${i}`).id, print: 0, down: false }));
    const keyOf = new Int8Array(sim.count('GEOM')).fill(-1), base = new Float32Array(sim.count('GEOM')).fill(ROOM);
    keys.forEach((k, i) => { keyOf[k.geom] = i; });
    base[sim.geom('mug').id] = MUG - 8;
    base[sim.geom('coffee').id] = MUG;
    const code: number[] = [];
    let round = 0, typed = 0, mistakes = 0, strongest = 0, share = 0;
    const newCode = () => {
      const { keys: n, warmest, older } = CODES[round];
      for (const k of keys) k.print = 0;
      code.length = typed = 0;
      while (code.length < n) {
        const i = rng.int(keys.length);
        if (!code.includes(i)) code.push(i);
      }
      code.forEach((key, i) => { keys[key].print = warmest * older ** (n - 1 - i); });
      strongest = warmest;
    };
    newCode();

    const spot = eye.from.clone(); // reused for the point behind each pixel
    node.timer(1 / 9, () => { // most thermal cameras take only 9 pictures a second
      eye.look(lens.pos, lens.quat);
      const top = controls.range.value;
      for (let i = 0; i < count; i++) {
        const g = eye.geom[i], light = g < 0 ? 0 : 0.07 * eye.light(i);
        let t = g < 0 ? ROOM : base[g];
        const k = g < 0 ? -1 : keyOf[g];
        if (k >= 0 && keys[k].print > 0) {
          eye.point(i, spot);
          const dx = spot.x - keys[k].x, dy = spot.y - keys[k].y;
          t += keys[k].print * Math.exp(-(dx * dx + dy * dy) / (2 * 0.026 * 0.026)); // the shape of a fingertip
        }
        t += rng.gauss(0, 0.05);
        centikelvin[i] = Math.round((t + 273.15) * 100);
        warm.setHex(i, heat((t - BLUE) / (top - BLUE)));
        if (g < 0) dark.set(i, 8, 9, 14);
        else dark.set(i, colors[3 * g] * light, colors[3 * g + 1] * light, colors[3 * g + 2] * light);
      }
      warm.show();
      dark.show();
      image.publish();
    });

    const axes = ['x', 'y', 'z'] as const, drives = axes.map((a) => sim.actuator(a));
    const hand = controls.finger.value.clone().setZ(UP);
    axes.forEach((a) => { sim.joint(a).pos = hand[a]; });
    const face = viz.face(sim.body('slide'), v(0, -0.03, 0.25), 0.028);
    let dip = 0, flash = 0, happy = 0;

    const pressed = (i: number) => {
      if (round === CODES.length) return;
      if (i === code[typed]) {
        typed++;
        sfx('tap');
        viz.pop('Click', hand, 'goal');
        if (typed < code.length) return;
        sfx('ding');
        happy = 2;
        round++;
        share = Math.min(1, (strongest + ROOM - BLUE) / (controls.range.value - BLUE));
        if (round < CODES.length) {
          newCode();
          tell('Open! Behind it a second lock: four keys, and typed a while ago.');
        }
        return;
      }
      mistakes++;
      typed = 0;
      flash = 0.8;
      sfx('thud');
      if (mistakes === MISTAKES) fail('Alarm! Three wrong keys. Coolest print first, warmest last.');
      else tell(keys[i].print > 0 ? 'That key is part of the code, but not the next one. Start again.' : 'Nobody touched that key. Start again.');
    };

    return {
      code,
      step(dt) {
        flash -= dt;
        happy -= dt;
        const { x, y } = controls.finger.value;
        if (dip === 0) {
          hand.x = toward(hand.x, x, 0.8 * dt);
          hand.y = toward(hand.y, y, 0.8 * dt);
        }
        controls.finger.enabled = controls.press.enabled = dip === 0;
        if (dip === 0 && controls.press.value && Math.hypot(x - hand.x, y - hand.y) < 0.01) dip = dt;
        if (dip > 0) {
          dip += dt;
          hand.z = toward(hand.z, dip < 0.35 ? TOP - 0.02 : UP, 0.5 * dt);
          if (dip > 0.35 && dip - dt <= 0.35 && !keys.some((k) => k.down)) tell('That was the gap between two keys.');
          if (dip > 0.35 && hand.z === UP) dip = 0;
        }
        for (let i = 0; i < 3; i++) drives[i].ctrl = hand.getComponent(i);

        for (let i = 0; i < keys.length; i++) {
          const k = keys[i], down = k.joint.pos < (k.down ? -0.003 : -0.007);
          if (down && !k.down) pressed(i);
          k.down = down;
        }
        if (round < CODES.length) {
          const left = Math.exp(-dt / CODES[round].fade);
          for (const k of keys) k.print *= left;
          strongest *= left;
          if (strongest < FLOOR_K) fail('The prints have cooled down. Read them sooner.');
        }
      },
      progress: () => (round + (round < CODES.length ? typed / code.length : 0)) / CODES.length,
      live(n) {
        n.T = ROOM + strongest;
        n.T_blue = BLUE;
        n.T_red = controls.range.value;
        n.s = (n.T - n.T_blue) / (n.T_red - n.T_blue);
        n.above = strongest;
        n.share = share;
      },
      frame() {
        const top = controls.range.value, n = round < CODES.length ? code.length : LAMP_COUNT;
        scale.text = `Thermal: ${BLUE} to ${top.toFixed(1)} °C`;
        for (let i = 0; i < LAMP_COUNT; i++) {
          const on = round === CODES.length || i < typed;
          viz.tint(`lamp${i}`, flash > 0 ? 0xd81f45 : on ? 0x1fae63 : i < n ? 0xffffff : 0x343b52, flash > 0 || on ? 1 : 0);
        }
        face.mood = flash > 0 ? 'dizzy' : happy > 0 || round === CODES.length ? 'happy' : mistakes > 0 ? 'worried' : 'calm';
      },
    };
  },

  *solution(s) {
    s.say('Up to 60 °C only the coffee stands out. The prints are there, but too faint.');
    yield s.wait(1.5);
    s.say('Lower the red end: three warm keys appear.');
    yield s.set('range', 29, 1.5);
    yield s.wait(1);
    for (const text of ['Coolest print first: it had the most time to fade.', 'Faint prints: lower the red end further. Four keys now.']) {
      const at = s.run.progress(), order = [...s.run.code];
      s.say(text);
      if (at > 0) {
        yield s.set('range', 24, 1);
        yield s.wait(1);
      }
      for (const key of order) {
        const { x, y } = KEYS[key];
        yield s.set('finger', [x, y, 0.15], 0.6);
        yield s.wait(0.25);
        yield s.tap('press');
        yield s.wait(0.75);
      }
    }
  },
});
