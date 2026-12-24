import { BoxGeometry, InstancedMesh, Matrix4, MeshStandardMaterial } from 'three';
import { bench, defineChallenge, heat, QUANTITY, v } from '@kit';
import type { Quantity } from '@kit';
import { ART } from './l4-power-parts.ts';

const OUT = 5, DROPOUT = 0.3; // volts: what the chip makes, and how much more it must get
const ROOM = 25, PER_WATT = 110, WARM_UP = 2, LIMIT = 150, AGAIN = 90; // degrees, degrees per watt, seconds, switches off, and on again
const TALL = 0.055; // metres of height for one volt
const LEFT = -0.8, RIGHT = 0.62, FLOW = 0.3, BARS = 26; // the river of current: its ends, metres per second, slices
const STEP = (RIGHT - LEFT) / BARS;
const CART = 0.28, AXLES = 0.07; // where the robot rides, and half the distance between its axles
const LIVES = 2;

/** What happens on the robot. `ripple` is how deep the input dips, in volts. */
const JOBS = {
  calm: { seconds: 2.5, ripple: 0.12, amps: 0.1, say: '' },
  motor: { seconds: 6.5, ripple: 1.8, amps: 0.1, say: 'A big motor starts upstream: deep ripples come down the river.' },
  camera: { seconds: 6.5, ripple: 0.12, amps: 0.8, say: 'The camera wakes up: eight times the current.' },
  both: { seconds: 6.5, ripple: 0.6, amps: 0.4, say: 'A small motor, and a dim camera.' },
} as const;
type Job = keyof typeof JOBS;
const EDGE = 1.4; // seconds of quiet at the start of each job
const ease = (k: number) => { const x = Math.max(0, Math.min(1, k)); return x * x * (3 - 2 * x); };

