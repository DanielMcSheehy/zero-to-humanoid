import { DEG, defineLesson, ease, face, mix, num, swing, track } from '@lesson';
import type { P, Pen } from '@lesson';
import { arcPoints, polar, tyre } from './learn-l7a-wheels.ts';

const BASE = 0.14, HALF = 0.05; // m from axle to axle, and half the car's width, as in the game
const TYRE = 0.06, INNER = 43 * DEG; // m, length of a tyre; the inner front wheel in the hairpins
const NEAR = BASE / Math.tan(INNER), FAR = NEAR + 2 * HALF; // m along the rear axle line, from the turning point to each side of the car

/** The car from above, driving up. `m` is one metre in the picture, x, y the middle of its rear axle; steering to the left is positive. */
function car(p: Pen, x: number, y: number, turn: number, m: number, steer: readonly [left: number, right: number], rolled: (r: number) => number = () => 0): void {
  p.at(x, y, { turn }, () => {
    p.bar([0, 0], [0, BASE * m], 0.022 * m, { fill: 'graphite' });
    for (const y0 of [0, BASE * m]) p.bar([-HALF * m, y0], [HALF * m, y0], 0.014 * m, { fill: 'steel' });
    p.box(0, 0.07 * m, 0.05 * m, 0.18 * m, { fill: 'shell', round: 0.016 * m });
    p.box(0, 0.035 * m, 0.036 * m, 0.07 * m, { fill: 'mint', round: 0.01 * m, thick: 0.05 });
    face(p, 0, 0.115 * m, 0.04 * m, 'calm');
    for (const [i, side] of [-1, 1].entries()) {
      const near = i ? FAR : NEAR;
      tyre(p, side * HALF * m, 0, TYRE * m, { turn: 90 * DEG, rolled: rolled(near) * m, wide: 0.02 * m });
      tyre(p, side * HALF * m, BASE * m, TYRE * m, { turn: 90 * DEG + steer[i], rolled: rolled(Math.hypot(near, BASE)) * m, wide: 0.02 * m });
    }
  });
}

/** Zoomed in on the car while it turns left: the rear axle line, and one metre. */
const M = 25, REAR = -3.1, IN = -1.2, OUT = IN + 2 * HALF * M, FRONT = REAR + BASE * M, POINT = IN - NEAR * M;
/** The outer wheel's angle, when the arms of a tie rod lean in by `lean`: the same rod as in the game. */
function outer(inner: number, lean: number): number {
  const arm = 0.034, rod = 2 * HALF - 2 * arm * Math.sin(lean), ax = -arm * Math.cos(inner + lean), ay = HALF - arm * Math.sin(inner + lean);
  let angle = inner;
  for (let i = 0; i < 8; i++) {
    const a = angle - lean, dx = ax + arm * Math.cos(a), dy = ay + HALF + arm * Math.sin(a);
    angle -= (dx * dx + dy * dy - rod * rod) / (2 * arm * (dy * Math.cos(a) - dx * Math.sin(a)));
  }
  return angle;
}

