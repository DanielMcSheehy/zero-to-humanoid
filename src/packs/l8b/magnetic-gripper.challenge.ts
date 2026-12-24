import { bench, defineChallenge, v } from '@kit';
import { CLASSES, Crane, crane, craneMotors, Load, planar } from './l8b-stick-parts.ts';

/** Three stacks of three sheets. Half sizes in metres, `cover` is the cardboard on the top sheet. */
const STACKS = [
  { name: 'thick', w: 0.125, d: 0.12, t: 0.012, kg: 1.8, cover: 0, text: 'Thick sheets.' },
  { name: 'thin', w: 0.095, d: 0.09, t: 0.007, kg: 0.57, cover: 0, text: 'Thin sheets: the field now reaches through the first one.' },
  { name: 'covered', w: 0.095, d: 0.09, t: 0.007, kg: 0.57, cover: 0.012, text: 'Same sheets, but cardboard keeps the magnet 12 mm away.' },
] as const;
const SHEETS = 3;
const FULL = 300; // N at 10 A on very thick steel that touches the magnet
const FADE = 100; // 1/m: the pull falls to a third every 11 mm
const POLE = 0.07, SPOTS = [-0.8, -0.4, 0, 0.4, 0.8].map((k) => k * POLE);
const HOME = -0.24, BAY = 0.24, TOP = 0.13;

