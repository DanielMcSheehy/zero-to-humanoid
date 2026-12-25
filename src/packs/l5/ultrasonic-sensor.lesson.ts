import { clamp, cross, DEG, defineLesson, during, ease, num, rover, tick, track, wheel } from '@lesson';
import type { P, Pen } from '@lesson';

const SOUND = 343; // m/s
const M = 14; // units of the picture for one metre
const EAR = 1.42; // height of the sensor above the road, on a rover of size 2.6

/** A pane of glass seen from the side, standing on the road. */
function pane(p: Pen, x: number, road: number, h = 3): void {
  p.box(x, road + h / 2, 0.26, h, { fill: '#e6f4ff', round: 0.05, thick: 0.05 });
  p.line([[x - 0.02, road + h * 0.35], [x - 0.02, road + h * 0.75]], 'white', { width: 0.07 });
  for (const y of [road + 0.12, road + h]) p.box(x, y, 0.46, 0.24, { fill: 'graphite', round: 0.06, thick: 0.04 });
}
/** The sound after `way` units of flight from `x` to the glass and back: three crests that spread out. */
function ping(p: Pen, x: number, y: number, glass: number, way: number, tall = 1.1): void {
  const gap = glass - x, back = way > gap;
  if (way <= 0 || way > 2 * gap) return;
  for (let i = 0; i < 3; i++) {
    const r = way - 0.28 * i, wide = Math.min(20 * DEG, Math.asin(Math.min(1, tall / Math.max(r, 0.01))));
    if (r < 0.15 || (back && r < gap)) continue;
    // After the bounce the sound seems to come from the mirror image behind the glass.
    if (back) p.arc(2 * glass - x, y, r, Math.PI - wide, Math.PI + wide, 'goal', { width: 0.13, alpha: 1 - 0.28 * i });
    else p.arc(x, y, r, -wide, wide, 'signal', { width: 0.13, alpha: 1 - 0.28 * i });
  }
}

