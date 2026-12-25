import { DEG, arm, clamp, defineLesson, ease, mix, num, robot, tick, track } from '@lesson';
import type { P, Pen } from '@lesson';

/** The slotted disc on the shaft. Slots are lit from behind. The green index mark passes the eye, below, when `turn` is 0. */
function slotted(p: Pen, x: number, y: number, r: number, slots: number, turn: number, mark = false): void {
  p.disc(x, y, r, { fill: 'graphite' });
  p.at(x, y, { turn }, () => {
    const wide = Math.min(0.42, ((Math.PI * r * 0.82) / slots));
    for (let i = 0; i < slots; i++) {
      const a = ((i + 0.5) / slots) * 360 * DEG;
      p.box(r * 0.82 * Math.cos(a), r * 0.82 * Math.sin(a), r * 0.24, wide, { fill: '#e8f3ff', turn: a, round: 0.04, thick: 0 });
    }
    if (mark) p.box(0, -r * 0.55, 0.34, r * 0.22, { fill: 'goal', round: 0.06, thick: 0 });
  });
  p.disc(x, y, r * 0.2, { fill: 'steel' });
}

/** Lamp and eye around the edge of the disc. It glows while light comes through. */
function eye(p: Pen, x: number, y: number, lit: boolean): void {
  p.box(x, y, 0.9, 0.95, { fill: 'iron', round: 0.15 });
  p.disc(x, y + 0.12, 0.25, { fill: lit ? 'electric' : 'rubber', thick: 0 });
}

const polar = (c: P, r: number, a: number): [number, number] => [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)];
const PIVOT: P = [-4, -2.6], REACH = 8.6, AIM = 27 * DEG; // the arm of the third picture

