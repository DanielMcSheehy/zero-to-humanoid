import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { CLASSES, Crane, crane, craneMotors, Load, planar } from './l8b-stick-parts.ts';

/** Half sizes in metres. The top is flat and airtight for `smooth` to both sides of `spot`. Every try mirrors `spot` and `hole` by chance. */
const LOADS = [
  { name: 'tile', kg: 10, w: 0.16, h: 0.03, spot: 0, smooth: 0.16, hole: 0.04, material: 'sky', text: 'Smooth tile with a hole, 10 kg.' },
  { name: 'crate', kg: 1.2, w: 0.14, h: 0.06, spot: 0.03, smooth: 0.036, hole: Infinity, material: 'card', text: 'Ribbed crate, 1.2 kg. Only the light spot is flat.' },
  { name: 'slab', kg: 17, w: 0.18, h: 0.045, spot: 0, smooth: 0.18, hole: Infinity, material: 'stone', text: 'Stone slab, 17 kg: close to the limit. No jerks.' },
] as const;
const CUPS = { small: 0.022, big: 0.05 } as const; // lip radius
const HOLE = 0.013;
const VACUUM = 30; // kPa below the air outside
const HOME = -0.29, BAY = 0.29, LIPS = 12;
const LIFT = 0.07; // how far the cup that is not used is pulled up
const SCALE = 0.0009; // m per N
const TOP = 0.23; // from the cup's face to the yellow knob

const area = (r: number) => Math.PI * r * r;
const cup = (name: keyof typeof CUPS) => {
  const r = CUPS[name];
  return `<body name="${name}" gravcomp="1"><joint name="${name}" type="slide" axis="0 0 1" range="0 ${LIFT}" solreflimit=".004 1"/>
    <geom class="ghost" type="cylinder" size="${r * 0.35} .045" pos="0 0 .062" material="steel"/>
    <geom class="ghost" type="cylinder" size="${r * 0.72} .006" pos="0 0 .022" material="rubber"/>
    <geom class="ghost" type="cylinder" size="${r * 0.97} .006" pos="0 0 .012" material="rubber"/><site name="${name}"/>
    ${Array.from({ length: LIPS }, (_, i) => {
      const a = (2 * Math.PI * (i + 0.5)) / LIPS;
      return `<geom name="${name}_${i}" class="tool" type="sphere" size=".007" mass=".04" pos="${(r - 0.003) * Math.cos(a)} ${(r - 0.003) * Math.sin(a)} .007" material="rubber"/>`;
    }).join('')}</body>`;
};
const RIBS = [-0.129, -0.097, -0.065, -0.033, 0.093, 0.125];
/** Parts that `start` may mirror. */
const MARKS = ['hole', 'spot', ...RIBS.map((_, i) => `rib_${i}`)];
const ribs = (h: number, spot: number, smooth: number) => RIBS.map((x, i) => `<geom name="rib_${i}" type="box" size=".008 .1 .004" pos="${x} 0 ${h + 0.002}" mass=".001" material="wood"/>`).join('')
  + `<geom name="spot" class="ghost" type="box" size="${smooth} .1 .0005" pos="${spot} 0 ${h}" material="shell"/>`;

