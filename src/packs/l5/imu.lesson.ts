import { DEG, TAU, defineLesson, ease, mix, num, robot, rover, spring, wheel } from '@lesson';
import type { P, Pen } from '@lesson';

/** A ball on springs in a box, as inside an accelerometer. `pull` is where the ball is drawn to, seen from the box; 1 is gravity. */
function ballBox(p: Pen, x: number, y: number, size: number, turn: number, pull: P): void {
  p.at(x, y, { turn, scale: size }, () => {
    const ball: P = [pull[0] * 0.38, pull[1] * 0.38];
    p.box(0, 0, 2, 2, { fill: 'graphite', round: 0.25 });
    p.box(0, 0, 1.7, 1.7, { fill: 'white', round: 0.15, thick: 0 });
    for (const wall of [[-0.85, 0], [0.85, 0], [0, 0.85], [0, -0.85]] as P[]) spring(p, wall, ball, { turns: 4, width: 0.2 });
    p.disc(...ball, 0.28, { fill: 'acceleration', thick: 0.05 });
  });
}

const DRIFT = 0.8; // degrees per second, as in the game
const ROAD = -1.5, EYE: P = [-2.9, 0.4], PLATE = 5.2; // where the beam starts, and x of the plate it should hit
const HALF = ((0.05 / 0.68) * (PLATE - EYE[0])); // half the plate, to the scale of the game
const level = (deg: number, x: number): P => [x, EYE[1] + (x - EYE[0]) * Math.tan(deg * DEG)];