export default defineChallenge({
  hook: 'Grabs steel instantly. Sometimes more steel than you want.',
  goal: 'Bring exactly one steel sheet from each stack to the green bay.',
  why: 'Robots in car plants feed presses this way. Two sheets at once can wreck the press. Aluminium does not stick at all.',
  simplified: 'The pull grows with current squared and fades quickly with distance. Real fields also bend and saturate.',
  hints: ['Full current also pulls the second sheet through the first.', 'Watch both gauges: first sheet above 1, second sheet below 1.', 'About 4 A for thick sheets, 2.3 A for thin ones, 4.4 A through cardboard.'],
  camera: { from: [0, -1.12, 0.52], look: [0, 0, 0.16] },
  mat: { size: [0.88, 0.5] },
  controls: {
    tool: { type: 'handle', label: 'Move the magnet', at: [-0.02, 0, 0.24 + TOP], x: [-0.36, 0.34], z: [0.02 + TOP, 0.32 + TOP], geoms: ['pole', 'coil'] },
    current: { type: 'slider', label: 'Current', min: 0.5, max: 10, value: 10, step: 0.1, unit: 'A', keys: ['ArrowLeft', 'ArrowRight'] },
    on: { type: 'toggle', label: 'Magnet', key: 'Space' },
  },
  mjcf: bench(`${CLASSES}<worldbody>
    ${crane(-0.02, 0.24, `<geom name="pole" class="tool" type="box" size="${POLE} .06 .012" pos="0 0 .012" mass="1.5" material="iron"/>
      <geom name="coil" class="tool" type="cylinder" size=".052 .024" pos="0 0 .048" mass="1.5" material="brass"/>
      <geom class="ghost" type="cylinder" size=".062 .01" pos="0 0 .08" material="shell"/>
      <geom class="ghost" type="cylinder" size=".015 .3" pos="0 0 .38" material="steel"/>`)}
    <geom type="box" size=".01 .12 .05" pos="0 0 .05" material="graphite"/>
    <geom type="box" size=".145 .13 .006" pos="${HOME} 0 .006" material="wood"/>
    <geom type="box" size=".16 .13 .006" pos="${BAY} 0 .006" material="mint"/>
    ${STACKS.flatMap(({ name, w, d, t, kg, cover }, s) => Array.from({ length: SHEETS }, (_, i) => `<body name="${name}_${i}" pos="${8 + s * 2 + i * 0.4} 0 ${t / 2}">${planar(`${name}_${i}`)}
      <geom type="box" size="${w} ${d} ${t / 2 - 0.0004}" mass="${kg}" material="${i % 2 ? 'graphite' : 'steel'}" solref=".005 1"/>
      ${cover && i === 0 ? `<geom type="box" size="${w} ${d} ${cover / 2}" pos="0 0 ${(t + cover) / 2}" mass=".03" material="card" solref=".005 1"/>` : ''}</body>`)).join('')}
  </worldbody><actuator>${craneMotors()}</actuator>`, { memory: '16M' }),

  start({ sim, controls, viz, hud, tell, sfx }) {
    const arm = new Crane(sim, 9, 0.7, 6);
    const stacks = STACKS.map((s) => ({ ...s, sheets: Array.from({ length: SHEETS }, (_, i) => ({ load: new Load(sim, `${s.name}_${i}`), pull: 0 })) }));
    const face = viz.face(arm.body, v(0, -0.054, 0.05), 0.036);
    const zone = viz.zone('box', v(0.15, 0.125, 0.045), v(BAY, 0, 0.058));
    const first = hud.gauge({ label: '1st sheet', unit: '× weight', min: 0, max: 4, digits: 1, color: 'force', goal: [1.2, 4] });
    const second = hud.gauge({ label: '2nd sheet', unit: '× weight', min: 0, max: 4, digits: 1, color: 'danger', goal: [0, 1] });
    const arrows = (['force', 'danger'] as const).map((color) => viz.arrow(color, { scale: 0.0006 }));
    const from = v(0, 0, 0), vec = v(0, 0, 0);
    let turn = 0, still = 0, two = false, met = false, amps = 0;
    const used = STACKS.map(() => 0); // A, while a sheet was up
    const bring = () => {
      still = 0;
      two = met = false;
      if (turn === stacks.length) return;
      const { sheets, t, text } = stacks[turn];
      for (let i = 0; i < SHEETS; i++) sheets[i].load.place(HOME, 0.0125 + t * (SHEETS - i - 0.5));
      if (turn > 0) tell(text);
    };
    bring();

    return {
      turn: () => turn,
      step(dt) {
        const knob = controls.tool.value;
        arm.step(knob.x, knob.z - TOP, dt);
        if (turn === stacks.length) return;
        const { sheets, w, t, kg, cover } = stacks[turn], { x, z } = arm.body.pos;
        amps = controls.on.value ? controls.current.value : 0;
        const field = (FULL / SPOTS.length) * (amps / 10) ** 2;

        let out = 0, inBay = 0, lifted = 0, moving = false;
        for (const sheet of sheets) {
          const { load } = sheet, { pos } = load.body;
          sheet.pull = 0;
          for (const dx of SPOTS) {
            load.find(x + dx, z);
            const gap = Math.max(0, load.lz - t / 2);
            if (field === 0 || load.lz < 0 || Math.abs(load.lx) > w) continue;
            // What the steel between depth `gap` and `gap + t` catches of the fading field.
            const pull = field * (Math.exp(-FADE * gap) - Math.exp(-FADE * (gap + t)));
            load.pull(arm.body, x + dx, z, pull);
            sheet.pull += pull;
          }
          if (load.speed > 0.03) moving = true;
          if (pos.z > 0.1) lifted++;
          if (pos.x > HOME + 0.12) out++;
          if (zone.contains(pos) && Math.abs(load.turn) < 0.1 && sheet.pull < 0.5 * kg * 9.81) inBay++;
        }
        if (lifted === 1 && amps > 0) used[turn] = amps;
        if (lifted > 1 && !two) { two = true; tell('Two sheets at once! The field reaches through the first one.'); sfx('thud', 0.5); }
        if (lifted === 0) two = false;
        // The magnet lay on the stack and went up alone.
        const above = z - sheets[0].load.body.pos.z - t / 2 - cover;
        if (lifted > 0 || field === 0) met = false;
        else if (out === 0 && above < 0.004 && Math.abs(x - HOME) < w) met = true;
        else if (met && above > 0.03) { met = false; tell('Too weak: it pulls less than the sheet weighs. More current.'); }
        still = !moving && lifted === 0 && out > 0 ? still + dt : 0;
        if (still < 0.4) return;
        if (out === 1 && inBay === 1) {
          viz.pop('Just one!', zone.pos, 'goal');
          sfx('ding');
          for (let i = 0; i < SHEETS; i++) sheets[i].load.place(8 + turn * 2 + i * 0.4, t / 2);
          turn++;
          bring();
        } else if (still > 1.2 && field === 0) {
          tell(out > 1 ? 'More than one sheet: the press would jam. A new stack.' : 'It must lie flat in the green bay. A new stack.');
          bring();
        }
      },
      progress: () => turn / stacks.length,
      live(n) {
        const now = turn < stacks.length ? stacks[turn] : undefined;
        n.I = now ? amps : 0;
        n.F_1 = now ? now.sheets[0].pull : 0;
        n.F_2 = now ? now.sheets[1].pull : 0;
        n.k = n.I > 0 ? n.F_1 / n.I ** 2 : 0;
        n.weight = now ? 9.81 * now.kg : 0;
        [n.thick, n.thin, n.covered] = used;
      },
      frame() {
        const now = turn < stacks.length ? stacks[turn] : undefined;
        face.mood = !now ? 'happy' : two ? 'worried' : 'calm';
        const lit = controls.on.value ? controls.current.value / 10 : 0;
        viz.tint('coil', lit ? 0x00a896 : 0xc9a86a, lit * 0.8);
        first.set(now ? now.sheets[0].pull / (now.kg * 9.81) : 0);
        second.set(now ? now.sheets[1].pull / (now.kg * 9.81) : 0);
        for (let i = 0; i < 2; i++) {
          const sheet = now?.sheets[i];
          arrows[i].visible = false;
          if (sheet && sheet.pull > 0.8) arrows[i].set(from.set(sheet.load.body.pos.x + (i ? 0.11 : -0.09), -0.13, sheet.load.body.pos.z), vec.set(0, 0, sheet.pull));
        }
      },
    };
  },

  *solution(s) {
    const grab = function* (height: number) {
      yield s.set('tool', [HOME, 0, 0.2 + TOP], 1);
      yield s.set('tool', [HOME, 0, height + 0.012 + TOP], 0.7);
      yield s.set('on', true);
      yield s.wait(0.4);
      yield s.set('tool', [HOME, 0, 0.22 + TOP], 1.1);
      yield s.wait(0.3);
    };
    const put = function* (thick: number) {
      const turn = s.run.turn();
      yield s.set('tool', [BAY, 0, 0.22 + TOP], 1.6);
      yield s.set('tool', [BAY, 0, thick + 0.016 + TOP], 1);
      yield s.wait(0.3);
      yield s.set('on', false);
      yield s.set('tool', [BAY, 0, 0.2 + TOP], 0.7);
      yield s.until(() => s.run.turn() > turn);
    };
    s.say('Full current: the field also holds the second sheet.');
    yield* grab(0.036);
    yield s.wait(0.6);
    s.say('Less current: the second sheet lets go, the first one stays.');
    yield s.set('tool', [HOME, 0, 0.09 + TOP], 0.8);
    yield s.set('current', 4, 0.8);
    yield s.wait(0.5);
    yield s.set('tool', [HOME, 0, 0.22 + TOP], 0.8);
    yield* put(0.012);
    s.say('Thin sheets block less of the field, so use much less.');
    yield s.set('current', 2.3, 0.6);
    yield* grab(0.021);
    yield* put(0.007);
    s.say('Cardboard adds distance. Distance costs a lot of pull.');
    yield s.set('current', 4.4, 0.6);
    yield* grab(0.033);
    yield* put(0.019);
    yield s.wait(1);
  },
});
