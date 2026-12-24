import { DEG, cross, defineLesson, ease, num, tick } from '@lesson';
import type { P } from '@lesson';
import { sixArm, sixPose, socket } from './l8a-serial-lesson.ts';

const BASE: P = [-3.4, -2.6];

function sixMount(a: number, b: number, c: number): P {
  const u = 7.2, L = [0.3, 0.26, 0.12];
  let x = BASE[0], y = BASE[1], sum = 0;
  for (const [i, ang] of [a, b, c].entries()) {
    sum += ang;
    x += u * L[i] * Math.cos(sum);
    y += u * L[i] * Math.sin(sum);
  }
  return [x, y];
}

export default defineLesson({
  symbols: {
    n: { name: 'joints', color: 'signal' },
    p: { name: 'spot', color: 'goal' },
    k: { name: 'angle', color: 'player' },
    a: { name: 'wrist', color: 'player', unit: '°', times: 1 / DEG },
    d: { name: 'angle off', color: 'signal', unit: '°' },
  },
  steps: [
    {
      say: 'The probe reaches the socket, but it will not go in. The {danger:angle} of the tool is wrong.',
      alt: 'A six-joint arm puts its probe at a socket. The probe is tilted, so it bumps the rim. Then the wrist turns and the probe slides in.',
      seconds: 10,
      still: 8.2,
      draw(p, t) {
        const wrong = 1 - ease(t, 4.2, 6.2), tilt = 38 * DEG * wrong, bump = t > 1.4 && t < 4.2;
        p.floor(-4.2);
        socket(p, 2.6, -1.5, 0);
        sixArm(p, BASE, 52 * DEG, -78 * DEG, 18 * DEG, tilt);
        if (bump) cross(p, 2.6, 0.6, t - 1.4, 0.55);
        if (t > 6.4) tick(p, 2.6, 0.6, t - 6.4, 0.55);
        p.label(wrong > 0.4 ? 'wrong angle' : 'in it goes', 2.6, 1.5, wrong > 0.4 ? 'danger' : 'goal', 'up');
      },
    },
    {
      say: 'Three joints put the tip on a {p:spot}. Three more in the wrist set the {k:angle}. Count them: 1 to 6.',
      alt: 'The arm numbered from the base to the wrist. Joints 1 to 3 swing the tip. Joints 4 to 6 turn the probe.',
      seconds: 11,
      still: 8.6,
      draw(p, t) {
        const swing = 18 * DEG * Math.sin(t * 0.7), wrist = 25 * DEG * Math.sin(t * 0.9 + 1);
        p.floor(-4.2);
        const { joints, tip } = sixPose(p, BASE, 58 * DEG + swing, -70 * DEG, 12 * DEG, wrist);
        const sides = ['down', 'up', 'down', 'left'] as const;
        joints.forEach((at, i) => p.label(String(i + 1), at[0], at[1], i < 3 ? 'goal' : 'player', sides[i]));
        p.label('5', tip[0] - 0.15, tip[1] + 0.55, 'player', 'up');
        p.label('6', tip[0] + 0.45, tip[1], 'player', 'right');
      },
    },
    {
      say: 'Turn the {a:wrist}. The tip stays, the probe swings. A socket only takes a probe that points along it.',
      alt: 'A socket that opens up. A yellow knob turns the wrist. When the probe lines up with the socket, it can slide in.',
      drag: { a: { label: 'Wrist angle', min: -50 * DEG, max: 50 * DEG, value: 32 * DEG, step: DEG, at: ({ a }) => {
        const mount = sixMount(50 * DEG, -82 * DEG, 22 * DEG);
        return [mount[0] + 1.55 * Math.sin(a), mount[1] + 1.55 * Math.cos(a)];
      } } },
      numbers: ({ a }) => ({ a, d: Math.abs(a) / DEG, n: 6, p: 3, k: 3 }),
      draw(p, _, { a, d }) {
        const ok = d < 10, mount = sixMount(50 * DEG, -82 * DEG, 22 * DEG);
        p.floor(-4.2);
        socket(p, mount[0], mount[1] + 1.55, 0, ok);
        sixArm(p, BASE, 50 * DEG, -82 * DEG, 22 * DEG, a);
        p.label(`${num(d)}° off`, mount[0] + 1.6, mount[1] + 1.7, ok ? 'goal' : 'danger', 'right');
      },
    },
    {
      say: 'A pose is a {p:spot} and an {k:angle}. That is why this arm has six joints, not three.',
      alt: 'Two columns of squares: three for the spot, three for the angle. Together they make six.',
      seconds: 9,
      still: 6.5,
      formula: 'n = p + k',
      twice: 'Twice the joints would be more than a pose needs. Six already cover any spot and angle.',
      numbers: () => ({ n: 6, p: 3, k: 3 }),
      draw(p, t) {
        const show = ease(t, 0.4, 2.2);
        p.mat();
        for (let i = 0; i < 3; i++) p.box(-2.4, 1.6 - i * 1.15, 2.2, 0.95, { fill: 'goal', round: 0.12 });
        for (let i = 0; i < 3; i++) p.fade(show, () => p.box(2.4, 1.6 - i * 1.15, 2.2, 0.95, { fill: 'player', round: 0.12 }));
        p.label('spot: 3', -2.4, 2.7, 'goal', 'up');
        p.label('angle: 3', 2.4, 2.7, 'player', 'up');
        p.label('6 joints', 0, -2.6, 'signal', 'down');
      },
    },
    {
      say: 'Factory arms are built this way. In the game, match the green arm joint by joint, then drag and aim.',
      alt: 'A green ghost arm and a real arm. The real arm turns joint by joint until the two probes line up.',
      seconds: 9,
      still: 6,
      draw(p, t) {
        const k = ease(t, 0.6, 5.2);
        p.floor(-4.2);
        p.fade(0.4, () => sixArm(p, BASE, 48 * DEG, -74 * DEG, 16 * DEG, 8 * DEG));
        sixArm(p, BASE, 70 * DEG - 22 * DEG * k, -50 * DEG - 24 * DEG * k, 4 * DEG + 12 * DEG * k, 40 * DEG - 32 * DEG * k);
        socket(p, 2.5, -1.5, 0);
        p.label(k > 0.95 ? 'same pose' : 'match the green', 2.4, 1.6, k > 0.95 ? 'goal' : 'signal', 'up');
      },
    },
  ],
  live: {
    formula: 'n = p + k',
    say: ({ six, d }) => (six ? `Aim the probe. Angle off {d:${num(d)}°}.` : `Match the green. Angle off {d:${num(d)}°}.`),
  },
  won: ({ d, tilt }) => `You matched the green arm, then plugged 3 sockets. The last probe sat ${num(tilt)}° from straight down, ${num(d)}° from the socket line. Six joints set both.`,
});
