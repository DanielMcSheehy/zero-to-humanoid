import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { CLASSES, Crane, crane, craneMotors, Load, planar } from './l8b-stick-parts.ts';

const HALF = 0.17, THIN = 0.012, KG = 2; // the glass: half height, half thickness
const HOME = -0.1, BAY = 0.27, FLOOR = 0.012, BACK = 0.13;
/** Where the glass is dusty, measured from its middle. */
const PANES = [
  { from: HALF, to: HALF, text: '' },
  { from: -HALF, to: 0, text: 'Dust on the lower half. Hairs cannot stick to dust.' },
  { from: 0, to: HALF, text: 'Now the upper half is dusty.' },
] as const;
const ROWS = [-0.055, -0.033, -0.011, 0.011, 0.033, 0.055]; // rows of hairs on the pad
const STRONG = 4.6; // N along the hairs per row, on clean glass
const DUSTY = 0.1; // share of that on dust
const PEEL = 0.8, REST = 0.6; // N away from the glass for every N along the hairs, and without any
const STIFF = 2200, STIFF_AWAY = 1500, DAMP = 18; // N/m and N s/m per row
const KNOB = -0.1; // the yellow knob is on the arm, left of the pad

export default defineChallenge({
  hook: 'Sticks like a gecko: no pump, no power, no switch.',
  goal: 'Hang all three panes on the pad and stand them in the green rack.',
  why: 'Geckos and climbing robots stick by pulling along tiny hairs, and let go by peeling. It works in space, too.',
  simplified: 'Six rows of hairs act as small springs that slip or peel at a limit. Real pads have millions of hairs.',
  hints: ['Touch the glass, then lift: the weight pulls along the hairs and they grip.', 'Let the glass stand first. Without weight, the pad peels off to the left.', 'Middle first, then the clean top, then the clean bottom. No jerks.'],
  camera: { from: [0.35, -1.32, 0.55], look: [0.02, 0, 0.24] },
  mat: { size: [0.84, 0.4] },
  controls: {
    pad: { type: 'handle', label: 'Move the pad', at: [-0.3 + KNOB, 0, 0.18], x: [-0.36 + KNOB, BAY - THIN - 0.002 + KNOB], z: [0.1, 0.5], geoms: ['wrist'] },
  },
  mjcf: bench(`${CLASSES}<worldbody>
    ${crane(-0.3, 0.18, `<geom name="pad" class="tool" type="box" size=".006 .07 .064" pos="-.006 0 0" mass=".5" material="rubber" friction=".05" priority="2"/>
      <geom name="wrist" class="tool" type="box" size=".022 .06 .05" pos="-.034 0 0" mass="2" material="shell"/>
      <geom class="ghost" type="cylinder" size=".014 .25" pos="-.3 0 0" euler="0 90 0" material="steel"/>
      ${ROWS.map((z, i) => `<geom name="row_${i}" class="ghost" type="box" size=".006 .003 .008" pos="-.006 -.072 ${z}" material="stone"/>`).join('')}`)}
    ${[HOME, BAY].map((x, i) => `
      <geom type="box" size=".07 .115 ${FLOOR / 2}" pos="${x - 0.01} 0 ${FLOOR / 2}" material="${i ? 'mint' : 'graphite'}"/>
      <geom type="box" size=".008 .115 ${BACK / 2}" pos="${x + THIN + 0.0082} 0 ${BACK / 2}" material="${i ? 'mint' : 'graphite'}" friction=".02" priority="1"/>
      <geom type="box" size=".018 .115 .003" pos="${x - THIN - 0.0163} 0 .021" euler="0 35 0" material="${i ? 'mint' : 'graphite'}" friction=".02" priority="1"/>`).join('')}
    ${PANES.map(({ from, to }, i) => `<body name="pane_${i}" pos="${8 + i} 0 ${HALF}">${planar(`pane_${i}`)}
      <geom type="box" size="${THIN} .1 ${HALF}" mass="${KG}" material="glass"/>
      <geom class="ghost" type="box" size="${THIN + 0.001} .101 .003" pos="0 0 ${HALF}" material="sky"/><geom class="ghost" type="box" size="${THIN + 0.001} .101 .003" pos="0 0 ${-HALF}" material="sky"/>
      ${to > from ? `<geom class="ghost" type="box" size="${THIN + 0.0006} .1005 ${(to - from) / 2}" pos="0 0 ${(from + to) / 2}" material="card"/>` : ''}</body>`).join('')}
  </worldbody><actuator>${craneMotors(40, 90)}</actuator>`),

  start({ sim, controls, viz, hud, tell, sfx }) {
    const arm = new Crane(sim, 6, 0.6, 6), push = sim.actuator('tool_x'), START = arm.body.pos.x, panes = PANES.map((p, i) => ({ ...p, load: new Load(sim, `pane_${i}`) }));
    const rows = ROWS.map((z) => ({ z, stuck: false, dusty: false, anchor: 0, last: 0, rest: 0, along: 0, away: 0 }));
    const face = viz.face(arm.body, v(-0.036, -0.062, 0.012), 0.026);
    viz.zone('box', v(0.05, 0.12, 0.2), v(BAY, 0, FLOOR + 0.2));
    const dust = viz.label('Dust');
    const grip = viz.arrow('force', { scale: 0.006 }), peel = viz.arrow('danger', { scale: 0.006 });
    const alongHairs = hud.gauge({ label: 'Along hairs', unit: 'N', min: 0, max: STRONG * ROWS.length, color: 'force' });
    const awayFrom = hud.gauge({ label: 'Pulling away', unit: '% of limit', min: 0, max: 100, color: 'danger' });
    const from = v(0, 0, 0), vec = v(0, 0, 0);
    let turn = 0, still = 0, astray = 0, along = 0, away = 0, touching = 0, dusted = 0, held = false, told = 0, carried = 0;
    const bring = () => {
      still = astray = 0;
      held = false;
      if (turn === panes.length) return;
      const { load, text } = panes[turn];
      load.place(HOME, FLOOR + HALF + 0.001);
      if (text) tell(text);
    };
    bring();

    return {
      turn: () => turn,
      step(dt) {
        const knob = controls.pad.value, { x, z } = arm.body.pos;
        // The robot feels the glass: against the back of a rack it presses with a few newtons only.
        const pane = turn < panes.length ? panes[turn].load.body.pos : undefined, low = pane ? pane.z - HALF : Infinity, pressing = touching > 0 && low < BACK;
        // It touches first, at the height where the hand came in, and then takes up the weight softly. A calm hand that lifts at once would tear the hairs along.
        const taking = pane !== undefined && low < FLOOR + 0.004 && along < 0.9 * KG * 9.81 && Math.abs(pane.x - THIN - x) < 0.02 && knob.x - KNOB > pane.x - THIN - 0.002;
        arm.step(pressing ? Math.min(knob.x - KNOB, x + 0.0004) : knob.x - KNOB, knob.z, dt, taking ? (touching > 0 ? 0.03 : 0) : undefined);
        if (pressing) push.ctrl = Math.min(push.ctrl, x - START + 0.0003); // the servo makes 6 N of that
        told -= dt;
        along = away = touching = 0;
        if (turn === panes.length) return;
        const { load, from: dustLow, to: dustHigh } = panes[turn];
        let dirty = 0, slipped = false, peeled = false;
        // Glass that stands is let go by pulling the pad off sideways, also when the hand wanders up a little.
        const aside = x - (knob.x - KNOB), leaving = load.body.pos.z - HALF < FLOOR + 0.004 && aside > 0.004 && aside > knob.z - z;
        for (const row of rows) {
          load.find(x, z + row.z);
          const gap = -THIN - load.lx, h = load.lz;
          row.along = row.away = 0;
          row.rest -= dt;
          if (!row.stuck) {
            // Hairs stick at a light touch.
            if (gap > 0.0012 || gap < -0.01 || Math.abs(h) > HALF || row.rest > 0) continue;
            row.stuck = true;
            row.dusty = false;
            row.anchor = row.last = h;
          }
          // Hairs that slide over dust stay dirty until the pad is set down again.
          if (h > dustLow && h < dustHigh) row.dusty = true;
          const limit = STRONG * (row.dusty ? DUSTY : 1), speed = (h - row.last) / dt;
          row.last = h;
          // They grip in one direction only: when the glass pulls down on them.
          row.anchor = leaving ? h : Math.min(row.anchor, h);
          row.along = Math.max(0, STIFF * (h - row.anchor) + (h > row.anchor ? DAMP * speed : 0));
          if (row.along > limit) {
            row.anchor = h - (0.4 * limit) / STIFF;
            row.along = 0.4 * limit;
            slipped = true;
          }
          row.away = Math.max(0, STIFF_AWAY * gap);
          if (row.away > REST + PEEL * row.along || Math.abs(h) > HALF) {
            row.stuck = false;
            row.rest = 0.1;
            row.along = row.away = 0;
            peeled = true;
            continue;
          }
          touching++;
          if (row.dusty) dirty++;
          along += row.along;
          away += row.away;
          load.pull(arm.body, x, z + row.z, row.along, -row.away);
        }
        dusted = dirty;
        const { pos } = load.body, inAir = pos.z - HALF > FLOOR + 0.012, beside = touching < ROWS.length && Math.abs(pos.x - HOME) < 0.02;
        if (inAir && touching > 0) carried += (along - carried) * Math.min(1, dt / 0.3);
        if (inAir && touching > 2) held = true;
        if ((held || along > 6 || dirty > 1) && told < 0 && ((slipped && (inAir || dirty > 1 || beside)) || (peeled && inAir && touching === 0))) {
          told = 3;
          tell(slipped ? (dirty > 1 ? 'Slipping: dusty rows hold almost nothing. Find clean glass.' : beside ? 'Slipping: some rows are above the glass. Touch it lower.' : 'Slipping: that jerk was too strong for the hairs.') : 'Peeled off: you pulled away from the glass.');
          sfx('whoosh', 0.5);
        }

        still = touching === 0 && load.speed < 0.02 ? still + dt : 0;
        const upright = Math.abs(load.turn) < 0.15 && pos.z < FLOOR + HALF + 0.01;
        // A pane that tipped over may creep on for a long time.
        astray = touching === 0 && !(upright && Math.min(Math.abs(pos.x - HOME), Math.abs(pos.x - BAY)) < 0.02) ? astray + dt : 0;
        if (still > 0.4 && upright && Math.abs(pos.x - BAY) < 0.02) {
          viz.pop('Standing!', pos, 'goal');
          sfx('ding');
          load.place(8 + turn, HALF);
          turn++;
          bring();
        } else if (astray > 1.5) {
          tell('That pane is not in the rack. Here it is again.');
          bring();
        }
      },
      progress: () => turn / panes.length,
      live(n) {
        const on = turn < panes.length ? touching : 0;
        n.P_0 = REST * on;
        n.b = PEEL;
        n.F = on > 0 ? along : 0;
        n.P = n.P_0 + n.b * n.F;
        n.weight = turn < panes.length ? 9.81 * KG : 0;
        n.clean = on > 0 ? on - dusted : 0;
        n.carried = carried;
        n.held = REST * ROWS.length + PEEL * carried;
      },
      frame() {
        face.mood = turn === panes.length ? 'happy' : along > 0.85 * STRONG * ROWS.length ? 'worried' : along > 10 ? 'happy' : 'calm';
        rows.forEach(({ stuck, dusty, along: n }, i) => viz.tint(`row_${i}`, !stuck ? 0x8d93a3 : dusty ? QUANTITY.danger : n > 0.5 ? QUANTITY.goal : 0xf5f6fa, stuck ? 0.4 : 0));
        alongHairs.set(along);
        awayFrom.set(along + away > 0.2 ? Math.min(100, (100 * away) / (6 * REST + PEEL * along)) : 0);
        const { x, z } = arm.body.pos;
        grip.set(from.set(x + 0.045, -0.12, z - 0.05), vec.set(0, 0, along));
        peel.set(from.set(x + 0.03, -0.12, z), vec.set(-away, 0, 0));
        const now = panes[turn];
        dust.visible = turn > 0 && now !== undefined;
        if (dust.visible) dust.at(from.set(now.load.body.pos.x + 0.1, -0.1, now.load.body.pos.z + (now.from + now.to) / 2));
      },
    };
  },

  *solution(s) {
    const near = HOME - THIN + KNOB, far = BAY - THIN + KNOB;
    const hang = function* (z: number) {
      yield s.set('pad', [near - 0.08, 0, z], 0.9);
      yield s.set('pad', [near + 0.004, 0, z], 0.6);
      yield s.wait(0.2);
      yield s.set('pad', [near + 0.004, 0, z + 0.05], 0.8);
    };
    const stand = function* (z: number) {
      const turn = s.run.turn();
      yield s.set('pad', [near, 0, z + 0.17], 1.1);
      yield s.set('pad', [far - 0.004, 0, z + 0.17], 1.6);
      yield s.wait(0.2);
      yield s.set('pad', [far - 0.002, 0, z - 0.004], 1.6);
      yield s.wait(0.2);
      s.say('The rack takes the weight. Now the pad peels off freely.');
      yield s.set('pad', [far - 0.12, 0, z - 0.004], 0.8);
      yield s.until(() => s.run.turn() > turn);
      yield s.set('pad', [far - 0.12, 0, 0.45], 0.9);
      yield s.set('pad', [near - 0.12, 0, 0.45], 1);
    };
    s.say('Touch, then lift. The weight itself makes the hairs grip.');
    yield* hang(0.185);
    yield* stand(0.185);
    s.say('Half the pad is on dust: it slips.');
    yield* hang(0.185);
    yield s.wait(0.6);
    s.say('All hairs on clean glass: it holds.');
    yield* hang(0.27);
    yield* stand(0.27);
    s.say('Clean glass is at the bottom now.');
    yield* hang(0.105);
    yield* stand(0.105);
  },
});