export default defineLesson({
  symbols: {
    s: { name: 'one step', color: 'signal', unit: '°', digits: 1 },
    N: { name: 'slots', color: 'electric' },
    n: { name: 'count', color: 'electric' },
    a: { name: 'reading', color: 'signal', unit: '°' },
  },
  steps: [
    {
      say: 'To know where its hand is, a robot must know how far each joint has turned. Light {electric:blinks} through a disc with slots, and the robot counts.',
      alt: 'An arm turns together with a dark disc full of slots. Each time a slot passes a small lamp, it blinks and a counter goes up.',
      seconds: 7,
      still: 5,
      draw(p, t) {
        const c: P = [-0.9, 0.2], a = 210 * DEG * ease(t, 0.6, 6), passed = (a / DEG / 360) * 12;
        p.mat();
        p.fade(0.3, () => p.bar(c, polar(c, 4.3, 0), 0.6, { fill: 'sky' }));
        p.arc(...c, 3.6, 0, a, 'signal', { width: 0.1, dash: true });
        slotted(p, ...c, 2.7, 12, a);
        p.bar(c, polar(c, 4.3, a), 0.6, { fill: 'sky' });
        p.disc(...c, 0.42, { fill: 'graphite' });
        eye(p, c[0], c[1] - 2.35, Math.abs((passed % 1) - 0.5) < 0.22);
        p.label('how far?', c[0] + 2.6, c[1] + 2.9, 'signal', 'right');
        p.label(`blinks: ${Math.floor(passed + 0.7)}`, c[0] + 0.8, c[1] - 3.3, 'electric', 'right');
      },
    },
    {
      say: 'Two lights sit a quarter slot apart. Every {electric:on} and {electric:off} counts, so one slot gives 4 steps. The light that is first tells the direction.',
      alt: 'A close look at the slots sliding past two lamps, A and B. Below, two square waves grow. Each edge gets a dot, four for every slot.',
      seconds: 8,
      still: 6.6,
      draw(p, t) {
        // `s` is the way in slots. A lamp sees light while its slot is in front, half of the way.
        const wide = 4, A = -0.5, B = A + wide / 4, s = 0.02 + 2.7 * ease(t, 0.3, 7.4), top = 2.7;
        const lit = (at: number) => (((at % 1) + 1) % 1) < 0.5;
        p.bleed(() => {
          p.box(0, top, 15, 2.3, { fill: 'graphite', round: 0.1 });
          for (let k = -3; k < 6; k++) p.box(A + wide * (s - k - 0.25), top, wide / 2, 1.5, { fill: '#e8f3ff', round: 0.1, thick: 0 });
        });
        for (const [x, name, on] of [[A, 'A', lit(s)], [B, 'B', lit(s - 0.25)]] as const) {
          p.disc(x, top, 0.36, { fill: on ? 'electric' : 'rubber' });
          p.text(name, x, top - 1.7, { size: 0.6 });
        }
        p.box(0, -2, 11.4, 4.6, { fill: 'white', round: 0.25 });
        const x = (at: number) => mix(-4.4, 5.2, at / 2.7);
        for (const [name, low, late] of [['A', -1.4, 0], ['B', -3.5, 0.25]] as const) {
          const high = low + 1.1, line: P[] = [[x(0), lit(-late) ? high : low]];
          for (let edge = 0; edge * 0.25 <= s; edge++) {
            const at = edge * 0.25, now = lit(at - late + 1e-6);
            if (now === lit(at - late - 1e-6)) continue;
            line.push([x(at), now ? low : high], [x(at), now ? high : low]);
          }
          line.push([x(s), lit(s - late) ? high : low]);
          p.line(line, 'electric', { width: 0.12 });
          p.text(name, -5.1, low + 0.55, { size: 0.6 });
          for (let i = 0; i * 0.25 <= s; i++) if ((i % 2 === 0) === (late === 0)) p.disc(x(i * 0.25), low + 0.55, 0.16, { fill: 'signal', thick: 0 });
        }
        p.label(`step ${Math.floor(s * 4 + 1e-6) + 1}`, x(s), -4, 'signal', s < 1.4 ? 'right' : 'left');
      },
    },
    {
      say: 'Between two steps the robot feels nothing. The hand can be anywhere in {s:one step}. Give the disc more {N:slots}.',
      alt: 'An arm with a slotted disc at its joint reaches for a hole. A wedge shows how far the hand can move unnoticed. With 8 slots it misses the hole, with 90 it always finds it.',
      seconds: 4,
      drag: { N: { label: 'Slots in the disc', min: 8, max: 90, value: 8, step: 1, at: ({ N }) => [mix(-1.6, 4.8, (N - 8) / 82), -4.2] } },
      numbers: ({ N }) => ({ s: 360 / (4 * N) }),
      formula: 's = 360 / (4 * N)',
      twice: 'Twice the {N:slots}: half the {s:step}, so the robot knows its hand twice as well.',
      draw(p, t, { N, s }) {
        const half = (s / 2) * DEG, a = AIM + half * 0.92 * Math.sin((t / 4) * 360 * DEG), n = 10;
        p.mat();
        p.area([PIVOT, ...Array.from({ length: n + 1 }, (_, i) => polar(PIVOT, REACH + 0.7, AIM - half + (2 * half * i) / n))], 'signal', 0.3);
        p.line([polar(PIVOT, REACH + 0.7, AIM - half), PIVOT, polar(PIVOT, REACH + 0.7, AIM + half)], 'signal', { width: 0.05 });
        const hole = polar(PIVOT, REACH - 0.3, AIM), sure = half * (REACH - 0.3) < 0.27;
        p.disc(...hole, 0.55, { fill: 'goal', thick: 0 });
        slotted(p, ...PIVOT, 1.6, N, a);
        p.bar(PIVOT, polar(PIVOT, REACH - 0.75, a), 0.42, { fill: 'sky' });
        p.disc(...polar(PIVOT, REACH - 0.3, a), 0.28, { fill: 'graphite' });
        p.disc(...PIVOT, 0.3, { fill: 'steel' });
        p.label(sure ? 'always finds the hole' : 'may miss the hole', 1.6, 3.6, sure ? 'goal' : 'danger', 'up');
        p.label(`${num(N)} slots`, PIVOT[0], PIVOT[1] + 1.8, 'electric', 'up');
        p.line([[-1.6, -4.2], [4.8, -4.2]], '#dfe5ef', { width: 0.2 });
      },
    },
    {
      say: 'After a restart, the {n:count} is 0 wherever the arm stands, so the angle is wrong. When the {goal:index mark} passes, it starts at the true zero.',
      alt: 'An arm wakes up at 235 degrees and its counter says 0. It turns on. When a green mark on the disc passes the lamp, the count jumps to 0, and from then on the reading is right.',
      seconds: 9,
      still: 8,
      // 90 slots: 1 degree for each step.
      numbers(_, t) {
        const real = Math.round(track(t, [[0.9, 235], [4.6, 361], [5.4, 361], [8, 400]])), n = real < 360 ? real - 235 : real - 360;
        return { n, s: 1, a: n, real: real % 360 };
      },
      formula: 'a = n * s',
      twice: 'Twice the {n:count}: twice the {a:angle}. But only if it started at the true zero.',
      draw(p, t, { n, a, real }) {
        const c: P = [-0.6, -0.1], turn = real * DEG, right = a === real;
        p.mat();
        p.line([c, [5, c[1]]], 'goal', { width: 0.08, dash: true });
        slotted(p, ...c, 2.4, 45, turn, true);
        p.bar(c, polar(c, 3.9, turn), 0.55, { fill: 'sky' });
        p.disc(...c, 0.4, { fill: 'graphite' });
        p.arc(...c, 3.1, 0, turn, right ? 'goal' : 'danger', { width: 0.12 });
        eye(p, c[0], c[1] - 2.1, n % 2 === 0);
        if (t > 4.4 && t < 6) p.spot(c[0], c[1] - 1.5, 0.9, (t * 1.4) % 1, 'goal');
        p.label('0°', 4.6, c[1], 'goal', 'down');
        p.line([c, polar(c, 3.9, turn)], 'signal', { width: 0.08 });
        p.label(`really at ${real}°`, -3.4, 3.9, 'goal', 'up');
        p.label(`reads ${num(a)}°`, 2.8, 3.9, right ? 'goal' : 'danger', 'up');
        p.label(`count ${num(n)}`, c[0], c[1] - 3, 'electric', 'down');
      },
    },
    {
      say: 'With an encoder in each joint, a robot can find its hand even in the dark. When you play in the dark, only the {n:encoder} can tell you.',
      alt: 'In a dark room a robot arm with a small slotted disc in each joint reaches for a gem and finds it.',
      seconds: 6,
      still: 4.5,
      draw(p, t) {
        const k = ease(t, 0.8, 3.6) - ease(t, 5.2, 6), base: P = [-3.6, -2.4], a1 = mix(100, 62, k) * DEG, a2 = mix(20, -38, k) * DEG;
        const mid = polar(base, 4.2, a1), hand = polar(mid, 4, a2);
        const there = polar(polar(base, 4.2, 62 * DEG), 4.35, -38 * DEG);
        p.bleed(() => p.box(0, 0, 60, 60, { fill: '#1f2743', round: 0, thick: 0 }));
        p.bleed(() => p.box(0, -4.4, 60, 1.6, { fill: '#2b3557', round: 0, thick: 0 }));
        p.shape([[there[0], there[1] + 0.5], [there[0] + 0.45, there[1]], [there[0], there[1] - 0.6], [there[0] - 0.45, there[1]]], { fill: 'goal' });
        p.box(there[0], (there[1] - 4.2) / 2, 1.2, there[1] + 2.9, { fill: 'stone' });
        robot(p, 4.6, -3.6, { size: 2.6, mood: k > 0.95 ? 'happy' : 'calm', look: -0.8 });
        p.box(base[0], -3.1, 1.6, 1.2, { fill: 'shell' });
        arm(p, [base, mid, hand], { width: 0.55, grip: k });
        slotted(p, ...base, 0.75, 18, a1);
        slotted(p, ...mid, 0.75, 18, a2);
        p.label(`${num(a1 / DEG)}°`, base[0] - 0.8, base[1], 'signal', 'left');
        p.label(`${num((a2 - a1) / DEG)}°`, mid[0], mid[1] + 0.8, 'signal', 'up');
        tick(p, clamp(there[0] + 1.3, -5, 5), there[1] + 0.6, (t - 3.7) * (t < 5.2 ? 1 : 0), 0.45);
      },
    },
  ],
  live: {
    formula: 'a = n * s',
    say: () => 'True only if the {n:count} began at the {goal:index mark}.',
  },
  won: ({ s, last, blinks }) => `The power blinked ${num(blinks)} times, and each time the {n:count} began again at 0. You went back to the {goal:index mark}: from there, {n:${num(last / s)}} steps of {s:${num(s, 1)}°} led to the last gem.`,
});
