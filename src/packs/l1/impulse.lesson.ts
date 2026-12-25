import { axes, clamp, defineLesson, ease, face, limb, mix, num, tick, track, wheel } from '@lesson';
import type { P, Pen } from '@lesson';

// An egg of the game, 0.3 kg, rolls in on a flat table: here nothing but the push of the hand changes its speed.
const KG = 0.3, SPEED = 1.2, J = KG * SPEED, LIMIT = 9; // kg, m/s, N·s, and the push that breaks an egg
const M = 11; // units of the picture for one metre

const OVAL: P[] = Array.from({ length: 28 }, (_, i) => {
  const a = (i / 28) * 2 * Math.PI, c = Math.sin(a);
  return [0.56 * Math.cos(a) * (1 - 0.12 * c), 0.74 * c];
});
/** An egg in a cup on wheels. x is its middle, y the table. */
function egg(p: Pen, x: number, y: number, broken = false): void {
  for (const side of [-0.34, 0.34]) wheel(p, x + side, y + 0.2, 0.2, -x / 0.2);
  p.box(x, y + 0.46, 1.1, 0.24, { fill: 'mint', round: 0.08 });
  p.at(x, y + 1.24, {}, () => {
    p.shape(OVAL, { fill: 'shell' });
    if (!broken) return;
    p.line([[-0.5, 0.12], [-0.28, -0.1], [-0.1, 0.2], [0.1, -0.08], [0.28, 0.2], [0.5, 0.02]], 'danger', { width: 0.12 });
    p.disc(0.42, -0.42, 0.24, { fill: '#e8b23c', thick: 0.04 });
  });
}
/** Half a wave: how a soft thing pushes. Its area is J, whatever the time. */
const hill = (T: number) => (t: number) => (t < 0 || t > T ? 0 : ((Math.PI * J) / (2 * T)) * Math.sin((Math.PI * t) / T));
/** How far the egg gets in t seconds of a stop that takes T, in metres. */
const way = (t: number, T: number) => (t < 0 ? SPEED * t : t > T ? (SPEED * T) / 2 : (SPEED / 2) * (t + (T / Math.PI) * Math.sin((Math.PI * t) / T)));

/** How far a hand still is from the place where it meets the egg, `left` before that: it sets off early, to be as fast as the egg. */
const waits = (left: number, speed: number, lead: number) => (left <= 0 ? 0 : left < lead ? speed * (left - left ** 2 / (2 * lead)) : (speed * lead) / 2);
/** A soft hand on a long arm. x is where the palm touches the egg. */
function hand(p: Pen, x: number, y: number, shoulder: P, bend = -1): void {
  limb(p, shoulder, [x + 0.35, y + 1.2], { link: 1.5, bend, width: 0.42 });
  p.box(x + 0.16, y + 1.2, 0.32, 1.5, { fill: 'player', round: 0.14 });
}

