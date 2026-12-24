import { bench, defineChallenge, v } from '@kit';
import { quadruped, RobotFace } from '../../kits/legged/index.ts';
import { PairGait } from './l7a-legs-gait.ts';

const FAR = 0.72; // x of the two discs: right, then left again
const SPEED = 0.5; // m/s
const BUDGET = 13; // steps for the way back
const BALL = 0.035; // radius
const X = -0.02, TOP = 0.089, RIM = 0.01; // the tray: middle along the back, height of its floor above the hips, height of its rim

const TRAY = `<geom type="box" size=".11 .075 .004" pos="${X} 0 ${TOP - 0.004}" mass=".1" material="mint"/>
  ${[[-1, 0], [1, 0], [0, -1], [0, 1]].map(([a, b]) => `<geom type="box" size="${a ? 0.004 : 0.11} ${b ? 0.004 : 0.075} ${RIM / 2}" pos="${X + a * 0.106} ${b * 0.071} ${TOP + RIM / 2}" mass=".01" material="mint"/>`).join('')}`;
const PARTNER = { rear_left: 2, front_right: 1, rear_right: 3 } as const;
const WRONG = [
  '',
  'Both front feet up: nothing holds the nose, and it dives.',
  'Both left feet up: nothing holds that side, and it rolls over.',
  'Too long on two feet: it began to tip before the next two landed.',
] as const;

/** The robot swings two legs at a time. The player says which two, and how quickly they change. */
export default defineChallenge({
  hook: 'With two feet in the air, which two should stay down?',
  goal: 'Bring the ball to the right disc, then back in 13 steps at most.',
  why: 'In a trot the line between two diagonal feet runs right below the body, so a robot dog hardly tips.',
  hints: ['The checkered ball must stay above the line between the two standing feet.', 'Front left with rear right: that line runs below the middle of the body.', 'Way back: slower beats make longer strides. About 3 steps a second.'],
  simplified: 'The robot knows its own position and speed exactly.',
  camera: { from: [0.15, -2.5, 1.35], look: [0, 0, 0.08] },
  mat: { size: [2.2, 1] },
  controls: {
    walk: { type: 'hold', label: 'Trot', key: 'Space' },
    partner: { type: 'choice', label: 'Front left lifts with', options: { rear_left: 'Rear left', front_right: 'Front right', rear_right: 'Rear right' }, value: 'rear_left' },
    tempo: { type: 'slider', label: 'Steps per second', min: 1.5, max: 5, value: 5, step: 0.25, keys: ['ArrowLeft', 'ArrowRight'] },
  },
  mjcf: bench(`${quadruped({ x: -FAR }).replace('<site name="imu"', `${TRAY}<site name="imu"`)}
    <worldbody><body name="ball" pos="${X - FAR} 0 ${TOP + BALL + 0.33}"><freejoint/>
      <geom type="sphere" size="${BALL}" mass=".15" condim="6" friction="1 .005 .0005" material="brass"/>
    </body></worldbody>`),
  start({ sim, controls, viz, hud, fail, tell, sfx }) {
    const robot = new PairGait(sim), { feet, com } = robot, ball = sim.body('ball');
    const face = new RobotFace(viz, robot), marker = viz.com(0.035);
    const discs = [FAR, -FAR].map((x) => viz.zone('disc', v(0.22, 0, 0.02), v(x, 0, 0.02)));
    const good = viz.line('goal', { width: 0.009 }), bad = viz.line('danger', { width: 0.009 });
    const lean = hud.plot({ label: 'Lean of the body', unit: '°', min: 0, max: 30, lines: [{ label: 'Lean', color: 'signal' }], seconds: 5 });
    const count = hud.gauge({ label: 'Steps back', min: 0, max: BUDGET + 5, color: 'signal', goal: [0, BUDGET] });
    const a = v(0, 0, 0), b = v(0, 0, 0);
    ball.place(a.set(robot.trunk.pos.x + X, 0, robot.trunk.pos.z + TOP + BALL));
    let turn = 0, from = 0, seen = 0, used = 0, best = 0, over = false, away = 0, sum = 0, samples = 0;
    discs[1].visible = false;

    const lose = (reason: string) => {
      over = true;
      sfx('thud');
      fail(reason);
    };
    /** How far the weight is from the line between the two standing feet, which end up in `a` and `b`. 0 with more feet down. */
    const offLine = () => {
      let n = 0;
      for (let i = 0; i < 4; i++) if (!feet[i].swing) (n++ ? b : a).copy(feet[i].pos).setZ(0.008);
      const dx = b.x - a.x, dy = b.y - a.y;
      return n === 2 ? Math.abs(dx * (com.y - a.y) - dy * (com.x - a.x)) / Math.hypot(dx, dy) : -1;
    };
    return {
      robot,
      turn: () => turn,
      step() {
        const { walk, partner, tempo } = controls;
        const side = turn === 1 ? -1 : 1, left = turn < 2 ? FAR - side * com.x : 0;
        if (robot.pair === 1 || robot.mode === 'stand') robot.partner = PARTNER[partner.value];
        robot.beat = 1 / tempo.value;
        robot.command.forward = walk.value && left > 0.12 && !over ? side * SPEED : 0;
        robot.step();
        lean.push((robot.tilt * 180) / Math.PI);
        if (robot.steps !== seen) {
          seen = robot.steps;
          sfx('tap', 0.4);
          if (samples > 0) away = sum / samples;
          sum = samples = 0;
        }
        const apart = offLine();
        if (apart >= 0) {
          sum += apart;
          samples++;
        }
        if (over || turn === 2) return;
        if (robot.fallen || ball.pos.z < 0.3) return lose(WRONG[robot.partner]);
        best = Math.max(best, 1 - Math.max(0, left - 0.12) / (2 * FAR - 0.12));
        if (turn === 1 && left > 0.12) used = robot.steps - from;
        if (used > BUDGET) return lose(`${BUDGET} steps used up. Slower beats make longer strides.`);
        if (left > 0.2 || robot.mode !== 'stand') return;
        discs[turn].fill = 1;
        sfx('ding');
        viz.pop('Delivered!', ball.pos, 'goal');
        from = robot.steps;
        best = 0;
        if (++turn === 2) return;
        discs[1].visible = true;
        tell(`Now back, in ${BUDGET} steps.`);
      },
      progress: () => (turn + Math.min(0.95, turn < 2 ? best : 0)) / 2,
      live(n) {
        n.W = robot.mass * 9.81;
        n.d = away;
        n.T = n.W * away;
        n.L = SPEED / controls.tempo.value;
        n.used = used;
      },
      frame() {
        face.update();
        if (turn === 2) face.face.mood = 'happy';
        count.set(used);
        good.hide();
        bad.hide();
        const off = offLine();
        marker.set(com, 0, off < 0.05);
        if (off >= 0) (off < 0.05 ? good : bad).set(a, b);
      },
    };
  },
  *solution(s) {
    s.say('Diagonal feet: their line runs below the body.');
    yield s.set('partner', 'rear_right');
    yield s.wait(0.8);
    yield s.hold('walk', () => s.run.turn() === 1);
    s.say('Slower beats, longer strides.');
    yield s.set('tempo', 3, 0.8);
    yield s.wait(0.4);
    yield s.hold('walk', () => s.run.turn() === 2);
  },
});
