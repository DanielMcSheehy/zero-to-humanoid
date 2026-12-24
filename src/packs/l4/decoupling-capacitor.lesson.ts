import { battery, clamp, defineLesson, ease, face, mix, num, rings, tick, wire } from '@lesson';
import type { P, Pen } from '@lesson';

// The wire of the game: 3.3 V, half a metre, 4 ohms per metre. Below 2.6 V a chip forgets everything.
const SUPPLY = 3.3, RESET = 2.6, OHM = 4, LONG = 0.5;
const LEFT = -4.3, SPAN = 17.2, BOARD = -3.4, VOLT = 2.7, ZERO = 1.25; // from metres and volts to the picture; the line of volts starts at ZERO volts
const at = (metres: number) => LEFT + SPAN * metres;
const high = (volts: number) => BOARD + 0.55 + (volts - ZERO) * VOLT;
/** A gulp every `every` seconds: from 0 to 1 and back. */
const gulp = (t: number, every: number, long = 0.8) => { const s = t % every - 0.8; return ease(s, 0, 0.1) * (1 - ease(s, long, long + 0.1)); };

/** The board: battery on the left, a chip at the end of a long thin wire. */
function board(p: Pen, t: number, amps: number): void {
  p.box(0.1, BOARD - 0.25, 11.4, 0.5, { fill: 'mint', round: 0.12 });
  wire(p, [[LEFT, BOARD + 0.12], [at(LONG), BOARD + 0.12]], { color: 'brass', width: 0.12, flow: t * 0.06 + amps * t * 0.2, beads: 8 });
  battery(p, -5.05, BOARD + 0.95, { size: 1.9 });
}
/** The line of volts above the wire, like a washing line: it hangs from what holds it up. */
function volts(p: Pen, points: readonly P[], low: number): void {
  const line = points.map(([m, v]): P => [at(m), high(v)]), end = line[line.length - 1];
  p.area([[line[0][0], high(ZERO)], ...line, [end[0], high(ZERO)]], 'electric', 0.16);
  p.line([[-5.8, high(RESET)], [5.8, high(RESET)]], 'danger', { width: 0.09, dash: true });
  p.label('reset', -5.1, high(RESET), 'danger', 'down');
  p.line(line, 'electric', { width: 0.2 });
  p.disc(end[0], end[1], 0.22, { fill: low < RESET ? 'danger' : 'electric' });
}
/** The chip, with a face on it. */
function brain(p: Pen, x: number, y: number, mood: 'calm' | 'happy' | 'dizzy', size = 1.6): void {
  for (const s of [-0.3, 0, 0.3]) p.line([[x + s * size, y - 0.62 * size], [x + s * size, y + 0.62 * size]], 'steel', { width: 0.12 });
  p.box(x, y, size, size, { fill: 'rubber', round: 0.12 });
  face(p, x, y, size * 0.8, mood);
}
/** A small tank of charge, standing on the wire. `level` from 0 to 1. */
function tank(p: Pen, x: number, y: number, w: number, h: number, level: number): void {
  p.line([[x, y], [x, y + 0.4]], 'brass', { width: 0.14 });
  p.box(x, y + 0.4 + h / 2, w, h, { fill: '#e4eef6', round: 0.14 });
  p.box(x, y + 0.5 + ((h - 0.2) * level) / 2, w - 0.2, (h - 0.2) * level, { fill: 'electric', round: 0.05, thick: 0 });
}