export default defineLesson({
  symbols: {
    F: { name: 'average push', color: 'force', unit: 'N', digits: 1 },
    t: { name: 'stopping time', unit: 's', digits: 2 },
    J: { name: 'impulse', color: 'signal', unit: 'N·s', digits: 2 },
  },
  steps: [
    {
      say: 'A robot that lands on stiff legs can break its gears. Eggs are no different: a hard wall cracks one, a hand that gives way saves the other.',
      alt: 'Above, an egg on wheels rolls into a stone wall and cracks. Below, an identical egg meets a hand that moves back with it, and stays whole.',
      seconds: 6,
      still: 5,
      draw(p, t) {
        // The same speed in both rows. The hand gives way for 1.2 s of this slow picture, the wall not at all.
        const speed = 3.2, hit = 2, soft = 1.2, free = Math.min(t, hit) * speed - 5, s = clamp(t - hit, 0, soft);
        p.floor(-4);
        p.box(0, 0.68, 12, 0.24, { fill: 'steel', round: 0.08 });
        p.box(2.57, 2.15, 1.2, 2.7, { fill: 'stone', round: 0.1 });
        egg(p, free, 0.8, t > hit);
        const x = free + speed * (s - (s * s) / (2 * soft));
        p.box(5.3, -2.1, 0.9, 3.8, { fill: 'shell', round: 0.2 });
        face(p, 5.3, -0.8, 0.8, t < hit ? 'worried' : 'happy', -0.8);
        hand(p, (t < hit ? 1.4 - waits(hit - t, speed, 0.5) : x) + 0.58, -4, [5, -1.9], 1);
        egg(p, x, -4);
        if (t > hit) {
          p.label('Crack!', 1.2, 3.3, 'danger', 'up');
          tick(p, -1.4, -2.4, t - hit - soft, 0.55);
        }
      },
    },
    {
      say: 'In slow motion you see that both eggs lose all their speed. The wall {F:pushes} short and hard, the hand long and softly.',
      alt: 'A graph of push against time. The wall draws a tall thin spike far above the breaking line of the egg. The hand draws a long low hill below it.',
      seconds: 8,
      still: 7,
      draw(p, t) {
        const now = track(t, [[0, -0.05], [6.6, 0.23]]), g = axes(p, { x: 0, y: -1.5, w: 11.6, h: 6.6, from: [-0.02, 0], to: [0.26, 30], names: ['time, s', 'push, N'], marksX: [0, 0.1, 0.2], marksY: [0, 10, 20, 30] });
        const y = 2.35;
        p.box(0, y - 0.12, 12, 0.24, { fill: 'steel', round: 0.08 });
        p.box(-1.36, y + 1.2, 1.2, 2.4, { fill: 'stone', round: 0.1 });
        egg(p, -2.68 + Math.min(way(now, 0.02), way(0.02, 0.02)) * M, y, now > 0.007);
        const x = 1.9 + way(now, 0.2) * M;
        hand(p, 1.9 + (now < 0 ? -waits(-now, SPEED * M, 0.03) : way(now, 0.2) * M) + 0.58, y, [5.2, y + 0.9]);
        egg(p, x, y);
        g.line([[-0.02, LIMIT], [0.26, LIMIT]], 'danger', { width: 0.08, dash: true });
        if (now > 0) for (const T of [0.02, 0.2]) {
          g.under(hill(T), 'signal', 0.28, 0, Math.min(now, T));
          g.line(Array.from({ length: 61 }, (_, i): P => [(Math.min(now, T) * i) / 60, hill(T)((Math.min(now, T) * i) / 60)]), 'force', { width: 0.13 });
        }
        p.label('the egg breaks', ...g.at(0.215, LIMIT), 'danger', 'up');
        if (now > 0.02) p.label('wall: 28 N', ...g.at(0.02, 25), 'force', 'right');
        if (now > 0.11) p.label('hand: 3 N', ...g.at(0.1, 2.6), 'force', 'up');
      },
    },
    {
      say: 'Make the stop last longer. The dark patch is the {J:impulse}. It never gets smaller, so a longer hill has to be a lower one.',
      alt: 'A hill of push against time over a dashed breaking line. A yellow knob at its right foot makes the hill wide and low, and the egg above stays whole.',
      seconds: 4,
      still: 3,
      drag: { t: { label: 'Stopping time', min: 0.02, max: 0.24, value: 0.03, step: 0.005, unit: 's', digits: 2, at: ({ t }) => [-4.99 + (t / 0.26) * 10.33, -4.05] } },
      draw(p, clock, { t: T }) {
        const g = axes(p, { x: 0, y: -1.5, w: 11.6, h: 6.6, from: [0, 0], to: [0.26, 30], names: ['', 'push, N'], marksX: [], marksY: [0, 10, 20, 30] });
        const y = 2.35, now = mix(-0.08, T + 0.03, ease(clock, 0, 2.6)), peak = (Math.PI * J) / (2 * T), broken = peak > LIMIT && now > T / 3, x = 0.4 + way(now, T) * M;
        p.box(0, y - 0.12, 12, 0.24, { fill: 'steel', round: 0.08 });
        hand(p, 0.4 + (now < 0 ? -waits(-now, SPEED * M, 0.03) : way(now, T) * M) + 0.58, y, [4.9, y + 0.9]);
        egg(p, x, y, broken);
        g.under(hill(T), 'signal', 0.4, 0, T);
        g.line(Array.from({ length: 61 }, (_, i): P => [(T * i) / 60, hill(T)((T * i) / 60)]), 'force', { width: 0.15 });
        g.line([[0, LIMIT], [0.26, LIMIT]], 'danger', { width: 0.08, dash: true });
        p.label('the egg breaks', ...g.at(0.22, LIMIT), 'danger', 'up');
        p.label(`top: ${num(peak)} N`, ...g.at(T / 2, peak), 'force', T < 0.05 ? 'right' : 'up');
        p.label(peak > LIMIT ? 'broken' : 'whole', x - 0.6, y + 1.3, peak > LIMIT ? 'danger' : 'goal', 'left');
      },
    },
    {
      say: 'Level the hill like sand. Its height is the {F:average push}, its width the {t:time}. This egg always needs a patch of the same size.',
      alt: 'A hill of push against time sinks into a flat block of the same area. Then the block gets twice as wide and half as high.',
      seconds: 8,
      still: 7,
      formula: 'F * t = J',
      twice: 'Twice the {t:time}: half the {F:push}, for the same egg.',
      numbers(_, clock) {
        const t = mix(0.06, 0.12, ease(clock, 3.8, 5.2));
        return { t, J, F: J / t };
      },
      draw(p, clock, { t: T, F }) {
        const flat = ease(clock, 0.8, 2.4), wave = hill(T), g = axes(p, { x: 0, y: -1.45, w: 11.6, h: 6.7, from: [0, 0], to: [0.15, 10], names: ['time, s', 'push, N'], marksX: [0, 0.05, 0.1], marksY: [0, 5, 10] });
        const top = (a: number) => mix(wave(a), F, flat), points = Array.from({ length: 41 }, (_, i): P => [(T * i) / 40, top((T * i) / 40)]);
        p.area([g.at(0, 0), ...points.map(([a, b]) => g.at(a, b)), g.at(T, 0)], 'signal', 0.4);
        g.line(points, 'force', { width: 0.16 });
        if (flat > 0.9) {
          p.arrow(g.at(T, 0)[0] + 0.35, g.at(0, 0)[1], 0, g.at(0, F)[1] - g.at(0, 0)[1], 'force', { width: 0.24 });
          p.label(`${num(F, 1)} N`, g.at(T, 0)[0] + 0.5, g.at(0, F / 2)[1], 'force', 'right');
          p.measure(g.at(0, F), g.at(T, F), `${num(T, 2)} s`, 'signal', { off: 0.45 });
        }
        p.label('0.36 N·s', ...g.at(T / 2, F / 2 + 0.5), 'signal', 'down');
        egg(p, -4.6, 2.5);
        p.arrow(-3.8, 3.7, 1.7, 0, 'velocity', { width: 0.3 });
        p.label('0.3 kg × 1.2 m/s = 0.36 N·s', -1.8, 3.7, 'signal', 'right');
      },
    },
    {
      say: 'Robots land on bent knees to gain time, which makes the {F:push} smaller. In the game, your tray does the job of the knees.',
      alt: 'Two robots jump down. One lands with stiff legs and gets a tall orange arrow. The other bends its knees and gets a short arrow for a longer time.',
      seconds: 5,
      still: 1.95,
      draw(p, t) {
        // Both fall alike and touch down at 1.4 s. Stopping takes 0.15 s or 1.2 s, so the pushes are as 8 to 1.
        const hit = 1.4, v = 3, ground = -3.6;
        p.floor(ground);
        for (const [x, T] of [[-3, 0.15], [2.8, 1.2]] as const) {
          const s = clamp(t - hit, 0, T), sink = v * (s - (s * s) / (2 * T)), fall = t < hit ? 0.5 * (v / hit) * (hit ** 2 - t ** 2) : 0;
          const up = ((v * T) / 2) * ease(t, 3.2, 4.2), hips = ground + 2.9 + fall - sink + up, sole = ground + fall, stiff = T < 1;
          for (const side of [-0.55, 0.55]) {
            const foot: P = [x + side, sole + 0.2], hip: P = [x + side * 0.8, hips];
            limb(p, hip, foot, { link: stiff ? 1.36 : 1.4, bend: side > 0 ? 1 : -1, width: 0.36 });
            p.box(x + side * 1.15, sole + 0.16, 0.8, 0.32, { fill: 'shell', round: 0.12 });
          }
          p.box(x, hips + 0.6, 1.7, 1.3, { fill: 'shell', round: 0.26 });
          p.box(x, hips + 1.95, 1.5, 1.15, { fill: 'shell', round: 0.24 });
          face(p, x, hips + 1.95, 1.2, t < hit ? 'worried' : stiff ? 'dizzy' : 'happy');
          const high = 0.96 / T; // a pale arrow stays, to compare
          if (t > hit) p.arrow(x + 2.2, ground, 0, high, 'force', { width: 0.4, alpha: t < hit + T ? 1 : 0.35 });
        }
        p.label('stiff legs', -3, -4.1, 'signal', 'down');
        p.label('bent knees', 2.8, -4.1, 'signal', 'down');
      },
    },
  ],
  live: {
    formula: 'F * t = J',
    say: ({ peak }) => `Highest push: {F:${num(peak, 1)} N}. An egg breaks at 9 N.`,
  },
  won: ({ t, J: given, F, peak }) => `You spread the last stop over ${num(t, 2)} s: {F:${num(F, 1)} N} on average, never more than {F:${num(peak, 1)} N}. The same {J:${num(given, 2)} N·s} in a tenth of the time needs ten times the push.`,
});