export default defineChallenge({
  hook: 'No fingers. The air around you does the lifting.',
  goal: 'Carry all three loads over the fence into the green bay.',
  why: 'Most warehouse robots pick with suction. They look for a flat, smooth, airtight spot near the middle.',
  simplified: 'Pressure times cup area gives the pull. Leaks follow a simple rule, no airflow is simulated.',
  hints: ['The whole lip must lie on a flat, smooth top. A red lip leaks.', 'A big cup holds more. A small cup fits on small flat spots.', 'Big cup beside the hole, small cup on the light spot, big cup in the middle of the slab.'],
  camera: { from: [0, -1.4, 0.6], look: [0, 0, 0.2] },
  mat: { size: [1.04, 0.5] },
  controls: {
    tool: { type: 'handle', label: 'Move the cup', at: [-0.05, 0, 0.3 + TOP], x: [-0.46, 0.42], z: [0.04 + TOP, 0.4 + TOP], geoms: ['housing'] },
    cup: { type: 'choice', label: 'Cup', options: { small: 'Small', big: 'Big' }, value: 'small' },
    vacuum: { type: 'toggle', label: 'Vacuum', key: 'Space' },
  },
  mjcf: bench(`${CLASSES}<worldbody>
    ${crane(-0.05, 0.3, `<geom name="housing" class="tool" type="cylinder" size=".062 .045" pos="0 0 .135" mass="3" material="shell"/>
      <geom class="ghost" type="cylinder" size=".016 .3" pos="0 0 .47" material="steel"/>${cup('small')}${cup('big')}`)}
    <geom name="fence" type="box" size=".012 .13 .06" pos="0 0 .06" material="graphite"/>
    <geom type="box" size=".22 .13 .006" pos="${BAY} 0 .006" material="mint"/>
    <geom type="box" size=".22 .13 .006" pos="${HOME} 0 .006" material="graphite"/>
    ${LOADS.map(({ name, kg, w, h, spot, smooth, hole, material }, i) => `<body name="${name}" pos="${8 + i} 0 ${h}">${planar(name)}
      <geom type="box" size="${w} .11 ${h}" mass="${kg}" material="${material}"/>${name === 'crate' ? ribs(h, spot, smooth) : name === 'tile' ? `<geom name="hole" class="ghost" type="cylinder" size="${HOLE} .0006" pos="${hole} 0 ${h}" material="graphite"/>` : ''}</body>`).join('')}
  </worldbody><actuator>${craneMotors()}
    ${Object.keys(CUPS).map((name) => `<position name="${name}" joint="${name}" kp="20000" dampratio="1"/>`).join('')}</actuator>`),

  start({ sim, controls, viz, hud, rng, tell, sfx }) {
    const side = rng.next() < 0.5 ? -1 : 1;
    for (const name of MARKS) sim.model.geom_pos[3 * sim.geom(name).id] *= side;
    const arm = new Crane(sim), fence = sim.geom('fence'), loads = LOADS.map((l) => ({ ...l, spot: side * l.spot, hole: side * l.hole, load: new Load(sim, l.name) }));
    const cups = (['small', 'big'] as const).map((name) => ({ name, r: CUPS[name], body: sim.body(name), site: sim.site(name), motor: sim.actuator(name) }));
    const face = viz.face(arm.body, v(0, -0.064, 0.14), 0.04);
    const zone = viz.zone('box', v(0.21, 0.13, 0.07), v(BAY, 0, 0.082));
    const pull = viz.arrow('force', { scale: SCALE, unit: 'N holds' }), weight = viz.arrow('force', { scale: SCALE, unit: 'N weight' });
    const pressure = hud.gauge({ label: 'Vacuum', unit: 'kPa', min: 0, max: VACUUM, color: 'pressure', goal: [27, VACUUM] });
    const used = hud.gauge({ label: 'Cup load', unit: '% of limit', min: 0, max: 100, color: 'force' });
    const from = v(0, 0, 0), arrow = v(0, 0, 0);
    const lipAt = Array.from({ length: LIPS }, (_, i) => Math.cos((2 * Math.PI * (i + 0.5)) / LIPS));
    const open = Array.from({ length: LIPS }, () => false);
    let turn = 0, kPa = 0, share = 0, still = 0, leaking = 0, lost = 0, near = false, holding = false, torn = false;
    const bring = () => {
      if (turn === loads.length) return;
      const { load, h, text } = loads[turn];
      load.place(HOME, h + 0.013);
      tell(text);
      still = 0;
    };
    bring();

    return {
      turn: () => turn,
      holding: () => holding,
      /** A good place for the cup, from the middle of the load. */
      best: () => (turn === 0 ? -side * 0.03 : turn === 1 ? side * 0.03 : 0),
      step(dt) {
        const knob = controls.tool.value;
        arm.step(knob.x, knob.z - TOP, dt);
        controls.cup.enabled = !holding;
        const big = controls.cup.value === 'big', on = controls.vacuum.value, active = cups[big ? 1 : 0];
        for (const c of cups) c.motor.ctrl = c === active ? 0 : LIFT;
        if (turn === loads.length) return;

        const { load, kg, w, h, spot, smooth, hole } = loads[turn], { x, z } = active.site.pos, off = load.find(x, z).lx;
        const holed = Math.abs(off - hole) < active.r + HOLE; // the cup is over the hole
        let sealed = 0;
        near = Math.abs(off) < w && Math.abs(load.lz - h) < 0.02;
        for (let i = 0; i < LIPS; i++) {
          load.find(x + active.r * lipAt[i], z);
          open[i] = holed || Math.abs(load.lx - spot) > smooth || Math.abs(load.lz - h) > 0.0025;
          if (!open[i]) sealed++;
        }
        const leak = 1 - sealed / LIPS, goal = on ? VACUUM / (1 + 80 * leak) : 0;
        kPa += (goal - kPa) * Math.min(1, dt / 0.08);
        const limit = kPa * 1000 * area(active.r);
        if (sealed > 0) load.pull(active.body, x, z, limit);
        share = sealed > 0 && limit > 1 ? Math.max(0, 1 - sim.contactForce(active.body, load.body) / limit) : 0;

        const was = holding, { pos } = load.body;
        holding = sealed === LIPS && kPa > 0.8 * VACUUM;
        if (was && !holding && on) {
          lost++;
          tell(VACUUM * 1000 * area(active.r) < 9.81 * kg ? 'Torn off: this small cup pulls less than the load weighs.' : sim.touching(load.body, fence) ? 'Torn off: it hit the fence. Lift it higher.' : Math.abs(off) > 0.045 ? 'Torn off: the load tipped over. Grab it closer to the middle.' : 'Torn off: a jerk pulls on top of the weight. Move more gently.');
          torn = true;
          sfx('whoosh');
        }
        if (holding || !on) torn = false; // until then the reason above stands
        const leaked = leaking;
        leaking = on && !holding && !torn && sim.touching(active.body, load.body) ? leaking + dt : 0;
        if (leaked < 0.35 && (leaking >= 0.35 || (leaked > 0.08 && leaking === 0 && on && !holding))) tell(holed ? 'Air comes in through the hole under the cup.' : 'Air leaks in: part of the lip is not on a flat spot.');

        const resting = load.speed < 0.02 && !holding;
        still = resting ? still + dt : 0;
        if (zone.contains(pos) && still > 0.4 && Math.abs(load.turn) < 0.05) {
          viz.pop('Safe!', pos, 'goal');
          sfx('ding');
          load.place(8 + turn, h);
          turn++;
          bring();
        } else if (still > 1.2 && (Math.abs(pos.x - HOME) > 0.05 || Math.abs(load.turn) > 0.1)) {
          bring();
          tell('Dropped outside the bay. Here it is again.');
        }
      },
      progress: () => turn / loads.length,
      live(n) {
        n.p = kPa * 1000;
        n.A = area(cups[controls.cup.value === 'big' ? 1 : 0].r);
        n.F = n.p * n.A;
        n.weight = turn < loads.length ? 9.81 * loads[turn].kg : 0;
        n.big = VACUUM * 1000 * area(CUPS.big);
        n.small = VACUUM * 1000 * area(CUPS.small);
        n.lost = lost;
      },
      frame() {
        face.mood = turn === loads.length ? 'happy' : share > 0.85 ? 'worried' : holding ? 'happy' : 'calm';
        const active = cups[controls.cup.value === 'big' ? 1 : 0], on = controls.vacuum.value;
        for (const c of cups) for (let i = 0; i < LIPS; i++) {
          const lit = on && near && c === active;
          viz.tint(`${c.name}_${i}`, lit ? (open[i] ? QUANTITY.danger : QUANTITY.goal) : 0x23283a, lit ? 0.5 : 0);
        }
        pressure.set(kPa);
        used.set(100 * share);
        pull.visible = weight.visible = false;
        if (turn === loads.length) return;
        const { load, kg, w } = loads[turn], { pos } = load.body;
        weight.set(from.set(pos.x + w * 0.75, -0.13, pos.z), arrow.set(0, 0, -9.81 * kg));
        if (near && kPa > 2) pull.set(from.set(active.site.pos.x - 0.09, -0.13, active.site.pos.z), arrow.set(0, 0, kPa * 1000 * area(active.r)));
      },
    };
  },

  *solution(s) {
    const pick = function* (top: number, slow = 1) {
      const x = HOME + s.run.best();
      yield s.set('tool', [x, 0, 0.35 + TOP], 0.9);
      yield s.set('tool', [x, 0, top + TOP - 0.004], 0.8);
      yield s.set('vacuum', true);
      yield s.wait(0.5);
      yield s.set('tool', [x, 0, 0.36 + TOP], 1.1 * slow);
    };
    const put = function* (top: number, slow = 1) {
      const turn = s.run.turn();
      yield s.set('tool', [BAY, 0, 0.36 + TOP], 1.4 * slow);
      yield s.wait(0.2);
      yield s.set('tool', [BAY, 0, top + TOP], 1.1 * slow);
      yield s.wait(0.4);
      yield s.set('vacuum', false);
      yield s.until(() => s.run.turn() > turn);
    };
    s.say('Beside the hole. But the small cup is too weak for 10 kg: little area, little force.');
    yield* pick(0.072);
    yield s.set('vacuum', false);
    yield s.set('cup', 'big');
    s.say('Same vacuum, five times the area: it holds.');
    yield* pick(0.072);
    yield* put(0.075);
    s.say('Ribs let air in. The small cup fits on the flat spot.');
    yield s.set('tool', [HOME, 0, 0.35 + TOP], 0.9);
    yield s.set('cup', 'small');
    yield* pick(0.132);
    yield* put(0.135);
    s.say('Heavy slab: big cup, in the middle, without jerks.');
    yield s.set('cup', 'big');
    yield* pick(0.102, 1.6);
    yield* put(0.105, 1.6);
  },
});
