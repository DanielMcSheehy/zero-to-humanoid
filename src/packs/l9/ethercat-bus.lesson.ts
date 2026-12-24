import { along, clamp, cross, defineLesson, ease, mix, num, robot, tick } from '@lesson';
import type { P, Pen } from '@lesson';

const N = 10; // joints, as in the game
const xOf = (joint: number) => -4.05 + (joint - 1) * 1.05; // joints 1 to 10 side by side

function computer(p: Pen, x: number, y: number, size = 1): void {
  p.box(x, y, 1.15 * size, 1.35 * size, { fill: 'signal', round: 0.16 });
  p.box(x, y + 0.12 * size, 0.75 * size, 0.55 * size, { fill: '#8ff3ff', round: 0.08, thick: 0 });
}
/** One joint with its number. `live` from 0 to 1 lights it up; `dead` paints it red. */
function joint(p: Pen, x: number, y: number, name: number, live: number, dead = false, r = 0.4): void {
  p.disc(x, y, r, { fill: dead ? 'danger' : 'graphite' });
  if (live > 0) p.fade(live, () => p.disc(x, y, r, { fill: 'electric' }));
  p.text(String(name), x, y - 0.02, { size: r * 1.05, color: 'white' });
}
/** A bar that fills up in one thousandth of a second. */
function millisecond(p: Pen, y: number, share: number, color: 'danger' | 'goal'): void {
  p.box(0, y, 10.4, 0.62, { fill: 'white', round: 0.2 });
  const w = 10.1 * clamp(share);
  if (w > 0.03) p.box(-5.05 + w / 2, y, w, 0.36, { fill: color, round: 0.12, thick: 0 });
}
/** A data frame on its way, with one wagon for every joint it visits. */
const frame = (p: Pen, [x, y]: P, r = 0.24) => p.disc(x, y, r, { fill: 'player', thick: 0.06 });

/** The way of the cable around the robot of the last step: down one side, up the other, back to the chest. */
const AROUND: readonly P[] = [[0, -0.35], [-1.85, 0.35], [-3.3, -0.75], [-0.85, -2], [-0.85, -2.9], [-0.85, -3.8], [0.85, -3.8], [0.85, -2.9], [0.85, -2], [3.3, -0.75], [1.85, 0.35], [0, -0.35]];

