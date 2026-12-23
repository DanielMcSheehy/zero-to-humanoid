import { Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { bell } from './l2-estimate-parts.ts';

const DX = 0.06, DZ = 0.055, ROWS = 10; // peg spacing in metres
const LOW = 0.38; // height of the lowest row of pegs
const BINS = 13, BIN = 0.3; // bins and their height
const BALLS = 50, R = 0.0125, EVERY = 0.1; // balls in a batch, their radius, seconds between two of them
const LAYER = R; // a bin holds two balls side by side, so each ball adds about half a ball of height
/** The bells to fill: middle and spread in metres. */
const BELLS = [{ mid: 0.08, wide: 0.1 }, { mid: -0.15, wide: 0.065 }] as const;
const MID_OFF = 0.03, WIDE_OFF = 0.26; // metres, and a share of the width: 50 balls never make a perfect bell

const xs = (n: number) => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * DX);
const each = (n: number, part: (i: number) => string) => Array.from({ length: n }, (_, i) => part(i)).join('');
const rowsBelow = (z: number) => Math.min(ROWS, Math.max(1, Math.round((z - LOW) / DZ + 0.5)));
const dropHeight = (rows: number) => LOW + (rows - 0.5) * DZ;

export default defineChallenge({
  hook: 'Every peg is one small random bump.',
  goal: 'Pour the balls so that the pile fills the green bell. Twice.',
  why: 'Sensor noise is many small errors added up. So it makes a bell: a middle and a width.',
  hints: ['Left and right moves the middle of the pile.', 'More rows of pegs make a wider pile.', 'For a narrow bell, pour low, just above the last few rows.'],
  camera: { from: [0, -1.9, 0.7], look: [0, 0, 0.5] },
  mat: { size: [1.3, 0.7] },
  controls: {
    spout: { type: 'handle', label: 'Spout', at: [0, -0.1, dropHeight(6)], x: [-0.3, 0.3], z: [dropHeight(1), dropHeight(ROWS)], geoms: ['spout'], knob: false },
    pour: { type: 'hold', label: 'Pour', key: 'Space' },
  },
  // The even rows end one peg early, or balls get stuck between the last peg and the wall.
  // Balls move in the plane of the board only. Waiting balls lie far outside the picture.
  mjcf: bench(`<default><geom solref=".005 1" friction=".2"/>
    <default class="ball"><joint type="slide" damping=".03"/><geom type="sphere" size="${R}" mass=".003" material="brass"/></default></default>
  <worldbody>
    <geom type="box" size=".44 .008 .52" pos="0 .04 .52" material="card" contype="0" conaffinity="0"/>
    <geom type="box" size=".012 .03 .52" pos="-.428 .008 .52" material="wood"/><geom type="box" size=".012 .03 .52" pos=".428 .008 .52" material="wood"/>
    <geom type="box" size=".44 .035 .01" pos="0 .008 .01" material="wood"/>
    ${xs(BINS + 1).map((x) => `<geom type="box" size=".0018 .02 ${BIN / 2}" pos="${x} 0 ${BIN / 2 + 0.02}" material="glass"/>`).join('')}
    ${each(ROWS, (row) => xs(row % 2 ? BINS : BINS - 1).map((x) => `<geom type="capsule" size=".007 .022" euler="90 0 0" pos="${x} .008 ${LOW + row * DZ}" material="steel"/>`).join(''))}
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
    const target = viz.add(bell('goal', 0.5)), mine = viz.add(bell('signal', 0.35));
    target.position.set(0, 0.029, 0.02);
    mine.position.set(0, 0.026, 0.02);
    const left = viz.label('', 'player'), aim = viz.label('', 'goal'), rowsTag = viz.label('', 'signal');
    const middle = hud.gauge({ label: 'Your middle', unit: 'cm', min: -30, max: 30, digits: 1, color: 'signal' });
    middle.set(0);
    const width = hud.gauge({ label: 'Your width', unit: 'cm', min: 0, max: 15, digits: 1, color: 'signal' });
    const at = new Vector3(0, -0.06, dropHeight(6)), tag = new Vector3();
    let turn = 0, poured = 0, wait = 0, settle = 0, mean = 0, spread = 0, landed = 0;
    const last = { rows: 0, wide: 0 }, piles = BELLS.map(() => ({ rows: 0, wide: 0 })); // for the lesson
    let fell = 0; // rows of bumps, added up over the poured balls

    const park = () => {
      for (let i = 0; i < BALLS; i++) {
        x[i].pos = -6 - 0.05 * i;
        z[i].pos = R;
        x[i].vel = z[i].vel = 0;
      }
      poured = settle = fell = 0;
    };
    const show = () => {
      const { mid, wide } = BELLS[Math.min(turn, BELLS.length - 1)];
      target.position.x = mid;
      target.scale.set(wide, 1, (BALLS * DX * LAYER) / (wide * Math.sqrt(2 * Math.PI)));
      aim.text = `middle ${(mid * 100).toFixed(0)} cm, width ${+(wide * 100).toFixed(1)} cm`;
    };
    park();
    show();

    return {
      turn: () => turn,
      step(dt) {
        const rows = rowsBelow(controls.spout.value.z), k = Math.min(1, 12 * dt);
        at.x += (controls.spout.value.x - at.x) * k;
        at.z += (dropHeight(rows) - at.z) * k;
        robot.place(at);
        wait -= dt;
        // Balls leave only level with a gap between two rows, never inside a peg.
        if (controls.pour.value && poured < BALLS && wait <= 0 && turn < BELLS.length && Math.abs(at.z - dropHeight(rows)) < 0.004) {
          x[poured].pos = at.x + rng.range(-0.012, 0.012);
          z[poured].pos = at.z;
          x[poured].vel = z[poured].vel = 0;
          if (poured % 4 === 0) sfx('tap', 0.25);
          poured++;
          fell += rows;
          wait = EVERY;
        }
        let sum = 0, squares = 0;
        landed = 0;
        for (let i = 0; i < poured; i++) {
          if (z[i].pos > LOW - 0.02) {
            // Two balls can balance on a peg for many seconds, and the pile waits for every ball.
            if (Math.abs(x[i].vel) + Math.abs(z[i].vel) < 0.03) x[i].push(rng.range(-0.2, 0.2));
            continue;
          }
          landed++;
          sum += x[i].pos;
          squares += x[i].pos ** 2;
        }
        mean = landed ? sum / landed : 0;
        spread = landed ? Math.sqrt(Math.max(0, squares / landed - mean * mean)) : 0;
        if (turn === BELLS.length || landed < BALLS || (settle += dt) < 1.2) return;
        const { mid, wide } = BELLS[turn];
        last.rows = fell / BALLS;
        last.wide = spread;
        if (Math.abs(mean - mid) > MID_OFF) tell(`The middle is ${(Math.abs(mean - mid) * 100).toFixed(0)} cm too far ${mean < mid ? 'left' : 'right'}.`);
        else if (Math.abs(spread - wide) > WIDE_OFF * wide) tell(spread > wide ? 'Too wide: too many bumps on the way down.' : 'Too narrow: too few bumps on the way down.');
        else {
          Object.assign(piles[turn], last);
          turn++;
          viz.pop('A perfect bell!', tag.set(mean, -0.05, 0.36), 'goal');
          sfx('ding');
          if (turn === BELLS.length) return;
          tell('Now a narrow one, on the other side.');
          show();
        }
        park();
        sfx('whoosh', 0.5);
      },
      // The pile that is landing, or else the last one.
      live(n) {
        n.d = DX / 2;
        n.n = landed > 7 ? fell / poured : last.rows;
        n.s = landed > 7 ? spread : last.wide;
        n.rows1 = piles[0].rows;
        n.wide1 = piles[0].wide;
        n.rows2 = piles[1].rows;
        n.wide2 = piles[1].wide;
      },
      progress: () => (turn === BELLS.length ? 1 : (turn + (0.9 * landed) / BALLS) / BELLS.length),
      frame() {
        const rows = rowsBelow(controls.spout.value.z);
        left.number(BALLS - poured, 'balls').at(tag.copy(at), 0.21).visible = poured < BALLS;
        rowsTag.number(rows, rows === 1 ? 'row of bumps' : 'rows of bumps').at(tag.set(at.x < 0 ? 0.4 : -0.4, -0.03, at.z));
        aim.at(tag.set(target.position.x, -0.25, -0.03));
        mine.visible = landed > 7 && spread > 0.005;
        if (mine.visible) {
          mine.position.x = mean;
          mine.scale.set(spread, 1, (landed * DX * LAYER) / (spread * Math.sqrt(2 * Math.PI)));
          middle.set(mean * 100);
          width.set(spread * 100);
        }
        face.mood = turn === BELLS.length ? 'happy' : 'calm';
      },
    };
  },

  *solution(s) {
    s.say('The wide bell needs many bumps: pour from high up.');
    yield s.set('spout', [BELLS[0].mid, -0.1, dropHeight(9)], 1.5);
    yield s.hold('pour', () => s.run.turn() === 1);
    s.say('A narrow bell needs few bumps: pour from low down.');
    yield s.set('spout', [BELLS[1].mid, -0.1, dropHeight(3)], 1.5);
    yield s.hold('pour', () => s.run.turn() === 2);
  },
});
