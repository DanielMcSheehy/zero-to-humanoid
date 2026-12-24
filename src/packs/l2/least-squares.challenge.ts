import { DoubleSide, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { Dots } from './l2-estimate-parts.ts';

const FROM = -0.82, HEIGHT = 0.1; // where a ball leaves the launcher; it lands at the same height
const ANGLE = (60 * Math.PI) / 180, G = 9.81;
const LOW = 0.5, HIGH = 9.5; // the ends of the line, on the scale of the power knob
const BOARD = 0.2, FOOT = 0.2, UP = 0.066; // the board's y, the height of power 0 on it, metres per unit of power
const zOf = (power: number) => FOOT + power * UP;
const ROUNDS = 2, CUPS = 2;
/** Errors of the practice throws. The first and the last one always go astray the same way, so a line through those two is a trap. */
const ENDS = [9, 8], INNER = [-5, -1, -6, -2, -4, 1];
const DOTS = 8, PACE = 0.55; // practice throws, seconds between them
const MOUTH = 0.075, WALL = 0.045; // half the opening of the cup, half its height
const LEAST = 230; // cm2: the smallest total area that the dots of every launcher allow

export default defineChallenge({
  hook: 'Eight practice throws, and none lands exactly right.',
  goal: 'Fit the line to the dots, then hit 4 cups in a row.',
  why: 'Every sensor and motor is calibrated like this: noisy tests, then the line with the smallest squares.',
  hints: ['Each red square shows how far one dot is from your line.', 'A line through the first and the last dot is a trap. Use all dots.', 'Move both ends until the total red area is in the green band.'],
  simplified: 'The launcher gives the ball a start speed directly. The errors of the practice throws are random, but always equally large together.',
  camera: { from: [0, -2.15, 0.95], look: [-0.02, 0, 0.4] },
  mat: { size: [1.9, 0.8] },
  controls: {
    low: { type: 'handle', label: 'Lower end', at: [-0.6, BOARD - 0.02, zOf(LOW)], x: [-0.7, 0.3] },
    high: { type: 'handle', label: 'Upper end', at: [0.35, BOARD - 0.02, zOf(HIGH)], x: [0, 0.95] },
    go: { type: 'tap', label: 'Throw', key: 'Space' },
  },
  mjcf: bench(`<worldbody>
    <geom type="box" size=".86 .008 .36" pos=".12 ${BOARD + 0.02} .51" material="shell" contype="0" conaffinity="0"/>
    <geom type="box" size=".012 .02 .43" pos="-.74 ${BOARD + 0.02} .43" material="wood" contype="0" conaffinity="0"/><geom type="box" size=".012 .02 .43" pos=".98 ${BOARD + 0.02} .43" material="wood" contype="0" conaffinity="0"/>
    <body name="robot" pos="${FROM} 0 0"><geom type="box" size=".06 .06 .025" pos="0 0 .025" material="graphite" contype="0" conaffinity="0"/>
      <geom type="box" size=".045 .04 .04" pos="-.03 0 .09" material="shell" contype="0" conaffinity="0"/>
      <geom type="capsule" size=".03" fromto="${-0.06 * Math.cos(ANGLE)} -.0 ${HEIGHT - 0.06 * Math.sin(ANGLE)} ${0.035 * Math.cos(ANGLE)} 0 ${HEIGHT + 0.035 * Math.sin(ANGLE)}" material="iron" contype="0" conaffinity="0"/></body>
    <body name="cup" mocap="true" pos="0 -6 0"><geom type="cylinder" size="${MOUTH} .004" pos="0 0 .006" material="brass"/>
      ${Array.from({ length: 16 }, (_, i) => { const a = (i * Math.PI) / 8; return `<geom type="box" size=".004 ${MOUTH * 0.2} ${WALL}" pos="${MOUTH * Math.cos(a)} ${MOUTH * Math.sin(a)} ${WALL}" euler="0 0 ${i * 22.5}" material="brass"/>`; }).join('')}</body>
    ${[0, 1, 2].map((i) => `<body name="ball_${i}" pos="${i} -6 .03"><joint type="free" damping=".00002"/><geom type="sphere" size=".022" mass=".04" material="rubber" solref=".006 1"/></body>`).join('')}
  </worldbody>`),

  start({ sim, controls, viz, hud, rng, tell, fail, sfx }) {
    const balls = [0, 1, 2].map((i) => sim.body(`ball_${i}`)), cup = sim.body('cup'), face = viz.face(sim.body('robot'), v(-0.03, -0.042, 0.09), 0.036);
    const marks = viz.add(new Dots(DOTS, 0.012, 'signal'));
    const squares = Array.from({ length: DOTS }, () => viz.add(new Mesh(new PlaneGeometry(1, 1).rotateX(Math.PI / 2), new MeshBasicMaterial({ color: QUANTITY.danger, transparent: true, opacity: 0.38, depthWrite: false, side: DoubleSide }))));
    const line = viz.line('player', { width: 0.005 }), plumb = viz.line('goal', { width: 0.0025, shadow: false }), across = viz.line('goal', { width: 0.0025, shadow: false });
    const area = hud.gauge({ label: 'Total red area', unit: 'cm²', min: 0, max: 1500, color: 'danger', goal: [0, LEAST * 1.12] });
    const powerTag = viz.label('', 'goal'), axis = viz.label('up: more power', 'signal').at(v(-0.56, BOARD, zOf(6)));
    const dotX = new Float64Array(DOTS), dotP = new Float64Array(DOTS), at = new Vector3(), top = new Vector3(), low = controls.low.value, high = controls.high.value;
    let round = 0, dots = 0, wait = 0.5, target = 0, flying = -1, practice = true, before = 0, after = 0, total = 0, shot = 0, won = 0;

    /** A throw of power P lands at `near + step * P`, plus an error of a few centimetres. `fit` is the best line: where its two ends are. */
    const launchers = Array.from({ length: ROUNDS }, () => {
      const step = rng.range(0.115, 0.15), near = rng.range(-0.6, Math.min(-0.35, 0.9 - HIGH * step)), sign = rng.pick([-1, 1]), inner = [...INNER];
      for (let i = inner.length - 1; i > 0; i--) {
        const k = rng.int(i + 1);
        [inner[i], inner[k]] = [inner[k], inner[i]];
      }
      const raw = [ENDS[0], ...inner, ENDS[1]], centre = (DOTS + 1) / 2;
      const mean = raw.reduce((sum, e) => sum + e, 0) / DOTS, slope = raw.reduce((sum, e, i) => sum + e * (i + 1 - centre), 0) / raw.reduce((sum, _, i) => sum + (i + 1 - centre) ** 2, 0);
      const least = raw.reduce((sum, e, i) => sum + (e - mean - slope * (i + 1 - centre)) ** 2, 0), scale = (sign * Math.sqrt(LEAST / least)) / 100;
      const best = (power: number) => near + step * power + scale * (mean + slope * (power - centre));
      const cups = [rng.range(2, 4), rng.range(5.5, 8)].map((power) => near + step * power);
      return { near, step, miss: raw.map((e) => e * scale), cups: rng.next() < 0.5 ? cups : cups.reverse(), fit: [best(LOW), best(HIGH)] as const };
    });
    const powerFor = (x: number) => LOW + ((HIGH - LOW) * (x - low.x)) / Math.max(0.01, high.x - low.x);
    const areas = [0, 0]; // what was left with each launcher, for the lesson
    const lineAt = (power: number) => low.x + ((high.x - low.x) * (power - LOW)) / (HIGH - LOW);
    /** Launches the next ball so that it would come down at x. */
    const launch = (x: number) => {
      const ball = balls[(flying = shot++ % balls.length)], speed = Math.sqrt((Math.max(0.03, x - FROM) * G) / Math.sin(2 * ANGLE));
      ball.place(at.set(FROM, 0, HEIGHT));
      ball.push(at.set(Math.cos(ANGLE), 0, Math.sin(ANGLE)).multiplyScalar((ball.mass * speed) / sim.dt));
      before = HEIGHT;
      after = 0;
      viz.puff(at.set(FROM + 0.03, 0, HEIGHT + 0.05), undefined, { count: 5, size: 0.02, spread: 0.3 });
      sfx('pop', 0.6);
    };

    return {
      won: () => won,
      dots: () => dotX,
      round: () => round,
      fit: () => launchers[Math.min(round, ROUNDS - 1)].fit,
      aiming: () => !practice && flying < 0 && wait <= 0,
      step(dt) {
        const { near, step, miss, cups } = launchers[Math.min(round, ROUNDS - 1)];
        total = 0;
        for (let i = 0; i < dots; i++) total += ((dotX[i] - lineAt(dotP[i])) * 100) ** 2;
        for (let i = 0; i < balls.length; i++) if (i !== flying && balls[i].pos.x > 1) balls[i].place(at.set(i, -6, 0.022)); // rolled off the mat
        if (round === ROUNDS) return;
        if (flying >= 0) {
          const { pos, vel } = balls[flying];
          after += dt;
          if (practice) {
            if (before >= HEIGHT && pos.z < HEIGHT && vel.z < 0) {
              dotP[dots] = dots + 1;
              dotX[dots++] = pos.x;
              flying = -1;
              wait = PACE - after;
              sfx('tap', 0.6);
            }
            before = pos.z;
          } else if (after > 0.35 && vel.length() < 0.25 && Math.hypot(pos.x - cup.pos.x, pos.y) < MOUTH && pos.z < 0.08) {
            won++;
            viz.pop('In!', at.set(cup.pos.x, 0, 0.2), 'goal');
            sfx('ding');
            flying = -1;
            wait = 0.7;
            target++;
          } else if (after > 0.2 && pos.z < 0.045 && Math.hypot(pos.x - cup.pos.x, pos.y) > MOUTH) {
            fail(`${pos.x < cup.pos.x ? 'Too short' : 'Too far'}. ${total > LEAST * 1.12 ? 'Make the red squares smaller first.' : 'Your line was close, but the red area can still shrink.'}`);
          }
          return;
        }
        if ((wait -= dt) > 0) return;
        if (practice) {
          if (dots < DOTS) return launch(near + step * (dots + 1) + miss[dots]);
          practice = false;
          tell(round === 0 ? 'Now fit the line. The cup shows where to throw.' : 'Fit the new dots.');
        }
        if (target === cups.length) {
          target = 0;
          if (++round === ROUNDS) return;
          practice = true;
          dots = 0;
          wait = 0.8;
          cup.place(at.set(0, -6, 0));
          tell('A new launcher! It throws in its own way.');
          sfx('whoosh');
          return;
        }
        cup.place(at.set(cups[target], 0, 0));
        if (controls.go.value) areas[round] = total;
        if (controls.go.value) launch(near + step * powerFor(cups[target]));
      },
      // The biggest miss of the line and its square.
      live(n) {
        n.e = 0;
        for (let i = 0; i < dots; i++) n.e = Math.max(n.e, Math.abs(dotX[i] - lineAt(dotP[i])));
        n.A = n.e ** 2;
        n.S = total / 1e4;
        n.first = areas[0] / 1e4;
        n.second = areas[1] / 1e4;
      },
      progress: () => won / (ROUNDS * CUPS),
      frame() {
        line.set(low, high);
        for (let i = 0; i < DOTS; i++) {
          const shown = i < dots, z = zOf(dotP[i]), x = lineAt(dotP[i]), side = dotX[i] - x;
          marks.put(i, dotX[i], BOARD, z, shown ? 1 : 0);
          squares[i].visible = shown && Math.abs(side) > 0.002;
          squares[i].position.set(x + side / 2, BOARD + 0.006, z + Math.abs(side) / 2);
          squares[i].scale.set(Math.abs(side), 1, Math.abs(side));
        }
        const aiming = !practice && round < ROUNDS && target < CUPS;
        plumb.visible = across.visible = powerTag.visible = aiming;
        if (aiming) {
          const x = launchers[round].cups[target], power = powerFor(x);
          top.set(x, BOARD - 0.01, zOf(power));
          plumb.set(at.set(x, BOARD - 0.01, 0.1), top);
          across.set(top, at.set(-0.72, BOARD - 0.01, top.z));
          powerTag.number(power, 'power', 1).at(at.set(FROM, 0, 0.24));
        }
        axis.visible = !aiming;
        area.set(Math.min(1500, total));
        face.mood = won === ROUNDS * CUPS ? 'happy' : total > 600 ? 'worried' : 'calm';
      },
    };
  },

  *solution(s) {
    for (let round = 0; round < ROUNDS; round++) {
      s.say(round === 0 ? 'First watch: every throw misses a little.' : 'New launcher, new dots, new line.');
      yield s.until(() => s.run.aiming() && s.run.round() === round);
      const [low, high] = s.run.fit();
      s.say('Move both ends until the red squares are smallest together.');
      yield s.set('low', [low, BOARD, zOf(LOW)], 1.5);
      yield s.set('high', [high, BOARD, zOf(HIGH)], 1.5);
      yield s.wait(0.6);
      s.say('The line tells the power for this cup.');
      for (let cup = 1; cup <= CUPS; cup++) {
        yield s.until(() => s.run.aiming());
        yield s.wait(0.8);
        yield s.tap('go');
        yield s.until(() => s.run.won() === CUPS * round + cup);
        yield s.wait(0.2);
      }
    }
  },
});
