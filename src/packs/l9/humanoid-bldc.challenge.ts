import { bench, defineChallenge, heat, v } from '@kit';
import { BalanceView, RobotFace, humanoid } from '../../kits/legged/index.ts';
import { BigMotor } from './l9-body-motor.ts';
import { BodyRobot, Cheer } from './l9-body-robot.ts';

const START = -1.4, GOAL = 1.4;
/** The low roofs: from x to x, and the height of their underside. */
const ROOFS = [{ from: -1.06, to: -0.48 }, { from: 0.22, to: 0.82 }] as const;
const UNDER = 1.165;
const SPEED = 0.4, DUCK = 0.14; // m/s, metres
/** Heating by the square of the torque, and how fast the coils give the heat away, 1/s. */
const WARM = 3, COOL = 0.24;

const roof = ({ from, to }: (typeof ROOFS)[number], i: number) => {
  const x = (from + to) / 2, half = (to - from) / 2;
  return `<geom name="roof${i}" type="box" size="${half} .34 .025" pos="${x} 0 ${UNDER + 0.025}" contype="1" material="wood"/>
    ${[-1, 1].map((s) => `<geom type="box" size=".02 .02 ${UNDER / 2}" pos="${x + s * (half - 0.02)} .32 ${UNDER / 2}" material="graphite"/>`).join('')}`;
};

