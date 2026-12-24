import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { CLASSES, Crane, crane, craneMotors, Load, planar } from './l8b-stick-parts.ts';

const CELLS = 12, PITCH = 0.036; // rows of holes in the foam, metres apart
const VACUUM = 30e3, AREA = 4e-4; // Pa with every hole closed, m² of holes in a row
const PULL = VACUUM * AREA; // N per closed row at full vacuum
const REST = 0.05; // how far the foam sticks out below its housing
const LINE = 0.2; // height that every box must reach
const CRUSH = 120; // N
const TOP = 0.17; // from the foam's face to the yellow knob

const SPRING = 6, STUCK = 150; // N s/m: a row that holds a box gives way slowly, so that the box does not start with a jerk

/** Boxes of each round: width in rows, height, mass, and the x of their middle. Every try mirrors the last two by chance. */
const box = (x: number, rows: number, h: number, kg: number, material: string) => ({ x, w: (rows * PITCH) / 2 - 0.0015, h: h / 2, kg, material });
const ROUNDS = [
  [box(-0.162, 3, 0.13, 1.2, 'card'), box(-0.072, 2, 0.145, 0.8, 'sky'), box(0.036, 4, 0.115, 1.5, 'rose'), box(0.162, 3, 0.135, 1.1, 'mint')],
  [box(0.17, 4, 0.15, 2.4, 'card')],
  [box(-0.224, 3, 0.115, 1.7, 'rose'), box(-0.116, 3, 0.143, 1.4, 'sky')],
];
const NEWS = ['', 'One heavy box. The open holes beside it waste the vacuum.', 'Two boxes, one lower than the other.'];
const xOf = (i: number) => (i - (CELLS - 1) / 2) * PITCH;
const AWAY = 8;

