import { Color } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { fishBody, Water } from './l7a-body-fish.ts';
import { Dots, towards } from './l7a-wheels-parts.ts';

const SWING = 35 * (Math.PI / 180), DEG = 180 / Math.PI;
const SNEAK = 2, SPRINT = 5; // beats per second
const FIN = 0.006; // N·m/rad: the fin has FIN · setting², so twice the beat needs about twice the setting
const POOL = 0.1, HOLLOW = 0.3, RAPIDS = 0.78; // speed of the river, m/s
const HEARD = 0.45; // seconds of quick beats until the pike wakes
const END = 3.2, NET = -0.45;

/** Along the river, in metres: how fast it runs, and half its width. The narrower, the faster. */
const REACHES = [
  { from: 0.35, to: 0.78, river: HOLLOW, wide: 0.24, pike: true },
  { from: 1.08, to: 1.36, river: RAPIDS, wide: 0.14, pike: false },
  { from: 2.1, to: 2.85, river: HOLLOW, wide: 0.24, pike: true },
] as const;
const EDGE = 0.12; // metres over which the river changes its speed
const WIDE = 0.36, BITS = 110, VIEW = 0.95; // half the width of a pool, floating bits, how far they are drawn

/** Speed of the river at x. */
function riverAt(x: number): number {
  let speed: number = POOL;
  for (const { from, to, river } of REACHES) {
    const k = Math.min(1, Math.max(0, Math.min((x - from) / EDGE + 1, (to - x) / EDGE + 1)));
    speed += (river - POOL) * k * k * (3 - 2 * k);
  }
  return speed;
}

const SNAP = v(0.3, 0.05, 0); // where the pike stops, seen from the fish
const FIN_PARTS = ['fin_root', 'fin_up', 'fin_low'];
const show = 'contype="0" conaffinity="0"';
/** Banks that come closer where the river is fast. */
const banks = () => {
  const parts: string[] = [];
  const bank = (from: number, to: number, wide: number) => {
    for (const s of [1, -1]) parts.push(`<geom type="box" size="${(to - from) / 2} ${(WIDE + 0.05 - wide) / 2} .03" pos="${(from + to) / 2} ${(s * (WIDE + 0.05 + wide)) / 2} .03" ${show} material="stone"/>`);
  };
  let x = NET - 0.15;
  for (const { from, to, wide } of REACHES) {
    bank(x, from, WIDE);
    bank(from, to, wide);
    x = to;
  }
  bank(x, END + 0.5, WIDE);
  return parts.join('');
};

