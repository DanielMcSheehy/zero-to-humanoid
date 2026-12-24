import { DEG, cross, defineLesson, ease, num, tick } from '@lesson';
import type { P } from '@lesson';
import { scaraTop } from './l8a-serial-lesson.ts';

const BASE: P = [-0.2, 1.5], L1 = 2.7; // picture units; the game links are 25 cm and 22 cm

export default defineLesson({
  symbols: {
    a: { name: 'shoulder', color: 'player', unit: '°', times: 1 / DEG },
    F: { name: 'press', color: 'force', unit: 'N' },
    T: { name: 'shoulder motor', color: 'torque', unit: 'N·m', digits: 1 },
    L_1: { name: 'link 1', unit: 'cm', times: 100 },
    L_2: { name: 'link 2', unit: 'cm', times: 100 },
    r: { name: 'reach', color: 'goal', unit: 'cm', times: 100 },
  },
  steps: [
    {
      say: 'A chip must click into the board. A press from above. An arm that sags would miss the socket.',
      alt: 'A SCARA holds a chip over a board. A floppy arm bends and misses. The SCARA stays stiff and the chip clicks in.',
      seconds: 10,
      still: 8,
      draw(p, t) {
        const sag = t < 4.2, press = ease(t, 4.6, 6.4), bend = sag ? 0.55 : 0;
        p.floor(-4.1);
        p.box(1.8, -3.15, 5.4, 0.28, { fill: 'sky', round: 0.06 });
        p.box(2.5, -2.85, 0.7, 0.22, { fill: 'goal', round: 0.05, thick: 0 });
        p.box(-3.4, -1.6, 1.2, 3.4, { fill: 'mint', round: 0.16 });
        p.bar([-3.4, 0.2], [1.4, 0.2], 0.32, { fill: 'sky' });
        p.disc(-3.4, 0.2, 0.28, { fill: 'graphite' });
        p.disc(1.4, 0.2, 0.26, { fill: 'graphite' });
        p.bar([1.4, 0.2], [1.4 + bend, -1.5 - 1.1 * press], 0.16, { fill: sag ? 'danger' : 'steel' });
        p.box(1.4 + bend, -1.75 - 1.1 * press, 0.55, 0.22, { fill: 'graphite', round: 0.05 });
        if (sag && t > 1.6) cross(p, 2.5, -1.6, t - 1.6, 0.5);
        if (!sag && press > 0.9) tick(p, 2.5, -1.6, t - 6.5, 0.5);
        p.label(sag ? 'sags: miss' : 'stiff down', 3.4, 2.8, sag ? 'danger' : 'goal');
      },
    },
    {
      say: 'Two joints swing the hand {velocity:flat and fast}. A third joint slides straight down. Height stays put while it swings.',
      alt: 'Seen from above, the arm swings over the board. From the side, a quill drops straight down onto a chip.',
      seconds: 11,
      still: 6.5,
      draw(p, t) {
        const a = -70 * DEG + 50 * DEG * ease(t, 0.4, 4.2), down = ease(t, 5, 7.4);
        p.mat();
        scaraTop(p, [-2.6, 0.4], a, 80 * DEG);
        p.box(2.8, 0.2, 3.4, 5.6, { fill: 'white', round: 0.2, thick: 0 });
        p.box(2.8, -2.2, 2.6, 0.35, { fill: 'sky', round: 0.06 });
        p.bar([2.8, 1.6], [2.8, 1.6 - 2.6 * down], 0.18, { fill: 'steel' });
        p.disc(2.8, 1.45 - 2.6 * down, 0.22, { fill: 'rubber' });
        p.label('from above', -2.6, 3.5, 'signal');
        p.label('from the side', 2.8, 3.5, 'signal');
      },
    },
    {
      say: 'Turn the {a:shoulder}. The hand rides a circle. It does not go up or down: this arm lives on one flat plane.',
      alt: 'A SCARA seen from above. A yellow knob turns the shoulder and the hand follows a round arc.',
      drag: { a: { label: 'Shoulder', min: -110 * DEG, max: -10 * DEG, value: -80 * DEG, step: DEG, at: ({ a }) => [BASE[0] + 1.5 * Math.cos(a), BASE[1] + 1.5 * Math.sin(a)] } },
      numbers: ({ a }) => ({ a, L_1: 0.25, L_2: 0.22, r: 0.25 + 0.22 }),
      draw(p, _, { a }) {
        p.mat();
        p.arc(...BASE, L1, -110 * DEG, -10 * DEG, 'white', { width: 0.08 });
        const hand = scaraTop(p, BASE, a, 75 * DEG);
        p.disc(1.8, -2.4, 0.28, { fill: 'goal' });
        p.label(`${num(a / DEG)}°`, BASE[0] - 0.2, BASE[1] + 1.15, 'player', 'up');
        p.label('hand', hand[0], hand[1] - 0.55, 'goal', 'down');
      },
    },
    {
      say: 'Press down: {F:the force} goes into the bearings. The {T:shoulder motor} hardly feels it. Push sideways, and it does.',
      alt: 'A down arrow on the quill, and a small violet twist at the shoulder. Then a sideways push, and the twist grows.',
      seconds: 10,
      still: 3.4,
      rule: 'Press down: the force goes into the bearings, not the shoulder motor.',
      numbers: (_, t) => ({ F: t < 4.5 ? 45 : 12, T: t < 4.5 ? 0.2 : 4.5 }),
      draw(p, t, { F, T }) {
        const side = t >= 4.5, wag = 8 * DEG * Math.sin(t * 3);
        p.floor(-4.1);
        const hand = scaraTop(p, [-1.6, -0.4], -40 * DEG + wag, 70 * DEG);
        p.twist(BASE[0] - 1.4, BASE[1] - 1.9, 0.9, 200 * DEG, T * 28 * DEG, 'torque', { width: 0.22 });
        if (!side) p.arrow(hand[0], hand[1] + 0.2, 0, -1.6 - 0.6 * Math.abs(Math.sin(t * 4)), 'force', { width: 0.28 });
        else p.arrow(hand[0], hand[1], 1.6 + 0.5 * Math.abs(Math.sin(t * 4)), 0, 'force', { width: 0.28 });
        p.label(`${num(F)} N`, hand[0] + (side ? 1.4 : 0.5), hand[1] + (side ? 0.5 : -1.5), 'force', side ? 'right' : 'down');
        p.label(`${num(T, 1)} N·m`, BASE[0] - 1.4, BASE[1] - 3.1, 'torque', 'down');
      },
    },
    {
      say: 'SCARA arms place parts on boards all day. In the game, turn joints for chip 1, then drag. Pick the elbow that clears the tall part.',
      alt: 'A tall post beside a socket. One elbow hits it. The other elbow reaches the same socket from the other side.',
      seconds: 8,
      still: 5.8,
      draw(p, t) {
        const other = t > 4;
        p.mat();
        p.disc(2.3, -1.6, 0.42, { fill: 'rose' });
        p.box(1.5, -2.5, 0.7, 0.35, { fill: 'goal', round: 0.06, thick: 0 });
        scaraTop(p, BASE, other ? -20 * DEG : -55 * DEG, other ? -80 * DEG : 85 * DEG);
        if (!other && t > 1.5) cross(p, 2.3, -0.7, t - 1.5, 0.5);
        if (other) tick(p, 1.5, -1.6, t - 4.4, 0.5);
        p.label(other ? 'other elbow' : 'blocked', 3.5, 3.3, other ? 'goal' : 'danger');
      },
    },
  ],
  live: {
    say: ({ F, T }) => (F > 2 ? `Press {F:${num(F)} N}. Shoulder {T:${num(T, 1)} N·m}.` : 'Swing flat. Then press straight down.'),
  },
  won: ({ F, T }) => `The last chip clicked at {F:${num(F)} N}. The shoulder motor felt {T:${num(T, 1)} N·m}, because that press went down the quill, into the bearings.`,
});
