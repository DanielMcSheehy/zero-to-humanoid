import { InstancedMesh, Matrix4, MeshStandardMaterial, Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { MATERIALS } from '../../viz/palette.ts';
import { capsule } from '../../viz/shapes.ts';
import { bell } from './l2-estimate-parts.ts';

const DX = 0.06, DZ = 0.055, ROWS = 10; // peg spacing in metres
const LOW = 0.38; // height of the lowest row of pegs
const BINS = 13, BIN = 0.3; // bins and their height
const BALLS = 50, R = 0.0125, EVERY = 0.08; // balls in a batch, their radius, seconds between two of them
const LAYER = R; // a bin holds two balls side by side, so each ball adds about half a ball of height
const TOSS = 0.2; // m/s: the random sideways push between two rows that makes every peg a fair coin
const BUMP = 0.035; // how far one peg throws a ball: half a gap, and a little more because it bounces
const wideOf = (rows: number) => BUMP * Math.sqrt(rows);
/** The wanted pile and the known one, in rows of pegs. One of each group comes, in any order. */
const BELLS = [[{ to: 8, from: 2 }, { to: 9, from: 1 }], [{ to: 2, from: 8 }], [{ to: 4, from: 1 }, { to: 4, from: 9 }]] as const;
const MID_OFF = 0.04, TOO_WIDE = 1.25, TOO_NARROW = 0.8; // metres, and shares of the width: 50 balls never make a perfect bell

const xs = (n: number) => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * DX);
const each = (n: number, part: (i: number) => string) => Array.from({ length: n }, (_, i) => part(i)).join('');
const PEG = [0.0125, 0.022] as const; // radius and half length
const PEGS = Array.from({ length: ROWS }, (_, row) => xs(row % 2 ? BINS : BINS - 1).map((x) => [x, LOW + row * DZ] as const)).flat();
/** The pegs of the row that a ball meets first: it always starts right above one of them. */
function overPeg(x: number, rows: number): number {
  const shift = rows % 2 ? DX / 2 : 0;
  return Math.round((x - shift) / DX) * DX + shift;
}
const dropHeight = (rows: number) => LOW + (rows - 0.5) * DZ;