export default defineChallenge({
  hook: 'One foam pad, dozens of holes, any mix of boxes.',
  goal: 'Lift every box of each group above the green line.',
  why: 'Warehouse robots clear whole layers of mixed boxes with one foam pad. Zones without a box are shut off.',
  simplified: 'Each closed row of holes pulls with pressure times area. Each open row lowers the pressure by a simple rule.',
  hints: ['Press the foam down until it also touches the lowest box.', 'Red rows suck in plain air and weaken the rest. Use only the zone above the boxes.', 'All zones first. Then only the left or right half, and that half right above the boxes.'],
  camera: { from: [0, -1.3, 0.58], look: [0, 0, 0.22] },
  mat: { size: [0.86, 0.5] },
  controls: {
    pad: { type: 'handle', label: 'Move the pad', at: [0, 0, 0.3 + TOP], x: [-0.2, 0.2], z: [0.08 + TOP, 0.44 + TOP], geoms: ['housing'] },
    zone: { type: 'choice', label: 'Vacuum', options: { off: 'Off', left: 'Left', all: 'All', right: 'Right' }, value: 'off' },
  },
  mjcf: bench(`${CLASSES}<worldbody>
    ${crane(0, 0.3, `<geom name="housing" class="tool" type="box" size=".222 .085 .032" pos="0 0 ${REST + 0.032}" mass="3" material="shell"/>
      <geom class="ghost" type="cylinder" size=".018 .3" pos="0 0 .41" material="steel"/>
      ${Array.from({ length: CELLS }, (_, i) => `<body name="cell_${i}" pos="${xOf(i)} 0 0" gravcomp="1">
        <joint name="cell_${i}" type="slide" axis="0 0 1" range="0 ${REST - 0.005}" stiffness="250" damping="${SPRING}" armature=".05" solreflimit=".004 1"/>
        <geom class="tool" type="capsule" size=".006" fromto="0 -.07 .006 0 .07 .006" mass=".04" material="rubber"/>
        <geom name="foam_${i}" class="ghost" type="box" size="${PITCH / 2 - 0.001} .078 .027" pos="0 0 .028" material="stone"/></body>`).join('')}`)}
    <geom type="box" size=".34 .11 .006" pos="0 0 .006" material="graphite"/>
    ${ROUNDS.flatMap((boxes, r) => boxes.map(({ w, h, kg, material }, i) => `<body name="box_${r}_${i}" pos="${AWAY + r * 2 + i * 0.4} 0 ${h}">${planar(`box_${r}_${i}`)}
      <geom type="box" size="${w} .08 ${h}" mass="${kg}" friction=".2" priority="1" material="${material}"/>
      <geom class="ghost" type="box" size="${w * 0.22} .0805 ${h}" material="shell"/></body>`)).join('')}
  </worldbody><actuator>${craneMotors()}</actuator>`, { memory: '16M' }),

  start({ sim, controls, viz, hud, rng, tell, sfx, hold }) {
    const arm = new Crane(sim), motor = sim.actuator('tool_z');
    const cells = Array.from({ length: CELLS }, (_, i) => ({ body: sim.body(`cell_${i}`), dof: sim.model.jnt_dofadr[sim.joint(`cell_${i}`).id], geom: `foam_${i}`, state: 0 }));
    const side = rng.next() < 0.5 ? -1 : 1;
    const rounds = ROUNDS.map((boxes, r) => boxes.map((b, i) => ({ ...b, x: r ? side * b.x : b.x, load: new Load(sim, `box_${r}_${i}`), rows: 0, most: 0 })));
    const face = viz.face(arm.body, v(0, -0.086, REST + 0.034), 0.045);
    const lines = [viz.line('goal', { width: 0.005 }), viz.line('goal', { width: 0.005 })];
    const vacuum = hud.gauge({ label: 'Vacuum', unit: '%', min: 0, max: 100, color: 'pressure', goal: [65, 100] });
    const press = hud.gauge({ label: 'Pressing', unit: 'N', min: 0, max: CRUSH, color: 'force' });
    const a = v(0, 0, 0), b = v(0, 0, 0), up = v(0, 0, 0);
    const arrows = rounds[0].map(() => viz.arrow('force', { scale: 0.002 }));
    const steady = hold(1.2);
    let round = 0, share = 0, down = 0, crushed = 0, high = 0, lost = 0, told = false, flat = false, closed = 0, last = 0, kept = 0;
    const bring = () => {
      if (round === rounds.length) return;
      for (const { load, x, h } of rounds[round]) load.place(x, h + 0.013);
      if (round > 0) tell(NEWS[round]);
      lost = 0;
    };
    bring();

    return {
      round: () => round,
      side: () => side,
      step(dt) {
        const knob = controls.pad.value, zone = controls.zone.value;
        arm.step(knob.x, knob.z - TOP, dt);
        down += (Math.max(0, -motor.force) - down) * Math.min(1, dt / 0.05);
        crushed = down > CRUSH ? crushed + dt : 0;
        if (round === rounds.length) return;
        const boxes = rounds[round];
        if (crushed > 0.15 && !flat) {
          flat = true;
          tell('Crushed! The foam was already flat. Lift the pad for new boxes.');
          sfx('thud', 0.6);
        }
        if (flat && arm.body.pos.z > 0.22) {
          flat = false;
          bring();
        }
        let leaks = 0, used = 0, shut = 0;
        for (const one of boxes) one.rows = 0;
        for (let i = 0; i < CELLS; i++) {
          const cell = cells[i], { x, z } = cell.body.pos;
          const on = !flat && (zone === 'all' || (zone === 'left' && i < CELLS / 2) || (zone === 'right' && i >= CELLS / 2));
          cell.state = on ? 1 : 0;
          sim.model.dof_damping[cell.dof] = SPRING;
          if (!on) continue;
          used++;
          for (const one of boxes) {
            one.load.find(x, z);
            if (Math.abs(one.load.lx) > one.w || Math.abs(one.load.lz - one.h) > 0.003) continue;
            one.rows++;
            shut++;
            cell.state = 2;
            sim.model.dof_damping[cell.dof] = STUCK;
            one.load.pull(cell.body, x, z, PULL * share);
            break;
          }
          if (cell.state === 1) leaks++;
        }
        closed = shut;
        share += ((used ? 1 / (1 + 0.25 * leaks) : 0) - share) * Math.min(1, dt / 0.08);

        let above = true, bad = false, left = false, weak = false, torn = false, highest = 0;
        for (const one of boxes) {
          const { load, x, h, kg, rows } = one, most = (one.most = Math.max(one.most, rows * share)); // full rows, since the vacuum is on
          const { pos } = load.body;
          if (pos.z - h < LINE) above = false;
          if (rows === 0) { left = true; if (most > 0) weak = true; if (most * PULL > 12 * kg) torn = true; }
          highest = Math.max(highest, 2 * h);
          if (Math.abs(load.turn) > 0.3 || (rows === 0 && load.speed < 0.02 && Math.abs(pos.x - x) > 0.05)) bad = true;
        }
        if (zone === 'off') { told = false; for (const one of boxes) one.most = 0; }
        else if (!told && !flat && left && arm.body.pos.z > highest + 0.05) {
          told = true;
          tell(torn ? 'Torn off: that jerk was too much. Lift more gently.' : weak ? 'Too weak: open holes let air in, and the vacuum falls.' : 'A box stayed behind: no working foam touched it.');
          sfx('whoosh', 0.5);
        }
        lost = bad && !flat ? lost + dt : 0;
        if (lost > 0.8) return bring();
        high = steady(above);
        if (high < 1) return;
        for (const { load, h } of boxes) {
          viz.puff(load.body.pos, undefined, { count: 5 });
          load.place(AWAY + round * 2, h);
        }
        last = closed;
        kept = share * VACUUM;
        viz.pop('Lifted!', arm.body.pos, 'goal');
        sfx('ding');
        round++;
        told = true;
        bring();
      },
      progress: () => (round + (round < rounds.length ? high * 0.9 : 0)) / rounds.length,
      live(n) {
        n.n = round < rounds.length ? closed : 0;
        n.p = share * VACUUM;
        n.A = AREA;
        n.F = n.n * n.p * n.A;
        n.weight = 0;
        if (round < rounds.length) for (const { kg } of rounds[round]) n.weight += 9.81 * kg;
        n.closed = last;
        n.kept = kept;
      },
      frame() {
        face.mood = down > 0.75 * CRUSH ? 'worried' : high > 0 ? 'happy' : 'calm';
        for (const { geom, state } of cells) viz.tint(geom, state === 2 ? QUANTITY.goal : state ? QUANTITY.danger : 0x8d93a3, state ? 0.3 : 0);
        vacuum.set(100 * share);
        press.set(Math.min(CRUSH, down));
        lines[0].set(a.set(-0.42, -0.1, LINE), b.set(0.42, -0.1, LINE));
        lines[1].set(a.set(-0.42, 0.1, LINE), b.set(0.42, 0.1, LINE));
        const boxes = round < rounds.length ? rounds[round] : undefined;
        for (let i = 0; i < arrows.length; i++) {
          const one = boxes?.[i];
          arrows[i].visible = false;
          if (one?.rows) arrows[i].set(a.set(one.load.body.pos.x, -0.1, one.load.body.pos.z - one.h * 0.4), up.set(0, 0, one.rows * PULL * share));
        }
      },
    };
  },

  *solution(s) {
    const grip = function* (x: number, face: number, zone: 'left' | 'all' | 'right') {
      yield s.set('zone', 'off');
      yield s.set('pad', [x, 0, 0.3 + TOP], 0.8);
      yield s.set('pad', [x, 0, face + TOP], 0.8);
      yield s.wait(0.3);
      yield s.set('zone', zone);
      yield s.wait(0.5);
      yield s.set('pad', [x, 0, 0.42 + TOP], 1.4);
    };
    s.say('A light touch reaches only the tall boxes.');
    yield* grip(0, 0.14, 'all');
    yield s.wait(0.5);
    yield s.set('pad', [0, 0, 0.16 + TOP], 1);
    s.say('Press deeper: soft foam also reaches the lowest box.');
    yield* grip(0, 0.118, 'all');
    yield s.until(() => s.run.round() > 0);
    const side = s.run.side();
    s.say('One box: most holes would suck plain air. Use only the half above it.');
    yield* grip(side * 0.062, 0.153, side > 0 ? 'right' : 'left');
    yield s.until(() => s.run.round() > 1);
    s.say('Now the other half, pressed down to the lower box.');
    yield* grip(-side * 0.062, 0.119, side > 0 ? 'left' : 'right');
    yield s.wait(2.5);
  },
});