export default defineLesson({
  symbols: {
    n: { name: 'joints with data', color: 'goal' },
    a: { name: 'fed from the front', color: 'electric' },
    b: { name: 'fed from the back', color: 'electric' },
  },
  steps: [
    {
      say: 'On a CAN bus every order and every answer is a message of its own. They queue. After 1 millisecond, 4 of 10 joints are done.',
      alt: 'A computer and ten joints in a row on one wire. Messages run out and back one after another. A bar below fills up when only four joints have lit up, and a red cross appears.',
      seconds: 8,
      still: 6.9,
      draw(p, t) {
        const y = 1.3, s = clamp(t / 6.4) * 4, now = Math.min(3, Math.floor(s)), k = s - now;
        p.mat();
        p.line([[-5.2, y - 1], [xOf(N), y - 1]], 'graphite', { width: 0.14 });
        for (let i = 1; i <= N; i++) {
          p.line([[xOf(i), y - 1], [xOf(i), y]], 'graphite', { width: 0.1 });
          joint(p, xOf(i), y, i, s >= i ? 1 : 0);
        }
        p.line([[-5.2, y - 1], [-5.2, y]], 'graphite', { width: 0.1 });
        computer(p, -5.2, y + 0.1);
        if (t < 6.4) {
          const out = k < 0.5, way: P[] = [[-5.2, y - 1], [xOf(now + 1), y - 1], [xOf(now + 1), y - 0.4]], at = along(way, out ? k * 2 : 2 - k * 2);
          frame(p, at);
          p.label(out ? `order ${now + 1}` : `answer ${now + 1}`, at[0], at[1] - 0.2, 'signal', 'down');
        }
        millisecond(p, -3.2, t / 6.4, 'danger');
        p.label('1 millisecond', 3.4, -3.6, 'danger', 'down');
        cross(p, 4.2, 3.2, t - 6.5, 0.6);
      },
    },
    {
      say: 'EtherCAT sends one frame, like a train. It never stops. Each joint takes out its order and puts in its answer as the train runs through.',
      alt: 'A train with three wagons rolls past three joints. When wagon 1 passes joint 1, a dark order goes up and a green answer drops in. The same happens at joints 2 and 3.',
      seconds: 9,
      still: 3.35,
      draw(p, t) {
        const rail = -2.1, speed = 1.9, front = -6 + speed * t, gap = 2.15;
        p.floor(rail - 0.62);
        [-3.6, 0, 3.6].forEach((x, i) => {
          // Wagon i + 1 runs under joint i + 1 at this moment.
          const wagon = front - i * gap, when = t + (x - wagon) / speed, up = ease(t, when - 0.35, when), down = ease(t, when, when + 0.35);
          p.box(x, 2.1, 2, 2, { fill: 'shell', round: 0.4 });
          joint(p, x, 2.1, i + 1, down, false, 0.7);
          p.box(x, 0.72, 0.9, 0.75, { fill: 'graphite', round: 0.1 });
          const seat = rail + 0.83;
          p.bleed(() => {
            p.box(wagon, rail + 0.2, 1.95, 0.62, { fill: 'player', round: 0.12 });
            for (const side of [-0.6, 0.6]) p.disc(wagon + side, rail - 0.3, 0.27, { fill: 'graphite' });
            p.text(String(i + 1), wagon, rail + 0.18, { size: 0.5 });
            if (up < 1) p.box(mix(wagon, x, up), mix(seat, 1.1, up), 0.6, 0.6, { fill: 'signal', round: 0.08 });
            if (down > 0) p.disc(mix(x, wagon, down), mix(1.1, seat, down), 0.32, { fill: 'goal' });
          });
          // Name both parcels where they change hands.
          if (up > 0 && down < 0.5) p.label('order', x - 0.35, mix(seat, 1.1, up), 'signal', 'left');
          else if (down >= 0.5 && t < when + 1.1) p.label('answer', Math.min(4.6, wagon + 0.35), seat, 'goal', 'right');
        });
      },
    },
    {
      say: 'Out through all ten and back takes about 0.02 milliseconds. So 1000 times a second, every joint gets a fresh order at the same moment.',
      alt: 'The same ten joints. One frame runs out through all of them and back, and they all light up. The bar of one millisecond has only a thin green slice at its left end.',
      seconds: 7,
      still: 5.6,
      draw(p, t) {
        const y = 1.3, out = ease(t, 0.5, 2.4), back = ease(t, 2.4, 4.3), at = mix(mix(-5.2, xOf(N), out), -5.2, back);
        p.mat();
        p.line([[-5.2, y], [xOf(N), y]], 'electric', { width: 0.18 });
        for (let i = 1; i <= N; i++) joint(p, xOf(i), y, i, t < 2.4 ? clamp((at - xOf(i)) / 0.3) : 1);
        computer(p, -5.2, y + 0.1);
        if (back < 1 && t > 0.5) frame(p, [at, y + (t < 2.4 ? 0.62 : -0.62)], 0.28);
        millisecond(p, -3.2, 0.02 * clamp((t - 0.5) / 3.8), 'goal');
        if (t > 4.3) p.label('all ten: 0.02 ms', -4.9, -2.8, 'goal', 'up');
        p.label('1 millisecond', 3.4, -3.6, 'signal', 'down');
        tick(p, 4.2, 3.2, t - 4.4, 0.6);
      },
    },
    {
      say: 'Cables break. Move the break: on a line, every joint behind it goes {danger:limp}. Close the line to a ring, and data comes from both ends.',
      alt: 'Two rows of ten joints with the same broken cable. In the upper row all joints after the break are red. In the lower row a second cable feeds them from the other end, and all are lit.',
      seconds: 4,
      still: 1.2,
      drag: { a: { label: 'Break after joint', min: 1, max: 9, value: 2, step: 1, at: ({ a }) => [(xOf(a) + xOf(a + 1)) / 2, 0.35] } },
      numbers: ({ a }) => ({ b: N - a, n: N }),
      formula: 'n = a + b',
      twice: 'Twice as far along: twice as many {a:fed from the front}, fewer {b:from the back}. Still all ten.',
      draw(p, t, { a, b }) {
        const cut = (xOf(a) + xOf(a + 1)) / 2;
        const row = (y: number, ring: boolean) => {
          p.line([[-5.2, y], [cut - 0.24, y]], 'electric', { width: 0.16 });
          p.line([[cut + 0.24, y], [xOf(N), y]], ring ? 'electric' : 'danger', { width: 0.16 });
          if (ring) p.line([[xOf(N), y], [xOf(N), y - 1.25], [-5.2, y - 1.25], [-5.2, y]], 'electric', { width: 0.16 });
          for (let i = 1; i <= N; i++) joint(p, xOf(i), y, i, i <= a || ring ? 1 : 0, i > a && !ring);
          computer(p, -5.2, y + 0.1);
          const k = 1 - Math.abs(((t / 2) % 1) * 2 - 1);
          frame(p, [mix(-5.2, xOf(a), k), y + 0.6], 0.2);
          if (ring) frame(p, along([[-5.2, y - 1.25], [xOf(N), y - 1.25], [xOf(N), y + 0.6], [xOf(a + 1), y + 0.6]], k), 0.2);
        };
        p.mat();
        row(2.7, false);
        row(-1.9, true);
        // The same place breaks in both rows.
        p.line([[cut, 3.4], [cut, -2.4]], 'danger', { width: 0.07, dash: true });
        p.label(`a line: ${a} of 10`, -2.6, 3.9, 'danger', 'up');
        p.label(`a ring: ${a} + ${b} = 10`, -2.3, -3.5, 'goal', 'down');
      },
    },
    {
      say: 'Fresh orders 1000 times a second: that is how all joints of a humanoid balance as one body. In the game, see where the data stops.',
      alt: 'A robot stands with a cable that runs around its body through ten joints. A frame runs along it. Then the cable breaks at the feet. Two frames run, one from each end, and the robot keeps standing.',
      seconds: 9,
      still: 7,
      draw(p, t) {
        const broken = t > 4.5;
        p.floor(-4.4);
        robot(p, 0, -4.4, { size: 8.6, mood: broken && t < 5.4 ? 'worried' : t > 6.2 ? 'happy' : 'calm', left: [-2.6, -1.9], right: [2.6, -1.9] });
        if (!broken) p.line(AROUND, 'electric', { width: 0.15 });
        else {
          p.line([...AROUND.slice(0, 6), [-0.3, -3.8]], 'electric', { width: 0.15 });
          p.line([[0.3, -3.8], ...AROUND.slice(6)], 'electric', { width: 0.15 });
        }
        AROUND.slice(1, 11).forEach(([x, y]) => p.disc(x, y, 0.3, { fill: 'electric' }));
        computer(p, 0, -0.35, 0.8);
        if (!broken) frame(p, along(AROUND, (t / 4.5) % 1), 0.24);
        else {
          const k = 1 - Math.abs((((t - 4.5) / 2.25) % 1) * 2 - 1);
          frame(p, along(AROUND.slice(0, 6), k), 0.24);
          frame(p, along(AROUND.slice(6).reverse(), k), 0.24);
        }
        if (broken) p.label('broken here', 0, -4.2, 'danger', 'down');
        if (t > 6) p.label('still stands', 3.6, 3, 'goal', 'up');
      },
    },
  ],
  live: { formula: 'n = a + b', say: ({ n }) => (n < N ? 'A joint without data goes limp.' : 'Every joint gets fresh orders.') },
  won: ({ a, b }) => `The last cable broke behind joint ${num(a)}, but your ring was closed already: {a:${num(a)}} joints got their data from the front and {b:${num(b)}} from the back. The robot did not even notice.`,
});