export default defineChallenge({
  hook: 'Every peg is one small random bump.',
  goal: 'Make 3 green bells: set the spout and the rows of pegs, then pour.',
  why: 'Sensor noise is many small errors added up. So it makes a bell: a middle and a width.',
  hints: ['The spout sets the middle. The rows of pegs below it set the width.', 'Bumps to the left and right cancel, so twice the rows is not twice as wide.', 'Compare with the pile you know. Twice as wide needs 4 times the rows.'],
  simplified: 'Between two rows, every ball gets a small random push, so that each peg is a fair toss of a coin.',
  camera: { from: [0, -1.9, 0.7], look: [0, 0, 0.5] },
  mat: { size: [1.3, 0.7] },
  controls: {
    rows: { type: 'slider', label: 'Rows of pegs', min: 1, max: ROWS, value: 6, step: 1, keys: ['ArrowDown', 'ArrowUp'] },
    middle: { type: 'slider', label: 'Middle', min: -20, max: 20, value: 0, step: 1, unit: 'cm', keys: ['ArrowLeft', 'ArrowRight'] },
    pour: { type: 'tap', label: 'Pour', key: 'Space' },
  },
  // The even rows end one peg early, or balls get stuck between the last peg and the wall.
  // Balls move in the plane of the board only. Waiting balls lie far outside the picture.
  mjcf: bench(`<default><geom solref=".005 1" friction=".2"/>
    <default class="ball"><joint type="slide" damping=".06"/><geom type="sphere" size="${R}" mass=".003" material="brass"/></default></default>
  <worldbody>
    <geom type="box" size=".44 .008 .52" pos="0 .04 .52" material="card" contype="0" conaffinity="0"/>
    <geom type="box" size=".012 .03 .52" pos="-.428 .008 .52" material="wood"/><geom type="box" size=".012 .03 .52" pos=".428 .008 .52" material="wood"/>
    <geom type="box" size=".44 .035 .01" pos="0 .008 .01" material="wood"/>
    ${xs(BINS + 1).map((x) => `<geom type="box" size=".0018 .02 ${BIN / 2}" pos="${x} 0 ${BIN / 2 + 0.02}" material="glass"/>`).join('')}
    ${PEGS.map(([x, z]) => `<geom type="capsule" size="${PEG.join(' ')}" euler="90 0 0" pos="${x} .008 ${z}" group="3"/>`).join('')}
    <body name="robot" mocap="true" pos="0 -.06 ${dropHeight(6)}">
      <geom name="spout" type="box" size=".05 .02 .035" pos="0 0 .075" material="player" contype="0" conaffinity="0"/>
      <geom type="cylinder" size=".018 .02" pos="0 .01 .028" material="graphite" contype="0" conaffinity="0"/>
    </body>
    ${each(BALLS, (i) => `<body name="ball_${i}" pos="0 0 0" childclass="ball"><joint name="x_${i}" axis="1 0 0"/><joint name="z_${i}" axis="0 0 1"/>
      <joint type="hinge" axis="0 1 0" damping="0"/><geom/></body>`)}
  </worldbody>`),

  start({ sim, controls, viz, hud, rng, tell, sfx }) {
    const robot = sim.body('robot'), face = viz.face(robot, v(0, -0.022, 0.075), 0.04);
    const x = Array.from({ length: BALLS }, (_, i) => sim.joint(`x_${i}`)), z = Array.from({ length: BALLS }, (_, i) => sim.joint(`z_${i}`));
    // All pegs in one draw call: one by one they cost more than the balls.
    const pegs = viz.add(new InstancedMesh(capsule(...PEG).rotateX(Math.PI / 2), new MeshStandardMaterial(MATERIALS.steel), PEGS.length)), spot = new Matrix4();
    PEGS.forEach(([x, z], i) => pegs.setMatrixAt(i, spot.makeTranslation(x, 0.008, z)));
    pegs.castShadow = pegs.receiveShadow = true;
    const target = viz.add(bell('goal', 0.5)), known = viz.add(bell('signal', 0.3)), mine = viz.add(bell('signal', 0.35));
    target.position.set(0, 0.029, 0.02);
    known.position.set(0, 0.027, 0.02);
    mine.position.set(0, 0.026, 0.02);
    const left = viz.label('', 'player'), aim = viz.label('', 'goal'), knownTag = viz.label('', 'signal'), rowsTag = viz.label('', 'signal');
    const middle = hud.gauge({ label: 'Your middle', unit: 'cm', min: -30, max: 30, digits: 1, color: 'signal' });
    middle.set(0);
    const width = hud.gauge({ label: 'Your width', unit: 'cm', min: 0, max: 15, digits: 1, color: 'signal' });
    const at = new Vector3(0, -0.06, dropHeight(6)), tag = new Vector3();
    const side = rng.pick([-1, 1]), rounds = BELLS.map((group) => ({ ...rng.pick([...group]), mid: 0 }));
    for (let i = rounds.length - 1; i > 0; i--) {
      const k = rng.int(i + 1);
      [rounds[i], rounds[k]] = [rounds[k], rounds[i]];
    }
    rounds.forEach((round, i) => (round.mid = overPeg(side * [0.09, -0.12, 0.06][i], round.to)));
    const piles = rounds.map(() => ({ rows: 0, wide: 0 })), level = new Int8Array(BALLS); // rows of pegs still below each ball
    let turn = 0, poured = 0, pouring = false, rows = 6, x0 = 0, wait = 0, settle = 0, mean = 0, spread = 0, landed = 0, missed = false;

    const park = () => {
      for (let i = 0; i < BALLS; i++) {
        x[i].pos = -6 - 0.05 * i;
        z[i].pos = R;
        x[i].vel = z[i].vel = 0;
      }
      poured = landed = settle = 0;
      pouring = missed = false;
    };
    const fill = (mesh: typeof mine, balls: number, mid: number, wide: number) => {
      mesh.position.x = mid;
      mesh.scale.set(wide, 1, (balls * DX * LAYER) / (wide * Math.sqrt(2 * Math.PI)));
    };
    const show = () => {
      const { from, to, mid } = rounds[turn];
      fill(target, BALLS, mid, wideOf(to));
      fill(known, BALLS, mid, wideOf(from));
      aim.text = `make it ${+(wideOf(to) * 100).toFixed(1)} cm wide`;
      knownTag.text = `${from === 1 ? '1 row gives' : `${from} rows give`} ${+(wideOf(from) * 100).toFixed(1)} cm`;
    };
    const miss = (reason: string) => {
      missed = true;
      sfx('fail', 0.4);
      tell(reason);
    };
    park();
    show();

    return {
      turn: () => turn,
      ready: () => !pouring || turn === rounds.length,
      round: () => rounds[turn],
      step(dt) {
        const { pour } = controls, k = Math.min(1, 12 * dt);
        controls.rows.enabled = controls.middle.enabled = pour.enabled = !pouring;
        if (!pouring) {
          rows = controls.rows.value;
          x0 = overPeg(controls.middle.value / 100, rows);
        }
        at.x += (x0 - at.x) * k;
        at.z += (dropHeight(rows) - at.z) * k;
        robot.place(at);
        wait -= dt;
        if (turn === rounds.length) return;
        if (pour.value) pouring = true;
        // Balls leave only level with a gap between two rows, never inside a peg.
        if (pouring && poured < BALLS && wait <= 0 && Math.abs(at.z - dropHeight(rows)) < 0.004) {
          x[poured].pos = at.x + rng.range(-0.004, 0.004);
          z[poured].pos = at.z;
          x[poured].vel = z[poured].vel = 0;
          level[poured] = rows;
          if (poured % 4 === 0) sfx('tap', 0.25);
          poured++;
          wait = EVERY;
        }
        let sum = 0, squares = 0;
        landed = 0;
        for (let i = 0; i < poured; i++) {
          // At rest on a full bin counts as well.
          const slow = Math.abs(x[i].vel) + Math.abs(z[i].vel) < 0.1;
          if (z[i].pos > LOW - 0.02 && !(slow && level[i] === 0)) {
            if (z[i].pos < dropHeight(level[i]) + 0.004) {
              level[i]--;
              x[i].vel = rng.range(-TOSS, TOSS);
            }
            // Two balls can get wedged between two pegs, and the pile waits for every ball.
            if (slow) x[i].push(rng.range(-0.2, 0.2));
            continue;
          }
          landed++;
          sum += x[i].pos;
          squares += x[i].pos ** 2;
        }
        if (landed > 0) {
          mean = sum / landed;
          spread = Math.sqrt(Math.max(0, squares / landed - mean * mean));
        }
        if (landed < BALLS || (settle += dt) < 1) return;
        // A pile that does not fit stays a moment longer, next to the green bell. Then the same bell again.
        if (missed) {
          if (settle > 2.8) park();
          return;
        }
        const { to, mid } = rounds[turn], wide = wideOf(to);
        const off = Math.abs(mean - mid) > MID_OFF, tooWide = spread > wide * TOO_WIDE;
        if (off || tooWide || spread < wide * TOO_NARROW) {
          if (rows === to && Math.abs(x0 - mid) < DX / 2) return miss('Right rows, right middle, unlucky balls: 50 are few. Pour once more.');
          if (off) return miss(`The middle is too far ${mean < mid ? 'left' : 'right'}. A pile lands under its spout.`);
          return miss(tooWide ? 'Too wide. The width shrinks slowly: take away a lot more rows.' : 'Too narrow. The width grows slowly: it takes a lot more rows.');
        }
        piles[turn] = { rows, wide: spread };
        turn++;
        viz.pop('It fits!', tag.set(mean, -0.05, 0.36), 'goal');
        sfx('ding');
        if (turn === rounds.length) return;
        tell('A new bell, and another pile to compare with.');
        show();
        park();
        sfx('whoosh', 0.5);
      },
      // The pile that is landing. Before the pour, the one that is known.
      live(n) {
        const own = landed > 7 || turn === rounds.length;
        n.d = BUMP;
        n.n = own ? rows : rounds[turn].from;
        n.s = own ? spread : wideOf(n.n);
        n.own = own ? 1 : 0;
        const wide = piles.reduce((a, b) => (b.wide > a.wide ? b : a)), thin = piles.reduce((a, b) => (b.wide < a.wide ? b : a));
        n.rowsWide = wide.rows;
        n.wide = wide.wide;
        n.rowsThin = thin.rows;
        n.thin = thin.wide;
      },
      progress: () => (turn === rounds.length ? 1 : (turn + (0.9 * landed) / BALLS) / rounds.length),
      frame() {
        const now = rounds[Math.min(turn, rounds.length - 1)];
        left.number(BALLS - poured, 'balls').at(tag.copy(at), 0.21).visible = poured < BALLS;
        rowsTag.number(rows, rows === 1 ? 'row of pegs' : 'rows of pegs').at(tag.set(at.x < 0 ? 0.4 : -0.4, -0.03, at.z));
        aim.at(tag.set(now.mid, -0.25, -0.03));
        knownTag.visible = !pouring;
        known.visible = !pouring && now.from > 1; // one row makes two heaps, not a bell
        knownTag.at(tag.set(now.mid, -0.03, 0.3));
        mine.visible = landed > 7 && spread > 0.005;
        if (mine.visible) {
          fill(mine, landed, mean, spread);
          middle.set(mean * 100);
          width.set(spread * 100);
        }
        face.mood = turn === rounds.length ? 'happy' : 'calm';
      },
    };
  },

  *solution(s) {
    for (let turn = 0; turn < 3; turn++) {
      const { from, to, mid } = s.run.round();
      const factor = Math.sqrt(to / from);
      s.say(factor > 2.5 ? 'Three times as wide: that takes 9 times the rows.' : factor > 1 ? 'Twice as wide: that takes 4 times the rows.' : factor < 0.6 ? 'Half as wide: a quarter of the rows.' : 'Two thirds as wide: 2/3 times 2/3 of the rows, 4 of 9.');
      yield s.all(s.set('rows', to, 1.2), s.set('middle', Math.round(mid * 100), 1.2));
      yield s.wait(0.5);
      // Chance can spoil a pile even with the right rows. Then it pours again.
      while (s.run.turn() === turn) {
        yield s.tap('pour');
        yield s.wait(1);
        yield s.until(() => s.run.ready());
      }
    }
  },
});