export default defineLesson({
  symbols: {
    V_lost: { name: 'lost volts', color: 'danger', unit: 'V', digits: 2 },
    I: { name: 'gulp', color: 'electric', unit: 'A', digits: 1 },
    r: { name: 'wire', unit: 'Ω/m' },
    d: { name: 'distance', color: 'signal', unit: 'cm', times: 100 },
  },

  steps: [
    {
      say: 'The battery is full. Yet this chip forgets everything, again and again: each {I:gulp} of current pulls the volts down at its end of the wire.',
      alt: 'A battery feeds a chip through a long thin wire. A line above the wire shows the volts. When the chip gulps, the far end of the line falls below a red mark and the chip restarts.',
      seconds: 6,
      still: 1.4,
      draw(p, t) {
        const k = gulp(t, 3), low = SUPPLY - k * OHM * LONG, since = t % 3 - 0.85, dead = since > 0 && since < 1.7;
        p.floor(BOARD - 0.5);
        board(p, t, k);
        volts(p, [[0, SUPPLY], [LONG, low]], low);
        brain(p, at(LONG) + 0.55, BOARD + 0.7, dead ? 'dizzy' : 'happy', 1.6);
        p.label('3.3 V', at(0.02), high(SUPPLY), 'electric', 'up');
        p.label(`${num(low, 1)} V`, at(LONG), high(low), low < RESET ? 'danger' : 'electric', 'up');
        if (since > 0.85 && dead) p.label('Who am I?', at(LONG), BOARD + 1.5, 'danger', 'up');
      },
    },
    {
      say: 'A {I:capacitor} is a small tank of charge. The thin wire fills it slowly. When the chip gulps, the tank pours fast.',
      alt: 'A thin wire fills a glass tank drop by drop. Next to it a chip takes a sudden gulp: many drops rush from the tank into the chip, and the level in the tank falls. Then the thin wire fills it up again.',
      seconds: 7,
      still: 2.7,
      draw(p, t) {
        const s = t, pour = ease(s, 2, 2.2) * (1 - ease(s, 3.1, 3.3)), level = 0.9 - 0.42 * clamp((s - 2.1) / 1.1) + 0.42 * clamp((s - 3.3) / 3.4), y = -1.6;
        p.mat();
        wire(p, [[-5.7, y], [-1.7, y]], { color: 'brass', width: 0.12, flow: t * 0.14, beads: 5 });
        p.box(-0.2, 1.1, 3, 6, { fill: '#e4eef6', round: 0.25 });
        p.box(-0.2, -1.75 + 2.85 * level, 2.7, 5.7 * level, { fill: 'electric', round: 0.08, thick: 0 });
        p.box(-0.2, -1.95, 3.2, 0.4, { fill: 'player', round: 0.12 });
        p.box(-0.2, 4.15, 3.2, 0.4, { fill: 'player', round: 0.12 });
        p.box(2.2, y, 1.9, 0.75, { fill: 'brass', round: 0.08 });
        for (let i = 0; i < 12; i++) {
          const k = (t * 1.6 + i / 12) % 1;
          p.fade(pour, () => p.disc(mix(1.4, 3.3, k), y + 0.2 * Math.sin(i * 2.6), 0.14, { fill: 'electric', thick: 0 }));
        }
        brain(p, 4.3, y, 'happy', 2.3);
        if (pour > 0.3) p.label('gulp!', 4.3, y + 1.5, 'electric');
        p.label('thin wire: slow', -3.9, y - 0.2, 'electric', 'down');
        p.label(pour > 0.3 ? 'pours' : level > 0.88 ? 'full' : 'fills up again', -1.8, 2.4, 'electric', 'left');
      },
    },
    {
      say: 'The tank holds the line of volts up where it stands. Only the bare wire behind it sags. Move the tank along the wire!',
      alt: 'The line of volts stays flat from the battery to the tank, and slopes down from the tank to the chip. The closer the tank is to the chip, the shorter the slope and the fewer volts are lost.',
      seconds: 4,
      still: 1.4,
      drag: { d: { label: 'Tank to chip', min: 0.02, max: 0.45, value: 0.42, step: 0.01, at: ({ d }) => [at(LONG - d), BOARD + 3.15] } },
      numbers: ({ d }) => ({ I: 1, r: OHM, V_lost: OHM * d }),
      formula: 'V_lost = I * r * d',
      twice: 'Twice the {d:distance}: twice the {V_lost:lost volts}. Twice the {I:gulp} does the same.',
      draw(p, t, { d, V_lost }) {
        const k = gulp(t, 2, 0.95), low = SUPPLY - k * V_lost, dead = SUPPLY - V_lost < RESET && t % 2 > 0.85, x = LONG - d;
        p.floor(BOARD - 0.5);
        board(p, t, 0);
        volts(p, [[0, SUPPLY], [x, SUPPLY], [LONG, low]], low);
        p.line([[at(x), BOARD + 2.6], [at(x), high(SUPPLY)]], '#8d97ad', { width: 0.06, dash: true });
        tank(p, at(x), BOARD + 0.1, 1.05, 2.2, 0.92 - 0.12 * k);
        brain(p, at(LONG) + 0.55, BOARD + 0.7, dead ? 'dizzy' : 'happy', 1.6);
        p.measure([at(x), BOARD - 0.85], [at(LONG), BOARD - 0.85], `${num(100 * d)} cm`, 'signal', { side: d < 0.12 ? 'left' : 'down' });
        if (k > 0.5) p.label(`lost ${num(V_lost, 2)} V`, at(LONG), high(low), 'danger', V_lost > 0.5 ? 'left' : 'up');
        if (t % 2 > 0.95 && !dead) tick(p, at(LONG) + 0.55, 4, t % 2 - 0.95, 0.5);
      },
    },
    {
      say: 'Real gulps last less than a millionth of a second: even {d:centimetres} count. In the game, compare: how big is the gulp, how long the wire?',
      alt: 'A circuit board from above. A processor and two smaller chips each have a ring of tiny capacitors close around them. When a chip gulps, its own capacitors light up.',
      seconds: 6,
      still: 3.3,
      draw(p, t) {
        p.mat();
        p.box(0, 0, 10.8, 8.6, { fill: '#2f7d6d', round: 0.35 });
        const parts = [[-2, 0.3, 3.6, 'CPU', 0], [3.4, 2.2, 1.8, 'IMU', 2], [3.4, -2.1, 1.8, 'CAN', 4]] as const;
        for (const [x, y, , ] of parts) p.line([[-4.9, -3.6], [x, -3.6], [x, y]], '#e2b866', { width: 0.1, alpha: 0.7 });
        for (const [x, y, size, name, start] of parts) {
          const now = Math.max(0, 1 - Math.abs(t - start - 1.1) / 0.8), n = size > 3 ? 5 : 2;
          for (let side = 0; side < 4; side++) p.at(x, y, { turn: (side * Math.PI) / 2 }, () => {
            for (let i = 0; i < n; i++) {
              const u = (i - (n - 1) / 2) * 0.68;
              p.box(size / 2 + 0.42, u, 0.5, 0.36, { fill: 'steel', round: 0.05, thick: 0.05 });
              p.box(size / 2 + 0.42, u, 0.26, 0.36, { fill: now > 0.15 ? 'electric' : 'card', round: 0, thick: 0 });
              if (now > 0.05) p.line([[size / 2 + 0.2, u], [size / 2 - 0.35 * now, u]], 'electric', { width: 0.12, alpha: now });
            }
          });
          p.box(x, y, size, size, { fill: 'rubber', round: 0.12 });
          p.text(name, x, y, { size: size > 3 ? 0.9 : 0.55, color: 'white' });
          if (now > 0.3) rings(p, x, y, t, { r: size * 0.35, color: 'electric' });
        }
        p.box(-4.75, -3.6, 0.7, 0.9, { fill: 'graphite', round: 0.08 });
        p.label('capacitors', -2, 2.75, 'electric', 'up');
      },
    },
  ],

  live: {
    formula: 'V_lost = I * r * d',
    say: ({ shown, left }) => (left ? `${['Top', 'Middle', 'Bottom'][shown]} chip, no tank. It can spare {danger:0.7 V}.` : 'Nobody forgot anything.'),
  },
  won: ({ gulp, wire, spare }) => `The last chip that you left without a tank gulped {I:${num(gulp, 1)} A} over {d:${num(100 * wire)} cm}. That lost {V_lost:${num(spare, 2)} V}, less than the 0.7 V it can spare. The other two would have lost more.`,
});