export default defineChallenge({
  hook: 'One tail, two speeds. The same fin cannot be right for both.',
  goal: 'Swim to the green pool. Sneak past each pike, sprint through the rapids.',
  why: 'Fish tense the tail to swim faster. Robot tuna that do the same need about half the power.',
  simplified: 'Water is a small drag model on four plates of the body, not a real flow. The fish steers itself straight.',
  hints: ['Watch the fin. It should bend and throw the water back, not sideways.', 'It stays straight like a board? Softer. It folds flat? Stiffer.', 'Sneaking: fin at 2 or 3. Sprinting beats much faster: fin at 5 to 7.'],
  camera: { from: [0.16, -1.05, 0.95], look: [0.16, 0, 0.05], follow: 'view' },
  mat: { size: [END - NET + 0.9, 1] },
  controls: {
    fin: { type: 'slider', label: 'Fin: soft to stiff', min: 1, max: 10, step: 0.5, value: 9, keys: ['ArrowLeft', 'ArrowRight'] },
    sprint: { type: 'toggle', label: 'Sprint', key: 'Space' },
  },
  mjcf: bench(`<worldbody>
    <body name="view" mocap="true"/>
    <body pos="${(END + NET) / 2} 0 0"><geom type="box" size="${(END - NET) / 2 + 0.4} ${WIDE + 0.05} .004" pos=".07 0 .004" ${show} material="sky"/></body>
    ${banks()}
    ${REACHES.filter((r) => !r.pike).map(({ from, to, wide }) => `<geom type="box" size="${(to - from) / 2} ${wide} .0045" pos="${(from + to) / 2} 0 .0045" ${show} material="shell"/>`).join('')}
    ${Array.from({ length: 12 }, (_, i) => `<geom type="capsule" size=".004" fromto="${NET - 0.1} ${-0.33 + i * 0.06} .01 ${NET - 0.1} ${-0.33 + i * 0.06} .15" ${show} material="steel"/>`).join('')}
    ${REACHES.filter((r) => r.pike).map(({ from, to }, i) => `<body name="pike${i}" mocap="true" pos="${(from + to) / 2} .26 .07">
      <geom type="ellipsoid" size=".17 .042 .042" ${show} material="graphite"/><geom type="ellipsoid" size=".07 .035 .026" pos="-.15 0 -.006" ${show} material="graphite"/>
      <geom type="ellipsoid" size=".035 .004 .05" pos=".18 0 0" ${show} material="iron"/><geom type="ellipsoid" size=".035 .004 .03" pos=".08 0 .042" euler="0 25 0" ${show} material="iron"/>
    </body>`).join('')}
  </worldbody>${fishBody(0)}`),
  start({ sim, controls, viz, hud, rng, tell, fail, sfx }) {
    const fish = sim.body('fish'), x = sim.joint('x'), y = sim.joint('y'), yaw = sim.joint('yaw'), tail = sim.actuator('tail'), fin = sim.joint('fin');
    const water = new Water(sim), face = viz.face(fish, v(0.07, -0.034, 0.012), 0.034), view = sim.body('view'), eye = v(0, 0, 0);
    const zone = viz.zone('disc', v(0.17, 0, 0.012), v(END, 0, 0.022));
    const pikes = REACHES.filter((r) => r.pike).map((r, i) => {
      const body = sim.body(`pike${i}`), eyes = viz.face(body, v(-0.13, -0.036, 0.012), 0.036);
      eyes.visible = false;
      return { ...r, body, eyes, at: body.pos.clone(), label: viz.label('zzz', 'signal') };
    });
    const push = viz.arrow('force', { scale: 0.06, width: 0.009 });
    const bend = hud.gauge({ label: 'Fin bends', unit: '°', min: 0, max: 60, digits: 0, color: 'signal' });
    const speed = hud.plot({ label: 'Speed', unit: 'cm/s', min: 0, max: 100, seconds: 6, lines: [{ label: 'Swims', color: 'velocity' }, { label: 'River', color: 'signal' }] });
    const bits = new Dots(BITS, 0xffffff, 0.006), drift = Array.from({ length: BITS }, () => ({ x: rng.range(-VIEW, VIEW), y: rng.range(-1, 1), z: rng.range(0.012, 0.03) }));
    viz.add(bits.mesh);
    const wake = v(0, 0, 0);
    let beat = 0, tense: number = controls.fin.value, phase = 0, turned = 0, swims = 0, river = POOL, most = 0, bent = 0, noise = 0, best = 0, awake = -1, puff = 0, back = 0, quiet = 0, over = false, painted = 0;
    const passed = REACHES.map(() => ({ way: 0, stiff: 0, bend: 0 })); // sums over the way made in each reach: what really got it through
    const soft = new Color(0xf7c3c0), stiff = new Color(0x8f2f4f), mix = new Color();
    return {
      x: () => fish.pos.x, bent: () => bent,
      step(dt) {
        const { sprint } = controls;
        beat = towards(beat, over && awake < 0 ? 0.8 : sprint.value ? SPRINT : SNEAK, 8 * dt);
        tense = towards(tense, controls.fin.value, 15 * dt); // tensing takes a moment: a folded fin that turns stiff at once would fly off
        sim.model.jnt_stiffness[fin.id] = FIN * tense ** 2;
        river = riverAt(fish.pos.x);
        water.current = -river;
        phase += 2 * Math.PI * beat * dt;
        // The fish bends its tail a little to one side to keep straight and in the middle.
        turned += (yaw.pos + 1.5 * y.pos - turned) * Math.min(1, dt / 0.5);
        tail.ctrl = Math.max(-0.25, Math.min(0.25, 0.7 * turned)) + SWING * Math.sin(phase);
        water.push();
        if (fish.pos.x < NET + 0.2) x.push(-60 * (fish.pos.x - NET - 0.2) - 6 * x.vel); // the net
        if (over && awake < 0) x.push(-6 * (x.vel - (END - fish.pos.x))); // it rests in its pool

        // The largest bend of the last strokes.
        most = Math.max(most * (1 - dt / 0.5), Math.abs(fin.pos));
        bent += (most - bent) * Math.min(1, dt / 0.15);
        swims += (fish.vel.x + river - swims) * Math.min(1, dt / 0.35);
        speed.push(Math.max(0, 100 * swims), 100 * river);
        for (const b of drift) {
          b.x -= riverAt(b.x) * dt;
          if (b.x < fish.pos.x - VIEW) b.x += 2 * VIEW;
          else if (b.x > fish.pos.x + VIEW) b.x -= 2 * VIEW;
        }
        // The wake: water leaves against the force that it puts on the fin.
        if ((puff -= dt) <= 0 && water.onFin.length() > 0.5) {
          puff = 0.05;
          viz.puff(water.fin, wake.copy(water.onFin).multiplyScalar(-0.35).clampLength(0, 1.6), { size: 0.014, spread: 0.03 });
        }

        const follow = Math.min(1, dt / 0.25);
        eye.x += (Math.max(-0.1, Math.min(END - 0.1, fish.pos.x)) - eye.x) * follow;
        view.place(eye);
        if (awake >= 0) { // it darts out of its hollow
          const pike = pikes[awake];
          pike.at.lerp(wake.copy(fish.pos).add(SNAP), Math.min(1, dt / 0.12));
          pike.body.place(pike.at);
        }
        if (over) return;

        let near = -1;
        for (let i = 0; i < pikes.length; i++) if (fish.pos.x > pikes[i].from - 0.02 && fish.pos.x < pikes[i].to + 0.02) near = i;
        noise = near >= 0 && beat > SNEAK + 1 ? noise + dt : Math.max(0, noise - dt);
        if (noise > HEARD) {
          over = true;
          awake = near;
          sfx('whoosh');
          return fail('Quick beats woke the pike. Beat slowly past it, with a fin that suits slow beats.');
        }
        const gained = Math.max(0, fish.pos.x - best);
        best += gained;
        for (let i = 0; i < REACHES.length; i++) if (best > REACHES[i].from && best < REACHES[i].to) {
          passed[i].way += gained;
          passed[i].stiff += tense ** 2 * gained;
          passed[i].bend += bent * gained;
        }
        // Losing against the river: say what the fin does wrong.
        quiet -= dt;
        back = river > POOL + 0.08 && fish.vel.x < 0.03 ? back + dt : Math.max(0, back - 2 * dt);
        if (back > 1.2 && quiet <= 0) {
          quiet = 5;
          back = 0;
          const degrees = bent * DEG, quick = beat > SNEAK + 1;
          // No fin takes slow beats through more than the hollows.
          tell(!quick && river > HOLLOW + 0.04 ? 'Slow beats are too weak for the rapids. Sprint.'
            : degrees < (quick ? 34 : 27) ? 'The fin stays straight like a board, so it throws the water sideways. Make it softer.'
              : 'The fin folds flat and lets the water slip past. Make it stiffer.');
        }
        if (fish.pos.x > END - 0.12) {
          over = true;
          zone.fill = 1;
          viz.pop('Home!', zone.pos, 'goal');
        }
      },
      progress: () => (over && awake < 0 ? 1 : 0.98 * Math.max(0, best / END)),
      frame() {
        for (let i = 0; i < BITS; i++) {
          const b = drift[i];
          let wide = WIDE;
          for (const r of REACHES) if (b.x > r.from && b.x < r.to) wide = r.wide;
          bits.set(i, b.x, b.y * (wide - 0.015), b.z);
        }
        push.visible = water.onFin.length() > 0.1;
        push.set(water.fin, water.onFin);
        bend.set(bent * DEG);
        if (painted !== controls.fin.value) { // a stiffer fin is darker
          painted = controls.fin.value;
          const color = mix.lerpColors(soft, stiff, (painted - 1) / 9).getHex();
          for (const part of FIN_PARTS) viz.tint(part, color);
        }
        for (let i = 0; i < pikes.length; i++) {
          const pike = pikes[i];
          pike.eyes.visible = awake === i || noise > 0.1;
          pike.eyes.mood = 'worried';
          pike.label.text = pike.eyes.visible ? '!' : 'zzz';
          pike.label.at(pike.at, 0.08);
        }
        face.mood = awake >= 0 ? 'dizzy' : over ? 'happy' : back > 0.6 || noise > 0 ? 'worried' : 'calm';
      },
      live(n) {
        n.k = FIN * tense ** 2;
        n.b = bent;
        n.T = n.k * n.b;
        n.f = beat;
        const [slow, quick] = passed;
        n.sneak = (slow.bend * DEG) / Math.max(slow.way, 1e-6);
        n.soft = slow.stiff / Math.max(slow.way, 1e-6);
        n.sprint = (quick.bend * DEG) / Math.max(quick.way, 1e-6);
        n.hard = quick.stiff / Math.max(quick.way, 1e-6);
      },
    };
  },
  *solution(s) {
    const { run } = s;
    s.say('A stiff fin at slow beats is a board: it throws the water sideways.');
    yield s.until(() => run.x() > 0.3 || s.sim.time > 4);
    yield s.wait(1);
    s.say('Softer. Now it bends and throws the water back.');
    yield s.set('fin', 2.5, 1);
    yield s.until(() => run.x() > 0.86);
    s.say('Rapids: quick beats would fold this soft fin flat. Tense it.');
    yield s.set('sprint', true);
    yield s.set('fin', 6, 0.6);
    yield s.until(() => run.x() > 1.45);
    s.say('Slow again before the second pike, and soft again.');
    yield s.set('sprint', false);
    yield s.set('fin', 2.5, 0.6);
    yield s.until(() => run.x() > END - 0.14);
    yield s.wait(1);
  },
});
