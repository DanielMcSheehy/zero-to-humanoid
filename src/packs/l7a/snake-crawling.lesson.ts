import { clamp, DEG, defineLesson, ease, face, mix, num, tick, track } from '@lesson';
import type { P, Pen } from '@lesson';

interface Spot { x: number; y: number; a: number }
/** A line on the ground, drawn by its heading at each length. `start` is where length 0 lies. Returns the point at any length. */
function path(heading: (s: number) => number, from: number, to: number, [x0, y0]: P): (s: number) => Spot {
  const step = 0.02, table: Spot[] = [];
  let x = 0, y = 0;
  for (let s = from; s <= to; s += step) {
    const a = heading(s);
    table.push({ x, y, a });
    x += step * Math.cos(a);
    y += step * Math.sin(a);
  }
  const zero = table[Math.round(-from / step)], dx = x0 - zero.x, dy = y0 - zero.y;
  for (const spot of table) {
    spot.x += dx;
    spot.y += dy;
  }
  return (s) => table[clamp(Math.round((s - from) / step), 0, table.length - 1)];
}

interface Look { links?: number; size: number; wheels?: boolean; mood?: 'happy' | 'calm' | 'worried' | 'dizzy' }
/** The snake of the game from above. `at(i)` says where link i lies, 0 is the head. */
function snake(p: Pen, at: (i: number) => Spot, { links = 10, size, wheels = false, mood = 'calm' }: Look): void {
  for (let i = links - 1; i >= 0; i--) {
    const { x, y, a } = at(i);
    p.at(x, y, { turn: a, scale: size }, () => {
      if (i) p.disc(0.5, 0, 0.17, { fill: 'graphite', thick: 0.03 });
      if (wheels) for (const side of [-1, 1]) p.box(0, side * 0.36, 0.5, 0.13, { fill: 'rubber', round: 0.05, thick: 0.05 });
      p.box(0, 0, i ? 0.74 : 0.86, i ? 0.4 : 0.62, { fill: i === 0 ? 'shell' : i % 2 ? 'mint' : 'sky', round: 0.13, thick: 0.05 });
      if (!i) p.at(0.05, 0, { turn: -a }, () => face(p, 0, 0, 0.62, mood));
    });
  }
}
/** The line on the ground between two lengths. */
const drawn = (on: (s: number) => Spot, from: number, to: number): P[] => {
  const n = Math.max(1, Math.ceil((to - from) / 0.1));
  return Array.from({ length: n + 1 }, (_, i): P => {
    const { x, y } = on(from + ((to - from) * i) / n);
    return [x, y];
  });
};

// The same wave for the first and the fourth picture: 48 degrees to each side, as in the game.
const SWING = 48 * DEG, WAVE = 4.4, LINK = 0.62;
const wave = (s: number) => SWING * Math.cos((s / WAVE) * 2 * Math.PI);
const REAL = path(wave, -7, 13, [0, 0]);
/** How far one wave reaches along the ground, and how much shorter that is than the body in it. */
const REACH = REAL(WAVE).x - REAL(0).x, SHORT = REACH / WAVE;
const CREEP = 0.236 * SHORT; // m/s: the wave runs a link of 8.5 cm down the body every 0.36 s

const BIG = path((s) => SWING * Math.cos((s / 6) * 2 * Math.PI), -12, 12, [0, 0]);
const TURN = path((s) => 46 * DEG * Math.cos((s / 4) * 2 * Math.PI) + 88 * DEG * ease(s, 2, 9), -8, 14, [-3.6, -2.7]);