export default defineLesson({
  symbols: {
    a: { name: 'wheel angle', color: 'velocity', unit: '°', times: 180 / Math.PI },
    L: { name: 'axle to axle', unit: 'm', digits: 2 },
    d: { name: 'distance to point', color: 'signal', unit: 'm', digits: 2 },
  },

  steps: [
    {
      say: 'A car that steers badly wears out its tyres. A tyre rolls only the way it {velocity:points}. Pulled any other way, it {danger:rubs} its rubber off.',
      alt: 'Two tyres are pulled along the same road. One points along the road and rolls. The other points to the side and leaves a wide red mark.',
      seconds: 6,
      still: 4.4,
      draw(p, t) {
        const x = mix(-4.2, 3.1, ease(t, 0.4, 5.2)), way = x + 4.2, tilt = 28 * DEG, crumbs = Math.floor(way / 0.28);
        p.mat();
        for (const y of [2.1, -2.1]) p.box(0, y, 11.4, 3.5, { fill: '#59607a', round: 0.3, thick: 0 });
        p.line([[-5.4, 2.1], [x, 2.1]], '#7d859c', { width: 0.5 });
        p.area([[-4.6, -1.65], [x, -1.65], [x, -2.55], [-4.6, -2.55]], 'danger', 0.6);
        for (let i = 0; i < crumbs; i++) p.disc(-4.2 + i * 0.28, -2.1 + (i % 2 ? 0.7 : -0.7) + 0.13 * Math.sin(i * 5), 0.09, { fill: 'danger', thick: 0 });
        tyre(p, x, 2.1, 2.5, { rolled: way });
        tyre(p, x, -2.1, 2.5, { turn: tilt, rolled: way * Math.cos(tilt) });
        const [dx, dy] = polar(1.5, tilt), [ox, oy] = polar(1.35, tilt);
        p.arrow(x + 1.35, 2.1, 1.2, 0, 'velocity', { width: 0.26 });
        p.arrow(x + ox, -2.1 + oy, dx * 0.8, dy * 0.8, 'velocity', { width: 0.26 });
        p.arrow(x + 0.2, -2.1, 2.3, 0, 'force', { width: 0.24 });
        p.label('pull', x + 1.6, -2.3, 'force', 'down');
        p.label('rolls', x, 2.8, 'velocity');
        p.label('rubs', x - 0.6, -3, 'danger', 'down');
      },
    },
    {
      say: 'In a curve, every wheel runs on its own circle around {signal:one point}. The inner front wheel has to turn in the most.',
      alt: 'A car from above goes round and round. Four rings share one middle point, and a spoke runs from that point to each wheel. Every wheel stands square to its spoke.',
      seconds: 10,
      still: 1,
      draw(p, t) {
        const m = 15.5, a = 20 * DEG + (t / 10) * 360 * DEG, middle = NEAR + HALF, [cx, cy] = polar(middle * m, a);
        p.mat();
        const wheels: [number, number][] = [[NEAR, 0], [FAR, 0], [NEAR, BASE], [FAR, BASE]];
        for (const [x, y] of wheels) {
          const r = Math.hypot(x, y) * m, at = a + Math.atan2(y, x);
          p.arc(0, 0, r, 0, 360 * DEG, 'white', { width: 0.09, alpha: 0.65 });
          p.line([[0, 0], polar(r, at)], 'signal', { width: 0.07 });
        }
        const angles = [Math.atan2(BASE, NEAR), Math.atan2(BASE, FAR)] as const;
        car(p, cx, cy, a, m, angles, (r) => (r * a));
        p.disc(0, 0, 0.24, { fill: 'signal' });
        // Both front wheels, as angles: from straight ahead to where the wheel points.
        for (const [i, x] of [NEAR, FAR].entries()) {
          const [fx, fy] = polar(Math.hypot(x, BASE) * m, a + Math.atan2(BASE, x));
          p.label(`${num(angles[i] / DEG)}°`, fx, fy, 'velocity', Math.cos(a + (i ? -0.4 : 1.2)) > 0 ? (i ? 'right' : 'up') : i ? 'left' : 'down');
        }
      },
    },
    {
      say: 'Here both front wheels turn by the same angle, and that {danger:rubs}. Turn the {velocity:outer wheel} until all lines meet in {signal:one point}.',
      alt: 'Three lines start at the wheels of a car: one along the rear axle, one from each front wheel. The yellow knob turns the outer front wheel. When all lines meet, the red rubber mark is gone.',
      seconds: 3,
      still: 1.5,
      drag: { o: { label: 'Outer wheel', min: 20 * DEG, max: 50 * DEG, value: 43 * DEG, step: DEG, unit: '°', times: 180 / Math.PI, at: ({ o }) => [OUT - 2.3 * Math.sin(o), FRONT + 2.3 * Math.cos(o)] } },
      numbers: ({ o }) => {
        const off = o - Math.atan2(BASE, FAR);
        return { rub: Math.abs(Math.sin(off)), gap: BASE / Math.tan(o) - FAR };
      },
      draw(p, t, { o, rub, gap }) {
        const one = Math.abs(gap) < 0.01, hit = OUT - (FAR + gap) * M;
        p.mat();
        // The mark that the outer front tyre leaves: its circle around the point of the other wheels.
        const r = Math.hypot(FAR, BASE) * M, now = Math.atan2(BASE, FAR);
        p.bleed(() => p.line(arcPoints([POINT, REAR], r, now - 75 * DEG, now, 30), rub > 0.03 ? 'danger' : 'white', { width: 0.08 + 1.5 * rub, alpha: rub > 0.03 ? 0.65 : 0.5 }));
        if (rub > 0.03) p.bleed(() => {
          for (let i = 0; i < 16; i++) {
            const k = (i + t / 3 * 4) / 16, [x, y] = polar(r + (i % 2 ? 1 : -1) * (0.3 + 0.9 * rub), now - (k % 1) * 70 * DEG);
            p.disc(POINT + x, REAR + y, 0.05 + 0.2 * rub, { fill: 'danger', thick: 0 });
          }
        });
        const color = one ? 'goal' : 'danger';
        p.bleed(() => {
          p.line([[Math.min(POINT, hit) - 0.2, REAR], [OUT, REAR]], 'signal', { width: 0.07 });
          p.line([[POINT, REAR], [IN, FRONT]], 'signal', { width: 0.08 });
          car(p, IN + HALF * M, REAR, 0, M, [INNER, o]);
          p.line([[hit, REAR], [OUT, FRONT]], one ? 'signal' : 'danger', { width: 0.1 });
        });
        p.arrow(OUT - 0.8 * Math.sin(o), FRONT + 0.8 * Math.cos(o), -1.5 * Math.sin(o), 1.5 * Math.cos(o), 'velocity', { width: 0.22 });
        p.disc(POINT, REAR, 0.22, { fill: 'signal' });
        if (!one && hit > -5.7) p.disc(hit, REAR, 0.22, { fill: 'danger' });
        p.label(one ? 'one point: it rolls' : 'two points', one ? POINT : Math.max(-4.6, (POINT + Math.max(hit, -5.7)) / 2), REAR - 0.25, color, 'down');
        p.label(one ? 'hardly any rubbing' : `rubs ${num(100 * rub)} cm in every metre`, 1.4, 4.4, color, 'down');
      },
    },
    {
      say: 'The {a:angle} comes from this triangle. The further a wheel is from the {d:point}, the flatter the triangle.',
      alt: 'A right triangle: along the rear axle from the turning point, up to the front wheel, and back. As the wheel slides outwards, the triangle gets flatter and the wheel turns in less.',
      seconds: 8,
      still: 0.5,
      formula: 'tan(a) = L / d',
      twice: 'Twice as far from the {d:point}: only about half the {a:angle}.',
      numbers: (_, t) => {
        const d = mix(NEAR, 2 * NEAR, track(t, [[0.8, 0], [3.4, 1], [5, 1], [7.4, 0]]));
        return { d, L: BASE, a: Math.atan2(BASE, d) };
      },
      draw(p, _, { d, a, L }) {
        const m = 29, x0 = -4.9, y0 = -2.7, x = x0 + d * m, y = y0 + L * m;
        p.mat();
        p.area([[x0, y0], [x, y0], [x, y]], 'signal', 0.2);
        p.line([[x, y0], [x, y]], '#ffffff', { width: 0.12 });
        p.line([[x0, y0], [x, y0]], 'signal', { width: 0.12 });
        p.line([[x0, y0], [x, y]], 'signal', { width: 0.08 });
        p.line([[x, y], [x, y + 2.1]], 'velocity', { width: 0.06, dash: true });
        tyre(p, x, y, 1.9, { turn: 90 * DEG + a });
        const [ax, ay] = polar(1.9, 90 * DEG + a);
        p.arrow(x + ax * 0.5, y + ay * 0.5, ax * 0.75, ay * 0.75, 'velocity', { width: 0.24 });
        for (const [cx, cy, from] of [[x0, y0, 0], [x, y, 90 * DEG]] as const) p.arc(cx, cy, 1.5, from, from + a, 'velocity', { width: 0.13 });
        p.label(`${num(a / DEG)}°`, x0 + 1.5 * Math.cos(a / 2), y0 + 1.5 * Math.sin(a / 2), 'velocity', 'right');
        p.disc(x0, y0, 0.24, { fill: 'signal' });
        p.measure([x0, y0 - 0.6], [x, y0 - 0.6], `${num(d, 2)} m`, 'signal', { side: 'down' });
        p.label(`${num(L, 2)} m`, x, (y0 + y) / 2, 'signal', 'right');
      },
    },
    {
      say: 'One rod joins both wheels. If its arms {player:lean}, the inner wheel turns more. In the game you choose the lean, so watch the two dots.',
      alt: 'Two steering linkages, seen from above. With straight arms both wheels always turn by the same angle. With leaning arms the wheel inside the curve turns more than the outer one.',
      seconds: 6,
      still: 1.5,
      draw(p, t) {
        const steer = 40 * DEG * (2 * swing(t + 1.5, 6) - 1), m = 50, arm = 0.034 * m, w = HALF * m;
        p.mat();
        for (const [y, lean] of [[2.6, 0], [-1.9, 25 * DEG]] as const) {
          const inner = Math.abs(steer), other = outer(inner, lean), left = steer > 0 ? inner : -other, right = steer > 0 ? other : -inner;
          p.bar([-w, y], [w, y], 0.42, { fill: 'steel' });
          const ends = [[-w, left, lean], [w, right, -lean]].map(([x, a, l]): P => {
            tyre(p, x, y, 2.1, { turn: 90 * DEG + a, wide: 0.7 });
            const [dx, dy] = polar(arm, a - 90 * DEG + l);
            return [x + dx, y + dy];
          });
          p.bar(...(ends as [P, P]), 0.2, { fill: 'player' });
          for (const [i, x] of [-w, w].entries()) {
            p.bar([x, y], ends[i], 0.24, { fill: 'player' });
            p.disc(x, y, 0.2, { fill: 'graphite' });
            p.disc(...ends[i], 0.15, { fill: 'graphite' });
            p.label(`${num(Math.abs(i ? right : left) / DEG)}°`, x + (i ? 1 : -1), y, 'velocity', i ? 'right' : 'left');
          }
          p.label(lean ? 'leaning arms' : 'straight arms', 0, y + 0.3, 'player', 'up');
        }
      },
    },
  ],

  live: {
    formula: 'tan(a) = L / d',
    say: ({ bent, stands, a }) => (bent ? `The outer wheel stands at {a:${num(stands / DEG)}°}. It needs {a:${num(a / DEG)}°}.` : 'Straight ahead. Steer to see the point.'),
  },
  won: ({ lean, wear }) => `With the arms leaning ${num(lean)}°, the lines of all four wheels met ${wear < 3 ? 'in one point' : 'close to one point'}. Two hairpins cost you only {danger:${num(wear, 1)} cm} of rubber.`,
});