export default defineChallenge({
  hook: 'No brushes to wear out, huge torque. But the coils get hot.',
  goal: 'Duck under both roofs and reach the green disc. Burn no knee motor.',
  why: 'Brushless motors sit in almost every humanoid joint. How long they can push hard depends on how fast heat leaves the coils.',
  hints: [
    'Bent knees need much torque, and torque means current. Current heats the coils.',
    'Duck only below a roof. Standing tall, the knees cool down.',
    'The first roof leaves them hot. Stand tall before the second one until they turn blue.',
  ],
  simplified: 'The coils heat up and cool down in seconds instead of minutes. The robot knows its own position and speed exactly.',
  camera: { from: [START + 0.45, -3.3, 1.35], look: [START + 0.45, 0, 0.72], follow: 'torso' },
  mat: { size: [3.5, 1.4], grid: 0.25 },
  controls: {
    walk: { type: 'hold', label: 'Walk', key: 'ArrowRight' },
    duck: { type: 'toggle', label: 'Duck', key: 'ArrowDown' }, // a mouse can only hold one button
  },
  mjcf: bench(`${humanoid({ x: START })}<worldbody>${ROOFS.map(roof).join('')}</worldbody>`),
  start({ sim, controls, viz, hud, fail, tell, sfx, hold }) {
    const robot = new BodyRobot(sim), cheer = new Cheer(robot), face = new RobotFace(viz, robot);
    const balance = new BalanceView(viz, robot, { com: false, support: false, capture: false });
    const roofs = ROOFS.map((_, i) => sim.geom(`roof${i}`));
    const knees = (['left_knee', 'right_knee'] as const).map((name) => ({ name, motor: robot.motor(name), at: sim.geom(name), warmth: 0.1, square: 0 }));
    const disc = viz.zone('disc', v(0.25, 0, 0.01), v(GOAL, 0, 0.01)), arrived = hold(0.7);
    const big = new BigMotor(viz, 0.21), lead = viz.line('electric', { width: 0.005, shadow: false });
    const above = v(0, 0, 0);
    const gauge = hud.gauge({ label: 'Knee coils', unit: '%', min: 0, max: 100, digits: 0, color: 'danger' });
    const plot = hud.plot({ label: 'Knee torque', unit: 'N m', min: 0, max: 100, seconds: 6, lines: [{ label: 'left', color: 'torque' }, { label: 'right', color: 'signal' }] });
    let over = false, won = false, warned = false, cleared = 0;
    const coils = { left: 0, entered: 0, top: 0 }; // warmth behind the first roof, in front of the second one, and at most from there on
    return {
      warmth: () => Math.max(knees[0].warmth, knees[1].warmth),
      robot,
      step(dt) {
        robot.crouch = controls.duck.value ? DUCK : 0;
        robot.command.forward = controls.walk.value && !over && robot.com.x < GOAL ? SPEED : 0;
        robot.holdLine(0);
        if (won) cheer.step(dt);
        robot.step();
        plot.push(Math.abs(knees[0].motor.torque), Math.abs(knees[1].motor.torque));
        for (const knee of knees) {
          const { load, torque } = knee.motor;
          knee.square += (torque * torque - knee.square) * (dt / 0.5);
          knee.warmth = Math.min(1, knee.warmth + (WARM * load * load - COOL * knee.warmth) * dt);
          if (knee.warmth < 1 || over) continue;
          over = true;
          knee.motor.enabled = false; // the driver switches off, and the leg folds
          sfx('whoosh');
          fail('A knee motor burnt out: bent knees for too long. Stand tall to cool it.');
        }
        if (over) return;
        const hot = Math.max(knees[0].warmth, knees[1].warmth);
        if (hot > 0.75 && !warned) { warned = true; tell('The coils are nearly burnt. Stand tall as soon as the roof ends.'); }
        if (hot < 0.5) warned = false;
        if (sim.touching(robot.head, roofs[0]) || sim.touching(robot.head, roofs[1])) {
          over = true;
          sfx('thud');
          fail('It hit its head. Duck before the roof, and stay low until the end of it.');
        } else if (robot.fallen) { over = true; fail('It fell.'); }
        if (cleared < ROOFS.length && robot.com.x > ROOFS[cleared].to + 0.25) {
          cleared++;
          sfx('ding');
          if (cleared === 1) {
            tell('The next roof is just as long. Are the coils ready for it?');
            coils.left = coils.entered = hot;
          }
        }
        if (cleared > 0) {
          if (robot.com.x < ROOFS[1].from - 0.1) coils.entered = Math.min(coils.entered, hot);
          else coils.top = Math.max(coils.top, hot);
        }
      },
      progress() {
        const there = !over && cleared === ROOFS.length && robot.com.x > GOAL - 0.2 && robot.mode === 'stand' && robot.lowered < 0.02;
        const share = arrived(there);
        disc.fill = share;
        if (share > 0.99) won = true;
        return over ? 0 : 0.9 * Math.min(1, Math.max(0, (robot.com.x - START) / (GOAL - 0.2 - START))) + 0.1 * share;
      },
      live(n) {
        const { motor, square, warmth } = knees[0].warmth > knees[1].warmth ? knees[0] : knees[1];
        n.T = Math.sqrt(square); // the average of a walking knee, which is what heats
        n.T_max = motor.fullLimit;
        n.H_max = WARM;
        n.H = WARM * (n.T / n.T_max) ** 2;
        n.warm = warmth;
        n.lose = COOL * warmth;
        Object.assign(n, coils);
      },
      frame() {
        const hotter = knees[0].warmth > knees[1].warmth ? knees[0] : knees[1];
        for (const knee of knees) viz.tint(knee.name, knee.motor.enabled ? heat(knee.warmth) : 0x30343a, 0.4);
        above.set(robot.com.x, 0.1, 1.58);
        big.update(above, hotter.motor.pos, hotter.motor.load, hotter.warmth);
        above.z -= 0.24;
        lead.set(above, hotter.at.pos);
        gauge.set(100 * hotter.warmth);
        balance.update();
        face.update();
        if (cleared === ROOFS.length && robot.com.x > GOAL - 0.2) face.face.mood = 'happy';
        else if (hotter.warmth > 0.75 && !robot.fallen) face.face.mood = 'worried';
      },
    };
  },
  *solution(s) {
    const { robot, warmth } = s.run;
    s.say('Duck just before the roof: the bent knees draw a lot of current.');
    yield s.hold('walk', () => robot.com.x > -1.33);
    yield s.all(s.set('duck', true), s.hold('walk', () => robot.com.x > -0.25));
    yield s.set('duck', false);
    s.say('Stand tall and wait. Almost no torque, so the coils cool.');
    yield s.until(() => warmth() < 0.25, 20);
    s.say('Now the second roof, with cool motors.');
    yield s.set('duck', true);
    yield s.wait(0.3);
    yield s.hold('walk', () => robot.com.x > 1.05);
    yield s.set('duck', false);
    yield s.hold('walk', () => robot.com.x > GOAL - 0.08);
    yield s.wait(4);
  },
});
