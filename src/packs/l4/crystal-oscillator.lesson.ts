import { TAU, defineLesson, ease, head, mix, num } from '@lesson';
import type { P, Pen } from '@lesson';

const PLAY = 9 * (Math.PI / 180); // rad: the cup is wide enough for this much, as in the game
const TURNS = 6, TURN = 1.2; // turns to watch, s for each

/** A tuning fork of quartz. `sway` from -1 to 1, `gold` from 0, at the roots, to 1, at the tips. */
function fork(p: Pen, x: number, y: number, h: number, sway: number, gold: number): void {
  p.box(x, y - h * 0.1, h * 0.5, h * 0.24, { fill: 'sky', round: 0.1 });
  for (const side of [-1, 1]) {
    p.at(x + side * h * 0.16, y, { turn: -side * sway * 0.09 }, () => {
      p.box(0, h * 0.5, h * 0.13, h, { fill: 'sky', round: 0.08 });
      p.box(0, h * (0.3 + 0.6 * gold), h * 0.2, h * 0.13, { fill: 'brass', round: 0.05 });
    });
  }
}
/** A resistor-capacitor clock: a tank fills, tips over the line, and empties. */
function filling(p: Pen, x: number, y: number, w: number, h: number, beat: number): void {
  const level = 1 - Math.exp(-2.2 * (beat % 1));
  p.box(x, y + h / 2, w, h, { fill: 'white', round: 0.15 });
  p.box(x, y + (h * level) / 2 + 0.04, w - 0.25, Math.max(0.02, h * level), { fill: 'electric', round: 0.08, thick: 0 });
  p.line([[x - w / 2 - 0.2, y + h * 0.89], [x + w / 2 + 0.2, y + h * 0.89]], 'signal', { width: 0.07, dash: true });
}
function dial(p: Pen, x: number, y: number, r: number, seconds: number): void {
  p.disc(x, y, r, { fill: 'shell' });
  for (let i = 0; i < 12; i++) p.line([[x + 0.8 * r * Math.sin((i * TAU) / 12), y + 0.8 * r * Math.cos((i * TAU) / 12)], [x + 0.9 * r * Math.sin((i * TAU) / 12), y + 0.9 * r * Math.cos((i * TAU) / 12)]], 'graphite', { width: 0.06 });
  for (const [turn, length, width] of [[seconds / 43200, 0.45, 0.16], [seconds / 3600, 0.7, 0.1]]) p.line([[x, y], [x + length * r * Math.sin(turn * TAU), y + length * r * Math.cos(turn * TAU)]], 'graphite', { width });
  p.disc(x, y, 0.09 * r, { fill: 'danger', thick: 0 });
}