export default defineChallenge({
  hook: 'This little chip shaves the bumps off a voltage. The shavings burn.',
  goal: 'Keep steering the input: the robot rides smoothly and the LDO stays cool.',
  why: 'Robots let a buck converter do the big step. A small LDO just above its output then feeds gyro, radio and camera.',
  hints: ['A dip below the red line goes right through the chip: raise the input.', 'All pink above 5 V turns into heat. A wide river makes more of it.', 'Deep ripples: about 7.6 V. Wide river: about 5.8 V.'],
  simplified: 'Height is voltage, width is current. Ripple, chip and heat are a small model, slowed down. Cart and ball are MuJoCo.',
  camera: { from: [-0.05, -2.05, 0.95], look: [-0.08, 0, 0.3] },
  mat: { size: [1.7, 0.8] },
  controls: { input: { type: 'slider', label: 'Input voltage', min: 5, max: 10, value: 9, step: 0.1, unit: 'V', keys: ['ArrowLeft', 'ArrowRight'] } },
  mjcf: bench(`${ART}
    <worldbody>
      <geom class="art" type="box" size=".05 .11 .3" pos="${LEFT - 0.05} 0 .3" material="iron"/>
      <geom name="ldo" class="art" type="box" size=".035 .012 .2" pos="0 -.12 .2" material="graphite"/>
      <geom class="art" type="box" size=".035 .012 .2" pos="0 .12 .2" material="graphite"/>
      <geom name="blade" class="art" type="box" size=".045 .13 .006" pos="0 0 ${OUT * TALL + 0.008}" material="steel"/>
      <body name="cart" pos="${CART} 0 ${OUT * TALL}">
        <joint name="lift" type="slide" axis="0 0 1" range="-1 1" armature=".3"/>
        <joint name="tilt" axis="0 1 0" armature=".003"/>
        <geom class="art" type="box" size=".085 .055 .022" pos="0 0 .056" material="shell"/>
        ${[-1, 1].map((s) => `<geom class="art" type="cylinder" size=".026 .062" pos="${s * AXLES} 0 .026" euler="90 0 0" material="rubber"/>`).join('')}
        <geom class="art" type="box" size=".05 .045 .042" pos="0 0 .118" material="shell"/>
        <geom type="cylinder" size=".062 .004" pos="0 0 .166" mass=".05" material="sky" friction=".8"/>
        ${Array.from({ length: 12 }, (_, i) => `<geom type="box" size=".0175 .003 .005" pos="${(0.062 * Math.sin(i * Math.PI / 6)).toFixed(4)} ${(0.062 * Math.cos(i * Math.PI / 6)).toFixed(4)} .173" euler="0 0 ${-30 * i}" mass=".002" material="sky"/>`).join('')}
      </body>
      <body name="ball" pos="${CART} 0 ${OUT * TALL + 0.202}"><freejoint/><geom type="sphere" size=".03" mass=".05" material="rose" condim="4" friction=".8 .004 .0004"/></body>
    </worldbody>
    <actuator><position name="lift" joint="lift" kp="3000" dampratio="1"/><position name="tilt" joint="tilt" kp="40" dampratio="1"/></actuator>`),

  start({ sim, controls, viz, hud, tell, sfx, fail, rng }) {
    const ball = sim.body('ball'), cart = sim.body('cart'), lift = sim.actuator('lift'), tilt = sim.actuator('tilt');
    const face = viz.face(cart, v(0, -0.047, 0.12), 0.05);
    const gauge = hud.gauge({ label: 'LDO heat', unit: '°C', min: 0, max: 200, color: 'danger', goal: [0, LIMIT] });
    const spare = hud.gauge({ label: 'Balls left', unit: '', min: 0, max: LIVES, color: 'signal', digits: 0 });
    const river = (color: Quantity, glow: number) => {
      const mesh = viz.add(new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial({ color: QUANTITY[color], emissive: QUANTITY[color], emissiveIntensity: glow, roughness: 0.5 }), BARS));
      mesh.frustumCulled = false;
      return mesh;
    };
    const flow = river('electric', 0.15), waste = river('energy', 0.35), m = new Matrix4();
    // The least input: from here down to the blade there must always be some river left.
    const least = viz.line('danger', { width: 0.005 }), leastZ = (OUT + DROPOUT) * TALL;
    least.set(v(LEFT, -0.13, leastZ), v(-0.05, -0.13, leastZ));
    viz.label(`${OUT + DROPOUT} V: least input`, 'danger').at(v(-0.42, -0.14, leastZ - 0.07));
    viz.label('Buck converter', 'electric').at(v(LEFT + 0.05, -0.14, 0.05));
    const chip = viz.label('LDO', 'electric').at(v(0, -0.13, 0.05)), out = viz.label('', 'electric').at(v(0.5, -0.12, 0.13));

    // Two loud motors, two hungry cameras and one of both, in an order that nobody knows.
    const plan: Job[] = rng.next() < 0.5 ? ['camera', 'motor', 'camera', 'motor'] : ['motor', 'camera', 'motor', 'camera'];
    plan.splice(1 + rng.int(4), 0, 'both');
    plan.unshift('calm');
    const starts: number[] = [];
    let total = 0;
    for (const job of plan) {
      starts.push(total);
      total += JOBS[job].seconds;
    }
    const wobble = rng.range(0, 6);
    const jobAt = (t: number) => {
      let i = starts.length - 1;
      while (i > 0 && t < starts[i]) i--;
      return i;
    };
    /** How far the input is above its average when this bit of river reaches the chip. It is seen seconds before. */
    const rippleAt = (t: number) => {
      const i = jobAt(t), { seconds, ripple } = JOBS[plan[i]], since = t - starts[i];
      const size = 0.12 + (ripple - 0.12) * ease((since - EDGE) / 0.6) * ease((seconds - since) / 0.6), a = 6.6 * t + wobble;
      return size * (0.88 * Math.sin(a) + 0.12 * Math.sin(2.3 * a));
    };
    // The output on its way to the robot, one value per physics step.
    const past = new Float32Array(Math.ceil((RIGHT + 0.1) / FLOW / sim.dt)).fill(OUT);
    let head = 0;
    const outAt = (x: number) => past[(head - Math.min(past.length - 1, Math.max(0, Math.round(x / FLOW / sim.dt))) + past.length) % past.length];

    const start = v(CART, 0, 0), smoke = { count: 6, size: 0.035, spread: 0.2 }, hot = v(0, -0.05, OUT * TALL + 0.05), up = v(0, 0, 0.5);
    let now = 0, job = -1, amps: number = JOBS.calm.amps, vin = 9, vout = OUT, watts = 0, temp = ROOM, off = false, left = LIVES, lost = 0, sag = 0, why = '', low = 99, hottest = ROOM, wavy = 0, wide = 0;

    return {
      /** What the player can see: how deep the next ripples are, and how wide the river is. */
      look: () => {
        let dip = 0;
        for (let x = 0; x < 0.7; x += 0.03) dip = Math.max(dip, -rippleAt(now + x / FLOW));
        return { dip, amps };
      },
      step(dt) {
        now += dt;
        const i = jobAt(now);
        if (i !== job) {
          job = i;
          if (JOBS[plan[i]].say && now < total) tell(JOBS[plan[i]].say);
        }
        const since = now - starts[i], { seconds, amps: need } = JOBS[plan[i]];
        amps = 0.1 + (need - 0.1) * ease((since - EDGE) / 0.5) * ease((seconds - since) / 0.5);

        vin = controls.input.value + rippleAt(now);
        // For the line after the win: the input at the deepest ripples and at the widest river.
        const middle = Math.abs(since - seconds / 2) < 0.5;
        if (middle && plan[i] === 'motor') wavy = controls.input.value;
        if (middle && plan[i] === 'camera') wide = controls.input.value;
        // In regulation the output is flat. With too little input it can only follow, one dropout lower.
        const target = off ? 0 : Math.min(OUT, vin - DROPOUT);
        vout += Math.max(-9 * dt, Math.min(9 * dt, target - vout));
        watts = off ? 0 : Math.max(0, vin - vout) * amps;
        temp += ((ROOM + PER_WATT * watts - temp) / WARM_UP) * dt;
        hottest = Math.max(hottest, temp);
        if (temp > LIMIT && !off) {
          off = true;
          why = `Too hot: ${watts.toFixed(1)} W went up in heat, so the LDO switched itself off.`;
          viz.puff(hot, up, smoke);
          sfx('pop');
        } else if (off && temp < AGAIN) off = false;
        if (!off && vin - DROPOUT < OUT - 0.15) {
          if (sag <= 0) low = 99;
          sag = 1.5;
          low = Math.min(low, vin);
          why = `Dropout: the input dipped to ${low.toFixed(1)} V, but 5 V out needs 5.3 V in.`;
        } else sag -= dt;
        head = (head + 1) % past.length;
        past[head] = vout;

        const back = outAt(CART - AXLES), front = outAt(CART + AXLES);
        lift.ctrl = ((back + front) / 2 - OUT) * TALL;
        tilt.ctrl = Math.atan2((back - front) * TALL, 2 * AXLES);

        if (lost > 0) {
          lost -= dt;
          if (lost <= 0 && (outAt(CART) < OUT - 0.1 || off)) lost = 0.1; // wait for a smooth road
          else if (lost <= 0) {
            ball.place(start.set(CART, 0, cart.pos.z + 0.205));
            sfx('tap');
          }
        } else if (now < total && ball.pos.z < cart.pos.z + 0.15) {
          left--;
          lost = 1.4;
          sfx('thud');
          if (left === 0) fail(why);
          else tell(why);
        }
      },
      live(n) {
        n.V_in = vin;
        n.V_out = vout;
        n.I = off ? 0 : amps;
        n.P = (vin - vout) * n.I;
        n.T = temp;
        n.hottest = hottest;
        n.wavy = wavy;
        n.wide = wide;
      },
      progress: () => (lost > 0 ? Math.min(0.99, now / total) : Math.min(1, now / total)),
      frame() {
        const wide = 0.05 + 0.2 * amps, shift = (now * FLOW) % STEP;
        for (let i = 0; i < BARS; i++) {
          const x = LEFT + i * STEP + shift, volts = x < 0 ? controls.input.value + rippleAt(now - x / FLOW) : outAt(x), kept = Math.min(OUT, volts);
          flow.setMatrixAt(i, m.makeScale(STEP * 0.92, wide, Math.max(0.002, kept * TALL)).setPosition(x, 0, (kept * TALL) / 2));
          const extra = x < -0.02 ? Math.max(0, volts - OUT) * TALL : 0;
          waste.setMatrixAt(i, m.makeScale(extra ? STEP * 0.92 : 0, wide, extra).setPosition(x, 0, OUT * TALL + extra / 2));
        }
        flow.instanceMatrix.needsUpdate = waste.instanceMatrix.needsUpdate = true;
        viz.tint('blade', heat((temp - ROOM) / (LIMIT - ROOM)), Math.max(0, Math.min(1, (temp - 60) / 90)));
        chip.text = off ? 'LDO: too hot, off' : sag > 0.9 ? 'LDO: dropout!' : 'LDO';
        chip.color = off || sag > 0.9 ? 'danger' : 'electric';
        out.number(vout, 'V out', 1);
        gauge.set(temp);
        spare.set(left);
        face.mood = lost > 0 ? 'dizzy' : off || sag > 0 || temp > 120 ? 'worried' : now >= total ? 'happy' : 'calm';
      },
    };
  },

  *solution(s) {
    let done = false;
    while (!done) {
      const { dip, amps } = s.run.look();
      if (dip > 1) s.say('Deep ripples are coming: raise the input, so that no dip reaches the red line.');
      else if (dip > 0.4) s.say('Small ripples: a little higher, so that the dips stay above the red line.');
      else if (amps > 0.6) s.say('A wide river makes more heat: lower the input to just above the red line.');
      else s.say('Input just above the red line: smooth and cool.');
      yield s.set('input', OUT + DROPOUT + dip * 1.05 + 0.25, 0.4);
      yield s.wait(0.3);
      done = s.sim.time > 60;
    }
  },
});