export default defineLesson({
  symbols: {
    v: { name: 'crawling speed', color: 'velocity', unit: 'cm/s', times: 100 },
    w: { name: 'wave speed', color: 'signal', unit: 'cm/s', times: 100 },
    s: { name: 'slip', color: 'danger', unit: 'cm/s', times: 100 },
  },

  steps: [
    {
      say: 'Snake robots crawl through rubble and pipes. With good grip, every part follows the {velocity:head} in one thin line. On ice, the wave only {danger:smears}.',
      alt: 'Two robot snakes from above. The upper one glides along a single wavy blue line. The lower one makes the same wave on ice, stays in its place, and wipes a wide red band.',
      seconds: 8,
      still: 6.4,
      draw(p, t) {
        const go = 0.84 * t;
        p.mat();
        // The upper one: its links follow each other on one line.
        const x0 = -1, top = 2.1, on = (s: number): Spot => { const q = REAL(s); return { x: q.x + x0, y: q.y + top, a: q.a }; };
        p.line(drawn(on, go - 9 * LINK, go), 'velocity', { width: 0.12 });
        p.line(drawn(on, -9 * LINK, go), 'velocity', { width: 0.12 });
        snake(p, (i) => on(go - i * LINK), { size: LINK, wheels: true, mood: 'happy' });
        // The lower one: the wave runs back through it, the body stays where it is.
        const back = go * SHORT, low = (s: number): Spot => { const q = REAL(s); return { x: q.x - back - 1.4 + 2.6, y: q.y - 2.7, a: q.a }; };
        const band = 0.62 * ease(t, 0, 3) + 0.14, from = -1.4 + 2.6 - 9 * LINK * SHORT - 0.3, to = 1.6;
        p.area([[from, -2.7 - band - 0.2], [to, -2.7 - band - 0.2], [to, -2.7 + band + 0.2], [from, -2.7 + band + 0.2]], 'danger', 0.3 * ease(t, 0, 2.5));
        snake(p, (i) => low(go - i * LINK), { size: LINK, mood: 'dizzy' });
        p.label('one line', -4.2, 3.6, 'velocity', 'up');
        p.label('on ice', -4.2, -1.3, 'danger', 'up');
      },
    },
    {
      say: 'Under its belly are wheels that roll lengthwise but {force:grip} sideways, much like the scales of a snake. Turn the link, and push it across.',
      alt: 'One link of the snake from above, with two wheels. An orange arrow pushes it from above. Lying straight across the push, it does not move. Turned by the player, it rolls away along its own direction, to the right.',
      seconds: 3.5,
      still: 2.4,
      drag: { a: { label: 'Turn the link', min: 0, max: 70, value: 0, step: 1, unit: '°', at: ({ a }) => [-1.6 + 3.1 * Math.cos(a * DEG), 1.3 - 3.1 * Math.sin(a * DEG)] } },
      draw(p, t, { a }) {
        // The push along the link is what moves it. The wheels hold against the rest.
        const angle = a * DEG, roll = 3.4 * Math.sin(angle) * ease(t, 0.5, 2.9), ux = Math.cos(angle), uy = -Math.sin(angle), x0 = -1.6, y0 = 1.3, x = x0 + roll * ux, y = y0 + roll * uy;
        p.mat();
        for (const side of [-1, 1]) if (roll > 0.05) p.line([[x0 - side * uy * 0.95, y0 + side * ux * 0.95], [x - side * uy * 0.95, y + side * ux * 0.95]], 'velocity', { width: 0.12, alpha: 0.6 });
        p.fade(0.3, () => p.box(x0, y0, 2.5, 1.1, { fill: 'sky', turn: -angle, round: 0.35, thick: 0 }));
        p.at(x, y, { turn: -angle }, () => {
          for (const side of [-1, 1]) p.box(0, side * 0.95, 1.5, 0.42, { fill: 'rubber', round: 0.14 });
          p.box(0, 0, 2.5, 1.1, { fill: 'sky', round: 0.35 });
        });
        p.arrow(x, y + 2.7, 0, -2, 'force', { width: 0.38 });
        // What the ground gives back: straight across the wheels.
        const grip = 2 * Math.cos(angle);
        p.arrow(x + uy * (1.35 + grip), y - ux * (1.35 + grip), -uy * grip, ux * grip, 'force', { width: 0.3, alpha: 0.55 });
        if (a > 3) p.arrow(x + 1.45 * ux, y + 1.45 * uy, 2.2 * Math.sin(angle) * ux, 2.2 * Math.sin(angle) * uy, 'velocity', { width: 0.3 });
        p.label('push', x - 0.2, y + 2.3, 'force', 'left');
        p.label('grip', x + uy * (1.35 + grip) - 0.2, y - ux * (1.35 + grip) + 0.2, 'force', 'left');
        const far = 3.4 * Math.sin(angle) * ux;
        p.label(a < 4 ? 'only grip: it stays' : far > 1.35 ? 'pushed down, goes right' : 'goes right, but little', 2.7, 3.2, a < 4 ? 'danger' : 'goal', 'up');
      },
    },
    {
      say: 'Along the wave, every slope gets such a push. The parts to the {signal:left and right} cancel, and the {force:forward} parts add up.',
      alt: 'A long snake glides along its line. On every slope an orange arrow pushes at a slant. Below, their forward parts are laid end to end and make one long arrow, and the parts to the sides cancel in pairs.',
      seconds: 9,
      still: 7.5,
      draw(p, t) {
        p.mat();
        const go = 0.5 * t, x0 = -3.85, top = 2.45, on = (s: number): Spot => { const q = BIG(s); return { x: q.x + x0, y: q.y + top, a: q.a }; };
        p.line(drawn(on, -1.6, go + 5.6), 'velocity', { width: 0.1, alpha: 0.6 });
        p.bleed(() => snake(p, (i) => on(go + 5.6 - i * 0.78), { size: 0.78, wheels: true, mood: 'happy', links: 12 }));
        // The steepest places are where the line crosses its middle. They stay where they are on the ground.
        const show = ease(t, 0.6, 1.2), long = 1.9;
        [3, 6].forEach((s, i) => {
          const { x, y, a } = on(s), up = a > 0 ? -1 : 1, nx = Math.abs(Math.sin(a)) * long, ny = up * Math.cos(a) * long;
          p.arrow(x - nx, y - ny, nx * show, ny * show, 'force', { width: 0.32 });
          const k = ease(t, 2 + 0.7 * i, 3 + 0.7 * i);
          if (k > 0) {
            p.arrow(mix(x - nx, -3 + nx * i, k), mix(y - ny, -2, k), nx - 0.04, 0, 'force', { width: 0.32 });
            p.arrow(mix(x, 2.9 + 0.55 * i, k), mix(y - ny, -2 - ny / 2, k), 0, ny, 'signal', { width: 0.24 });
          }
        });
        const sum = ease(t, 4.8, 5.6);
        if (sum > 0) p.arrow(-3, -3.2, 2 * Math.sin(SWING) * long * sum, 0, 'goal', { width: 0.44 });
        if (t > 3) p.label('forward', -3.1, -2, 'force', 'left');
        if (sum > 0.5) p.label('adds up', -3.1, -3.2, 'goal', 'left');
        if (t > 4) p.label('cancel', 3.45, -3, 'signal', 'down');
      },
    },
    {
      say: 'The {w:wave} runs back along the body. What does not {s:slip} away becomes {v:crawling speed}.',
      alt: 'A snake over a ruler. First on a smooth belly: the wave crest, marked with a flag, runs back and the snake stays. Then on wheels: the crest stays on its spot and the snake runs through it.',
      seconds: 10,
      still: 8.2,
      formula: 'v = w - s',
      twice: 'All {s:slip}: it dances on the spot. No slip: it is as fast as its {w:wave}.',
      numbers: (_, t) => {
        const s = CREEP * (t < 5 ? 0.92 : 0.1); // rounded to whole cm/s, both sums are right too
        return { w: CREEP, s, v: CREEP - s };
      },
      draw(p, t, { w, s, v }) {
        const grips = t >= 5, T = grips ? t - 5 : t, unit = LINK / 0.085, x0 = grips ? -1.1 : 0.9, y0 = 1.5;
        // The body moves by v, the crest of the wave by -s, both seen from the ground.
        const go = (0.236 * unit * T) * 0.75, slip = (s / w) * go * SHORT, on = (q: number): Spot => { const c = REAL(q); return { x: c.x + x0 - slip, y: c.y + y0, a: c.a }; };
        p.mat();
        for (let i = -5; i <= 5; i++) p.box(i, -1.25, 0.06, 0.35, { fill: 'white', thick: 0, round: 0.02 });
        p.box(0, -1.45, 10.6, 0.07, { fill: 'white', thick: 0, round: 0.02 });
        if (grips) p.bleed(() => p.line(drawn(on, -9 * LINK, go), 'velocity', { width: 0.12 }));
        snake(p, (i) => on(go - i * LINK), { size: LINK, wheels: grips, mood: grips ? 'happy' : 'dizzy' });
        // Its highest point, a quarter of a wave behind the start.
        let crest = on(-0.75 * WAVE);
        if (!grips && slip > 2.6) crest = on(0.25 * WAVE);
        p.line([[crest.x, crest.y + 0.35], [crest.x, -1.25]], 'signal', { width: 0.07, dash: true });
        p.disc(crest.x, crest.y + 0.45, 0.2, { fill: 'signal', thick: 0.04 });
        p.label(grips ? 'wave stays here' : 'wave runs off', crest.x, crest.y + 0.7, grips ? 'signal' : 'danger', 'up');
        const k = 22, y = -2.6;
        p.arrow(-4.6, y, w * k, 0, 'signal', { width: 0.34 });
        p.arrow(-4.6 + w * k, y - 1.1, -s * k, 0, 'danger', { width: 0.34 });
        p.arrow(-4.6, y - 1.1, v * k, 0, 'velocity', { width: 0.34 });
        p.label(`wave ${num(100 * w)} cm/s`, -4.6 + w * k, y, 'signal', 'right');
        p.label(grips ? `crawls ${num(100 * v)} cm/s` : `slips ${num(100 * s)} cm/s`, -4.6 + w * k, y - 1.1, grips ? 'velocity' : 'danger', 'right');
      },
    },
    {
      say: 'The body follows the {velocity:line} of the head. In the game, the wheels can turn too: watch which way they roll, and which way they {force:grip}.',
      alt: 'A snake seen from above crawls along its wavy line. The line bends to the left, and the whole snake follows it to a green spot. Below, a single link turns its wheels from along the body to across it.',
      seconds: 9,
      still: 6.8,
      draw(p, t) {
        const go = track(t, [[0, 0.5], [7.6, 10.8], [9, 10.8]]), end = TURN(10.8);
        p.mat();
        p.disc(end.x, end.y, 1.15, { fill: 'goal', thick: 0.04 });
        p.line(drawn(TURN, go, 10.8), 'white', { width: 0.08, dash: true, alpha: 0.7 });
        p.bleed(() => {
          p.line(drawn(TURN, -8, go), 'velocity', { width: 0.12 });
          snake(p, (i) => TURN(go - i * LINK), { size: LINK, wheels: true, mood: t > 7.4 ? 'happy' : 'calm' });
        });
        tick(p, 4.6, 3.6, t - 7.6, 0.6);
        // One link, larger, with its wheels turning under the belly.
        const turn = 90 * DEG * (ease(t, 2, 3) - ease(t, 6, 7)), [lx, ly]: P = [3.6, -2.4];
        p.at(lx, ly, { turn }, () => {
          for (const side of [-1, 1]) {
            p.box(0, side * 0.72, 1.05, 0.3, { fill: 'rubber', round: 0.1 });
            p.arrow(0.7, side * 0.72, 0.75, 0, 'velocity', { width: 0.2 });
            p.arrow(-0.7, side * 0.72, -0.75, 0, 'velocity', { width: 0.2 });
          }
        });
        p.box(lx, ly, 1.7, 0.75, { fill: 'sky', round: 0.25 });
        p.label(turn > 45 * DEG ? 'wheels across' : 'wheels along', lx, ly - 1.35, 'velocity', 'down');
      },
    },
  ],

  live: {
    formula: 'v = w - s',
    every: 0.3,
    say: ({ v, w, wavy }) => (!wavy ? 'The body is straight: no wave.' : v < -0.02 ? 'Now the wave carries it backwards.' : v < 0.35 * w ? 'Most of the wave {s:slips} away.' : 'The body follows its own line.'),
  },
  won: ({ fast, back }) => `Wheels along, your wave carried the snake forwards at {v:${num(100 * fast)} cm/s}. Wheels across, the same wave took it backwards at {v:${num(100 * back)} cm/s}: the grip decides where it goes.`,
});