export default defineLesson({
  symbols: {
    d: { name: 'distance', color: 'signal', unit: 'cm', times: 100 },
    v: { name: 'speed of sound', unit: 'm/s' },
    t: { name: 'echo time', color: 'goal', unit: 'ms', digits: 1, times: 1000 },
  },
  steps: [
    {
      say: 'A rover that looks with {danger:light} drives into a glass door, because light goes straight through. {t:Sound} bounces off it and comes back.',
      alt: 'Two rovers in front of a glass door. The one with a light beam sees nothing and bumps into it. The one with sound gets an echo and stops.',
      seconds: 8, still: 6.6,
      draw(p, t) {
        const top = 0.75, low = -3.9, glass = 2.6;
        const blind = track(t, [[2.2, -4.2], [4.6, glass - 1.4]]), wise = track(t, [[3, -4.2], [6, -0.8]]);
        p.floor(low);
        p.bleed(() => p.box(0, top - 0.14, 16, 0.28, { fill: 'stone', round: 0, thick: 0.08 }));
        p.line([[blind + 1, top + EAR], [blind + 1 + (5.9 - blind - 1) * ease(t, 0.4, 1.2), top + EAR]], 'danger', { width: 0.12, alpha: 0.75 });
        for (const y of [top, low]) pane(p, glass, y);
        const bump = t > 4.6;
        rover(p, blind - (bump ? 0.25 * during(t, 4.6, 5.2, 0.12) : 0), top, { size: 2.6, mood: bump ? 'dizzy' : 'calm' });
        rover(p, wise, low, { size: 2.6, mood: t > 6 ? 'happy' : 'calm' });
        for (const start of [0.4, 6.1]) {
          const from = (start < 1 ? -4.2 : wise) + 1.1;
          ping(p, from, low + EAR, glass, (t - start) * 6);
        }
        if (bump) cross(p, 4.4, top + 2.4, t - 4.6, 0.55);
        if (t > 6) tick(p, 4.4, low + 2.4, t - 6, 0.55);
        p.label('light', -1.6, top + EAR + 0.2, 'danger', 'up');
        p.label(t < 2.7 ? 'sound' : 'echo: glass!', -1.6, low + 2.6, t < 2.7 ? 'signal' : 'goal', 'up');
      },
    },
    {
      say: 'In slow motion, the sensor shouts and starts a clock. The clock stops when the {t:echo} is back, so it has timed the trip {d:there} and {t:back}.',
      alt: 'A ping flies from a rover to the glass and back while a clock runs. The trip there and the trip back are laid end to end: 80 centimetres for a glass at 40.',
      seconds: 8, still: 7.4,
      draw(p, t) {
        const d = 0.4, x = -3.4, road = -0.9, y = road + EAR, glass = x + d * M;
        const way = clamp((t - 0.7) / 4.2) * 2 * d * M, out = Math.min(way, d * M), home = way - out, ms = (way / M / SOUND) * 1000;
        p.floor(road);
        pane(p, glass, road);
        rover(p, x - 1.1, road, { size: 2.6, mood: way >= 2 * d * M ? 'happy' : 'calm' });
        ping(p, x, y, glass, way);
        // The clock
        p.disc(4.4, 2.9, 1.45, { fill: 'steel' });
        p.disc(4.4, 2.9, 1.22, { fill: 'white', thick: 0 });
        for (let i = 0; i < 12; i++) p.line([1, 0.84].map((k): P => [4.4 + 1.12 * k * Math.sin(i * 30 * DEG), 2.9 + 1.12 * k * Math.cos(i * 30 * DEG)]), 'graphite', { width: 0.05 });
        const hand = (ms / 3) * 360 * DEG;
        p.line([[4.4, 2.9], [4.4 + 0.95 * Math.sin(hand), 2.9 + 0.95 * Math.cos(hand)]], 'goal', { width: 0.13 });
        p.disc(4.4, 2.9, 0.14, { fill: 'graphite', thick: 0 });
        p.label(`${num(ms, 1)} ms`, 4.4, 1.35, 'goal', 'down');
        // The way, unrolled
        const left = -5.6;
        if (out > 0.1) p.box(left + out / 2, -2.7, out, 0.62, { fill: 'signal', round: 0.1 });
        if (home > 0.1) p.box(left + out + home / 2, -2.7, home, 0.62, { fill: 'goal', round: 0.1 });
        if (out > 1.5) p.text('there', left + out / 2, -2.7, { color: 'white', size: 0.42 });
        if (home > 1.5) p.text('back', left + out + home / 2, -2.7, { color: 'white', size: 0.42 });
        if (t > 5) p.label('80 cm of flight, glass at 40 cm', 0, -3.2, 'signal', 'down');
      },
    },
    {
      say: 'Move the glass. The {t:echo time} covers both ways, so the {d:distance} is only half of what the sound flew.',
      alt: 'A glass door that can be moved. Below, a time line in milliseconds with one bar for the trip there and one for the trip back, always equally long.',
      seconds: 5, still: 4.6,
      drag: { d: { label: 'Glass', min: 0.1, max: 0.6, value: 0.55, step: 0.01, at: ({ d }) => [-3.6 + d * M, 3.1] } },
      numbers: ({ d }) => ({ d, v: SOUND, t: (2 * d) / SOUND }),
      formula: 'd = 1/2 * v * t',
      twice: 'Twice the {d:distance}: twice the {t:echo time}.',
      draw(p, t, { d, t: echo }) {
        const x = -3.6, road = 0.4, glass = x + d * M, way = Math.max(0, t - 0.3) * 6, left = -5.4, long = 3.05; // units for one millisecond
        p.floor(road);
        pane(p, glass, road, 2.7);
        rover(p, x - 1, road, { size: 2.4 });
        ping(p, x, road + 1.3, glass, way, 0.9);
        p.measure([x, road + 2.45], [glass, road + 2.45], `${num(d * 100)} cm`, 'signal');
        p.box(0, -2.75, 11.7, 3.6, { fill: 'white', round: 0.25 });
        const half = (echo * 1000 * long) / 2, run = Math.min(way / (d * M), 2), out = half * Math.min(run, 1), home = half * Math.max(0, run - 1);
        for (let i = 0; i <= 3; i++) {
          p.line([[left + i * long, -3.6], [left + i * long, -1.6]], '#c9d0de', { width: 0.05 });
          p.text(`${i} ms`, left + i * long + (i ? 0 : 0.2), -4, { size: 0.4, color: '#566080' });
        }
        if (out > 0.1) p.box(left + out / 2, -2.6, out - 0.04, 0.9, { fill: 'signal', round: 0.08 });
        if (home > 0.1) p.box(left + half + home / 2, -2.6, home - 0.04, 0.9, { fill: 'goal', round: 0.08 });
        if (out > 1.4) p.text('there', left + out / 2, -2.6, { color: 'white', size: 0.44 });
        if (home > 1.4) p.text('back', left + half + home / 2, -2.6, { color: 'white', size: 0.44 });
        p.label(`${num(echo * 1000, 1)} ms`, clamp(left + 2 * half, -4.4, 4.4), -2.1, 'goal', 'up');
      },
    },
    {
      say: 'Slanted glass throws the ping aside, like a ball off a wall. So {danger:silence} does not mean that the road is free.',
      alt: 'From above: sound dots fly from a sensor to a slanted glass and bounce away to the side. The sensor turns to face the glass, and one dot comes straight back.',
      seconds: 9, still: 7,
      draw(p, t) {
        const S: P = [-3.9, -0.7], tilt = 30 * DEG, D = 6, n: P = [Math.cos(tilt), Math.sin(tilt)], turn = tilt * ease(t, 3.4, 4.6);
        const on = (s: number): P => [S[0] + n[0] * D - n[1] * s, S[1] + n[1] * D + n[0] * s];
        p.mat();
        p.bar(on(-4), on(2.2), 0.34, { fill: '#e6f4ff' });
        p.line([on(-3.8), on(2)], 'white', { width: 0.08 });
        for (const s of [-4, 2.2]) p.disc(...on(s), 0.26, { fill: 'graphite', thick: 0.05 });
        const start = t < 3.4 ? 0.3 : 4.8, way = (t - start) * 4.6;
        for (let i = -4; i <= 4; i++) {
          const a = turn + i * 4 * DEG, r: P = [Math.cos(a), Math.sin(a)], along = r[0] * n[0] + r[1] * n[1], hit = D / along, after = way - hit;
          if (way <= 0.5) continue;
          if (i === 0) {
            const heardMid = along > 0.9995, far = heardMid ? 0 : clamp(after, 0, 3.4);
            p.line([[S[0] + r[0] * 0.9, S[1] + r[1] * 0.9], [S[0] + r[0] * Math.min(way, hit), S[1] + r[1] * Math.min(way, hit)]], heardMid && after > 0 ? 'goal' : 'signal', { width: 0.07, dash: true, alpha: 0.7 });
            if (far > 0) p.line([[S[0] + r[0] * hit, S[1] + r[1] * hit], [S[0] + r[0] * hit + (r[0] - 2 * along * n[0]) * far, S[1] + r[1] * hit + (r[1] - 2 * along * n[1]) * far]], 'danger', { width: 0.07, dash: true, alpha: 0.7 });
          }
          const heard = along > 0.9995, o: P = [r[0] - 2 * along * n[0], r[1] - 2 * along * n[1]];
          const go = heard ? Math.min(after, hit) : after, at: P = after < 0 ? [S[0] + r[0] * way, S[1] + r[1] * way] : [S[0] + r[0] * hit + o[0] * go, S[1] + r[1] * hit + o[1] * go];
          if (heard && after >= hit) continue;
          p.fade(after > 0 && !heard ? 1 - (after - 1.6) / 1.6 : 1, () => p.bleed(() => p.disc(...at, heard && after > 0 ? 0.26 : 0.16, { fill: after < 0 ? 'signal' : heard ? 'goal' : 'danger', thick: 0.03 })));
        }
        const echo = t > 4.8 + (2 * D) / 4.6;
        p.at(...S, {}, () => {
          p.box(-0.7, 0, 2.4, 2, { fill: 'shell', round: 0.35 });
          for (const s of [-1, 1]) for (const x of [-1.4, 0]) p.box(x, s * 1.08, 0.7, 0.3, { fill: 'rubber', round: 0.1 });
          p.at(0, 0, { turn }, () => {
            p.disc(0, 0, 0.72, { fill: 'sky' });
            for (const s of [-0.32, 0.32]) p.box(0.6, s, 0.3, 0.46, { fill: 'steel', round: 0.08, thick: 0.05 });
          });
        });
        p.label(echo ? 'echo!' : t > 2.6 && t < 4.8 ? 'no echo' : 'ping', S[0], S[1] + 1.2, echo ? 'goal' : t > 2.6 && t < 4.8 ? 'danger' : 'signal', 'up');
        if (t > 4.2) p.label('now it faces the glass', -1.6, -3.1, 'signal', 'down');
      },
    },
    {
      say: 'Parking cars listen like this too. When you play, nobody can see the glass. Stop by the {t:echo}, and do not trust silence.',
      alt: 'A car backs towards a wall. Rings of sound run between its bumper and the wall, faster and faster, and the car stops just in time.',
      seconds: 7, still: 5.4,
      draw(p, t) {
        const road = -3, wall = -4.6, x = track(t, [[0.3, 1.9], [5, -1.05], [7, -1.05]]), back = x - 2.7, gap = back - wall; // 1 unit is 40 cm
        p.floor(road);
        p.box(wall - 0.55, road + 2.2, 1.1, 4.4, { fill: 'rose', round: 0.08 });
        for (let i = 0; i < 4; i++) p.line([[wall - 1.05, road + 0.9 + i * 0.95], [wall - 0.05, road + 0.9 + i * 0.95]], 'white', { width: 0.07 });
        p.shape([[x - 1.8, road + 1.7], [x - 1.2, road + 3.2], [x + 0.9, road + 3.2], [x + 1.8, road + 1.7]], { fill: 'sky', round: 0.3 });
        p.shape([[x - 1.3, road + 1.75], [x - 0.95, road + 2.85], [x + 0.65, road + 2.85], [x + 1.3, road + 1.75]], { fill: 'graphite', round: 0.2, thick: 0 });
        p.box(x, road + 1.25, 5.3, 1.25, { fill: 'mint', round: 0.4 });
        for (const s of [-1.6, 1.6]) wheel(p, x + s, road + 0.62, 0.62, -x / 0.62);
        p.disc(back + 0.12, road + 1.2, 0.2, { fill: 'graphite', thick: 0.03 });
        p.at(back, road + 1.2, { turn: Math.PI }, () => ping(p, 0, 0, gap, (t * 5) % (2 * gap + 1.2), 0.9));
        const stop = t > 4.8;
        p.measure([wall, road + 4.9], [back, road + 4.9], '', 'signal');
        p.label(`${num((gap * 0.4 * 2 * 1000) / SOUND, 1)} ms → ${num(gap * 0.4, 1)} m`, (wall + back) / 2, road + 5, stop ? 'goal' : 'signal', 'up');
        if (stop) tick(p, x + 0.2, road + 4.9, t - 4.8, 0.6);
      },
    },
  ],
  live: {
    formula: 'd = 1/2 * v * t',
    say: ({ heard }) => (heard ? 'The echo time covers both ways.' : 'Silence. These numbers are the last echo.'),
  },
  won: ({ d, t, bumps }) => `The last echo took {t:${num(t * 1000, 1)} ms}. In that time sound flies ${num(200 * d)} cm, there and back: the glass was {d:${num(100 * d)} cm} away.${bumps > 0 ? '' : ' Not one bump, and nobody saw a thing.'}`,
});