export default defineLesson({
  symbols: {
    r: { name: 'too fast', unit: '%', digits: 1, times: 100 },
    a: { name: 'angle turned', unit: '°', times: 360 / TAU },
    e: { name: 'drift', color: 'signal', unit: '°', times: 360 / TAU },
  },

  steps: [
    {
      say: 'Cut open a crystal, small as a grain of rice: a tuning fork of quartz. It swings 32,768 times a second, and the chip counts.',
      alt: 'A metal can, cut open, with a small tuning fork inside. The fork swings in slow motion. Every swing makes the same wave on a paper strip and adds one to a counter.',
      seconds: 8,
      still: 5.8,
      draw(p, t) {
        const beat = t * 1.25, sway = (s: number) => Math.sin(s * TAU);
        p.floor(-4.2);
        p.box(-3.4, 0.3, 3.7, 8, { fill: 'steel', round: 1.1 });
        p.box(-3.4, 0.3, 3.1, 7.4, { fill: '#e9f3fb', round: 0.9, thick: 0 });
        for (const side of [-1, 1]) p.line([[-3.4 + side * 0.6, -4.1], [-3.4 + side * 0.6, -2.6]], 'steel', { width: 0.2 });
        fork(p, -3.4, -2, 5, sway(beat), 0.9);
        p.box(2.2, 1.3, 6.9, 3.4, { fill: 'white', round: 0.2 });
        const line: P[] = [];
        for (let i = 0; i <= 120; i++) line.push([-1 + (i / 120) * 6.3, 1.3 + 1.1 * sway(beat - (i / 120) * 4)]);
        p.line(line.filter(([x]) => beat - ((x + 1) / 6.3) * 4 > 0), 'signal', { width: 0.12 });
        p.disc(-1, 1.3 + 1.1 * sway(beat), 0.2, { fill: 'signal' });
        p.box(2.2, -2.7, 4.6, 1.9, { fill: 'rubber', round: 0.15 });
        p.text(String(Math.floor(beat)), 2.2, -2.7, { size: 1.2, color: 'white' });
        p.label('swings counted', 2.2, -1.6, 'signal', 'up');
      },
    },
    {
      say: 'This clock ticks 6 % too fast. After one tick you see nothing. After 16 ticks it is a whole tick ahead: small errors add up.',
      alt: 'Two rows of tick marks run to the right, one true and one a little too close together. Lines join tick to tick and lean more and more.',
      seconds: 9,
      still: 8.4,
      draw(p, t) {
        const gap = 0.63, fast = gap * (16 / 17), from = -5.1, now = mix(from, from + 16 * gap, Math.min(1, t / 7.4)), top = 2.6, low = -1.9;
        p.mat();
        for (const [y, color] of [[top, 'goal'], [low, 'signal']] as const) {
          p.box(0, y + (y > 0 ? 0.55 : -0.55), 11.2, 1.1, { fill: 'white', round: 0.15 });
          p.line([[from, y], [now, y]], color, { width: 0.12 });
        }
        let count = 0;
        for (let i = 0; i <= 17; i++) {
          const a = from + i * gap, b = from + i * fast;
          if (i <= 16 && a <= now + 1e-6) {
            p.line([[a, top], [a, top + 0.75]], 'goal', { width: 0.14 });
            p.line([[a, top - 0.15], [b, low + 0.15]], 'danger', { width: 0.07, alpha: 0.35 + 0.65 * (i / 16) });
          }
          if (b <= now + 1e-6) {
            count = i;
            p.line([[b, low], [b, low - 0.75]], 'signal', { width: 0.14 });
          }
        }
        p.label(`true time: ${Math.floor((now - from) / gap + 1e-6)}`, -3.4, top + 1.15, 'goal', 'up');
        p.label(`fast clock: ${count}`, -3.4, low - 1.15, 'signal', 'down');
        if (now >= from + 16 * gap - 1e-6) p.label('one tick ahead', from + 16.5 * fast, low - 1.15, 'danger', 'down');
      },
    },
    {
      say: 'This robot turns blind, by its clock alone, and holds a cup under a ball. Set the clock, and watch the {e:drift} grow with every turn.',
      alt: 'A robot from above turns with a cup on its arm. With a clock that is 4 percent fast, the cup lands 14 degrees further ahead of the ball after each turn.',
      seconds: 8,
      still: 7.7,
      drag: { r: { label: 'Clock too fast', min: -0.04, max: 0.04, value: 0.04, step: 0.005, at: ({ r }) => ring(r * TURNS * TAU, 4.4) } },
      numbers: ({ r }, t) => {
        const a = Math.max(1, Math.min(TURNS, Math.floor(t / TURN))) * TAU;
        return { a, e: r * a };
      },
      formula: 'e = r * a',
      twice: 'Twice the turns: twice the {e:drift}. It never goes away by itself.',
      draw(p, t, { r, a, e }) {
        const turns = Math.min(TURNS, t / TURN), done = Math.floor(turns + 1e-6), angle = turns * TAU * (1 + r), last = Math.round(a / TAU);
        p.mat();
        p.arc(0, 0.3, 3.3, 0, TAU, 'white', { width: 0.07, alpha: 0.5 });
        if (done > 0) p.arc(0, 0.3, 2.55, -TAU / 4, -TAU / 4 + e, 'signal', { width: 0.2 });
        for (let i = 1; i <= done; i++) {
          const [x, y] = ring(r * i * TAU, 3.3), good = Math.abs(r * i * TAU) <= PLAY;
          p.fade(0.35 + 0.4 * (i / TURNS), () => p.disc(x, y, 0.5, { fill: good ? 'goal' : 'danger', thick: 0 }));
        }
        const cup = ring(angle, 3.3);
        p.bar([0, 0.3], cup, 0.26, { fill: 'steel' });
        p.disc(...cup, 0.62, { fill: 'mint' });
        p.disc(...cup, 0.46, { fill: '#6f9c88', thick: 0 });
        p.box(0, 0.3, 2.1, 1.7, { fill: 'shell', round: 0.4 });
        head(p, 0, 0.3, 1.1, done > 0 && Math.abs(e) > PLAY ? 'worried' : 'calm');
        p.disc(...ring(0, 3.3), 0.24, { fill: 'rose' });
        p.label('ball', r > 0 ? -0.55 : 0.55, -3, 'signal', r > 0 ? 'left' : 'right');
        if (done > 0) p.label(`turn ${last}: ${num((e * 360) / TAU)}°`, 0, 2.2, Math.abs(e) > PLAY ? 'danger' : 'goal', 'up');
      },
    },
    {
      say: 'A cheap clock fills a small tank with current and starts again. Warm, it fills more slowly. Quartz keeps its beat, cold or hot.',
      alt: 'Left a tank that fills and empties, right a quartz fork. As both get warm, the tank gets slower and loses minutes in a day. The fork stays within two seconds.',
      seconds: 9,
      still: 7.6,
      draw(p, t) {
        const warm = ease(t, 1.5, 6), late = mix(0, 0.01, warm);
        // The tank gets slower and slower: 1 % when warm, as on a real chip. The picture shows more of it.
        const beat = t - 3 * 0.05 * Math.max(0, t - 3.75) - 0.02 * t;
        p.floor(-4.2);
        for (const x of [-3, 3]) {
          p.box(x, -3.65, 4.4, 1.1, { fill: 'graphite', round: 0.15 });
          p.fade(0.15 + 0.85 * warm, () => p.box(x, -3.65, 3.6, 0.35, { fill: 'danger', thick: 0, round: 0.17 }));
          if (warm > 0.2) for (let i = 0; i < 3; i++) {
            const rise = (t * 0.6 + i / 3) % 1, wave: P[] = Array.from({ length: 9 }, (_, k): P => [x - 1.9 + (i % 2) * 3.8 + 0.12 * Math.sin(k * 0.9 + t * 4), -3 + rise * 1.3 + k * 0.08]);
            p.line(wave, 'danger', { width: 0.07, alpha: 0.6 * warm * (1 - rise) });
          }
        }
        filling(p, -3, -2.9, 1.9, 3.1, beat * 1.3);
        fork(p, 3, -2.4, 2.5, Math.sin(t * 1.3 * TAU), 0.9);
        dial(p, -3, 2.3, 1.45, 36000 - late * 86400);
        dial(p, 3, 2.3, 1.45, 36000);
        p.label(warm > 0.05 ? `${num(late * 1440)} min late a day` : 'on time', -3, 4, warm > 0.05 ? 'danger' : 'goal', 'up');
        p.label('2 s off a day', 3, 4, 'goal', 'up');
        p.label(`${num(mix(20, 60, warm))} °C`, 0, -3.6, 'danger', 'up');
      },
    },
    {
      say: 'Makers trim each fork with a speck of gold. Near the tips it slows the swing. In the game, see which way the {e:drift} runs, and how fast.',
      alt: 'Two forks swing side by side. The one with gold near its roots swings faster than the one with gold at its tips. Each writes its own wave.',
      seconds: 8,
      still: 6.4,
      draw(p, t) {
        p.floor(-4.2);
        [[-2.9, 0.05, 1.5], [2.9, 1, 1.1]].forEach(([x, gold, rate]) => {
          p.box(x, -3.7, 3.4, 1, { fill: 'graphite', round: 0.15 });
          fork(p, x, -2.45, 3.25, Math.sin(t * rate * TAU), gold);
          p.box(x, 3, 5.2, 1.9, { fill: 'white', round: 0.15 });
          const wave: P[] = [];
          for (let k = 0; k <= 160; k++) if ((k / 160) * 8 <= t + 0.05) wave.push([x - 2.4 + (k / 160) * 4.8, 3 + 0.65 * Math.sin((k / 160) * 8 * rate * TAU)]);
          p.line(wave, 'signal', { width: 0.09 });
          p.label(`swings: ${Math.floor(t * rate + 1e-6)}`, x, 4, 'signal', 'up');
        });
        p.label('gold low: faster', -2.9, 1.95, 'electric', 'down');
        p.label('gold high: slower', 2.9, 1.95, 'electric', 'down');
      },
    },
  ],

  live: { formula: 'e = r * a', every: 0.4, say: () => 'One mark is {e:8°}. One screw turn: one mark less per turn.' },
  won: ({ e, was }) => `The last fork ran ${num(Math.abs(was) * 100, 1)} % too ${was > 0 ? 'fast' : 'slow'}. You took that error out of every single turn, so after three turns the cup was only {e:${num(Math.abs((e * 360) / TAU))}°} off.`,
});

/** A point on a ring around the robot, `angle` ahead of the ball. */
function ring(angle: number, r: number): [number, number] {
  return [r * Math.sin(angle), 0.3 - r * Math.cos(angle)];
}