export default defineLesson({
  symbols: {
    d: { name: 'drift', color: 'velocity', unit: '°/s', digits: 1 },
    t: { name: 'time unchecked', color: 'signal', unit: 's', digits: 1 },
    e: { name: 'off by', color: 'danger', unit: '°', digits: 1 },
  },
  steps: [
    {
      say: 'A walking robot must feel when it tips over, as you do with your eyes closed. It has a chip for that, the IMU, with two senses in it.',
      alt: 'A robot leans left and right. A magnifier shows the chip in its chest: a spinning part that feels turning, and a ball on springs that hangs down.',
      seconds: 6,
      still: 5.3,
      draw(p, t) {
        const phase = (t / 6) * TAU, lean = 15 * DEG * Math.sin(phase), rate = Math.cos(phase), x = -3.3, y = -4, tall = 2.45;
        const chest: P = [x - tall * Math.sin(lean), y + tall * Math.cos(lean)], lens: P = [2.75, 0.3];
        p.floor(y);
        robot(p, x, y, { size: 5.5, lean, mood: Math.abs(lean) > 12 * DEG ? 'worried' : 'calm' });
        p.box(...chest, 0.5, 0.4, { fill: 'rubber', turn: lean, round: 0.08 });
        p.line([chest, [lens[0] - 2, lens[1] + 2.2]], 'signal', { width: 0.06, dash: true });
        p.line([chest, [lens[0] - 2, lens[1] - 2.2]], 'signal', { width: 0.06, dash: true });
        p.disc(...lens, 3.1, { fill: 'graphite' });
        p.disc(...lens, 2.9, { fill: 'mint', thick: 0 });
        p.at(...lens, { turn: lean }, () => {
          p.box(0, 0, 4.9, 2.6, { fill: 'rubber', round: 0.25 });
          p.disc(-1.2, 0, 0.9, { fill: 'steel' });
          p.disc(-1.2, 0, 0.22, { fill: 'graphite', thick: 0 });
          p.twist(-1.2, 0, 0.62, 90 * DEG - rate * 1.1, rate * 2.2, 'velocity', { width: 0.24 });
        });
        ballBox(p, lens[0] + 1.2 * Math.cos(lean), lens[1] + 1.2 * Math.sin(lean), 0.95, lean, [-Math.sin(lean) * 1.3, -Math.cos(lean)]);
        p.label('gyroscope: turning', lens[0], lens[1] + 1.7, 'velocity', 'up');
        p.label('accelerometer: down', lens[0], lens[1] - 1.7, 'acceleration', 'down');
      },
    },
    {
      say: 'The ball of the {acceleration:accelerometer} hangs down, so it feels tilt. But when you shake a level box, the ball swings just the same.',
      alt: 'Two boxes with a ball on springs. One is tilted. The other stays level and is shaken to and fro. In both, the ball hangs at the same slant.',
      seconds: 7.2,
      still: 4.2,
      draw(p, t) {
        // Level, and pushed to and fro just hard enough that the ball hangs as in the tilted box: a = g tan(tilt). One metre is 2 units.
        const w = TAU / 2.4, a = 20 * DEG * Math.sin(w * t), x = 2.95 - (2 * 9.81 * Math.tan(a)) / w ** 2, floor = -2.9, y = 0.1;
        p.floor(floor);
        p.shape([[-3.9, floor], [-2.1, floor], [-3, y - 1.3]], { fill: 'stone', round: 0.1 });
        for (const side of [-1, 1]) wheel(p, x + side * 1.2, floor + 0.55, 0.55, -x / 0.55);
        ballBox(p, -3, y, 1.95, a, [-Math.sin(a), -Math.cos(a)]);
        ballBox(p, x, y, 1.95, 0, [-Math.tan(a), -1]);
        // What the ball calls "down", seen from its box.
        for (const [bx, turn] of [[-3, a], [x, 0]] as const) {
          p.at(bx, y, { turn }, () => p.line([[0, 1.9], [0, -1.9]], 'signal', { width: 0.06, dash: true, alpha: 0.5 }));
          p.at(bx, y, { turn: turn - a }, () => p.arrow(0, -0.3, 0, -2.3, 'acceleration', { width: 0.24 }));
        }
        const feels = `feels ${num(Math.abs(a) / DEG)}° of tilt`;
        p.label(feels, -3, y + 2.4, 'acceleration', 'up');
        p.label(feels, 2.95, y + 2.4, 'acceleration', 'up');
        p.label('really tilted', -3, floor - 0.5, 'goal', 'down');
        p.label('level, only shaken', 2.95, floor - 0.5, 'danger', 'down');
      },
    },
    {
      say: 'The {velocity:gyroscope} does not mind shaking. It feels only turning, and adds it up. But its tiny error adds up too.',
      alt: 'A rover aims a beam at a green plate. The longer it drives without a check, the further the beam tilts away from level, until it misses the plate.',
      drag: { t: { label: 'Time without a check', min: 0, max: 10, value: 9, step: 0.1, at: ({ t }) => [mix(-4.4, 4.4, t / 10), -3.7] } },
      numbers: ({ t }) => ({ d: DRIFT, e: DRIFT * t }),
      formula: 'e = d * t',
      twice: 'Twice the {t:time} without a check: twice as far {e:off}.',
      draw(p, time, { t, e }) {
        const hit = level(e, PLATE), missed = Math.abs(hit[1] - EYE[1]) > HALF, end = level(e, 5.9);
        p.floor(ROAD);
        p.bleed(() => { for (let i = -2; i < 4; i++) p.box(i * 4 - ((time * 2) % 4), ROAD - 0.14, 1, 0.12, { fill: 'white', round: 0.05, thick: 0 }); });
        p.box(PLATE, EYE[1], 0.2, 2 * HALF, { fill: 'goal', round: 0.08 });
        p.line([[PLATE, EYE[1] - HALF], [PLATE, ROAD]], 'graphite', { width: 0.1 });
        p.area([EYE, end, [5.9, EYE[1]]], 'velocity', 0.18);
        p.line([EYE, [5.9, EYE[1]]], 'goal', { width: 0.07, dash: true });
        p.line([EYE, missed ? end : hit], missed ? 'danger' : 'velocity', { width: 0.13 });
        rover(p, -4, ROAD, { size: 3, mood: missed ? 'dizzy' : 'calm', wheels: -time * 4 });
        p.label('level, says the gyroscope', 0.6, level(e, 0.6)[1] + 0.5, 'velocity', 'up');
        p.label('really level', 1.6, EYE[1] - 0.15, 'goal', 'down');
        p.label(`${num(e, 1)}° off`, 4.4, level(e, 4.4)[1] + 0.35, 'danger', 'up');
        p.line([[-4.4, -3.7], [4.4, -3.7]], '#aab4c8', { width: 0.2 });
        p.line([[-4.4, -3.7], [mix(-4.4, 4.4, t / 10), -3.7]], 'signal', { width: 0.2 });
        for (let s = 0; s <= 10; s += 2) p.text(`${s} s`, mix(-4.4, 4.4, s / 10), -4.45, { size: 0.42 });
      },
    },
    {
      say: 'So a robot needs both: one sense while it moves, and one to set it right at rest. In the game, you choose when to believe the {acceleration:accelerometer}.',
      alt: 'A rover drives: the arrow of the accelerometer swings wildly, the arrow of the gyroscope creeps away. The rover stands: the first arrow hangs still, and the second meets it.',
      seconds: 9,
      still: 5,
      draw(p, t) {
        const go = 1 - ease(t, 3.2, 3.8) + ease(t, 7.6, 8.2), road = 0.4, from: P = [0, -0.7];
        const shaken = go * 38 * DEG * Math.sin(t * TAU * 1.5), crept = 15 * DEG * ease(t, -2, 6) * (1 - ease(t, 5.2, 6.2));
        const rolled = 1.6 * Math.min(t, 3.5) + 1.6 * Math.max(0, t - 7.9);
        p.floor(road);
        p.bleed(() => { for (let i = -3; i < 5; i++) p.box(i * 2.5 - (rolled % 2.5), road + 0.04, 0.9, 0.16, { fill: 'stone', round: 0.08, thick: 0 }); });
        rover(p, 0, road + go * 0.06 * Math.abs(Math.sin(t * 14)), { size: 3.6, wheels: -rolled / 0.65, mood: go > 0.5 ? 'worried' : 'happy' });
        p.line([from, [from[0], from[1] - 3.7]], 'goal', { width: 0.08, dash: true });
        const hang = (a: number, color: 'velocity' | 'acceleration') => p.arrow(...from, 3.3 * Math.sin(a), -3.3 * Math.cos(a), color, { width: 0.26 });
        hang(crept, 'velocity');
        hang(shaken, 'acceleration');
        p.disc(...from, 0.2, { fill: 'rubber' });
        p.label('gyroscope', from[0] + 3.3 * Math.sin(crept) + 0.3, -3.2, 'velocity', 'right');
        p.label('accelerometer', -1.6, -3.2, 'acceleration', 'left');
        p.label(go > 0.5 ? 'driving: it shakes' : 'standing: all calm', -3.2, 3.6, go > 0.5 ? 'danger' : 'goal', 'up');
      },
    },
  ],
  live: {
    formula: 'e = d * t',
    say: ({ shaking }) => (shaking > 0.1 ? 'The {acceleration:accelerometer} is being shaken now.' : 'Still: the {acceleration:accelerometer} feels only gravity.'),
  },
  won: ({ worst, stops }) => `Between checks the {velocity:gyroscope} crept up to {e:${num(worst, 1)}°} off. You checked it ${stops === 1 ? 'once' : `${num(stops)} times`} while standing still, when the {acceleration:accelerometer} feels only gravity.`,
});
