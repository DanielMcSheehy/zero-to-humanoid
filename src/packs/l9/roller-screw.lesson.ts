import { cross, DEG, defineLesson, during, ease, head, num, TAU } from '@lesson';
import type { P, Pen } from '@lesson';
import { polar, rollerEnd, rollerNut, thread } from './learn-l9-gears.ts';

/** N·m of one motor, as in the game, and N that lift a robot with its load. */
const TORQUE = 2.5, ROBOT = 1000;

/** A robot above one foot. `lean` tilts it around its ankle. `drive` draws what stands between foot and shin, in the frame of the shin. */
function standing(p: Pen, x: number, lean: number, side: boolean, mood: 'happy' | 'calm' | 'worried' | 'dizzy', drive: () => void): void {
  const ground = -4.2;
  p.box(x + (side ? 0.45 : 0), ground + 0.25, side ? 2.9 : 2.5, 0.5, { fill: 'rubber', round: 0.18 });
  p.at(x, ground + 0.95, { turn: lean }, () => {
    p.bar([0, 0], [0, 3.6], side ? 0.62 : 0.7, { fill: 'sky' });
    p.box(0, 4.7, side ? 1.5 : 2, 1.8, { fill: 'shell', round: 0.3 });
    p.box(0, 4.8, side ? 0.7 : 1.3, 0.9, { fill: 'mint', round: 0.14, thick: 0 });
    head(p, 0, 6.45, 1.15, mood, side ? 0.8 : 0);
    drive();
  });
  p.disc(x, ground + 0.95, 0.42, { fill: 'graphite' });
}
/** From the pad on the foot to the motor on the shin: where the nut must be when the shin leans. */
function rod(p: Pen, foot: P, motor: P, turn: number): void {
  const length = Math.hypot(motor[0] - foot[0], motor[1] - foot[1]);
  p.at(...foot, { turn: Math.atan2(motor[1] - foot[1], motor[0] - foot[0]) }, () => {
    p.bar([0, 0], [0.75, 0], 0.26, { fill: 'steel' });
    thread(p, 0.7, length, 0, 0.16, 0.19, turn);
    rollerNut(p, 1, 0, 0.36, 0.16, 0.1, turn);
    p.box(length, 0, 0.8, 0.72, { fill: 'player', round: 0.12 });
  });
  p.disc(...foot, 0.2, { fill: 'graphite' });
}

export default defineLesson({
  symbols: {
    F: { name: 'push', color: 'force', unit: 'N' },
    T: { name: 'motor torque', color: 'torque', unit: 'N·m', digits: 2 },
    L: { name: 'lead', color: 'signal', unit: 'mm', times: 1000 },
    r: { name: 'crank arm', color: 'signal', unit: 'mm', times: 1000 },
  },
  steps: [
    {
      say: 'When a humanoid leans, one ankle holds up its whole body. A small motor with a {signal:crank} pushes with only {F:100 N}, and it gives way.',
      alt: 'A robot leans forward on one foot. In front of its shin a motor with a crank pushes on a rod to the foot. The push is too weak, the crank turns back and the robot tips over.',
      seconds: 7,
      still: 4.6,
      draw(p, t) {
        const lean = -(4 + 20 * ease(t, 1.2, 4.6) - 20 * ease(t, 6.2, 7)) * DEG, x = -1.2;
        p.floor(-4.2);
        const pad: P = [x + 1.45, -3.6], hub = polar(3, 90 * DEG + lean, x, -3.25), axle: P = [hub[0] + 0.55 * Math.cos(lean), hub[1] + 0.55 * Math.sin(lean)];
        standing(p, x, lean, true, t > 3.4 && t < 6.6 ? 'dizzy' : 'worried', () => {});
        // The crank pin stands where the rod lets it: the rod keeps its length.
        const arm = 0.62, long = 3.15, d = Math.hypot(axle[0] - pad[0], axle[1] - pad[1]), up = Math.atan2(axle[1] - pad[1], axle[0] - pad[0]);
        const open = Math.acos(Math.min(1, Math.max(-1, (d * d + long * long - arm * arm) / (2 * d * long)))), pin = polar(long, up - open, ...pad);
        p.disc(...axle, 0.85, { fill: 'player' });
        p.bar(pad, pin, 0.26, { fill: 'steel' });
        p.disc(...pin, 0.2, { fill: 'graphite' });
        p.disc(...axle, 0.2, { fill: 'graphite', thick: 0 });
        p.disc(...pad, 0.22, { fill: 'graphite' });
        p.arrow(pad[0] + 0.75, pad[1] + 0.3, 0, 0.75, 'force', { width: 0.24 });
        p.label('100 N', pad[0] + 0.9, pad[1] + 0.8, 'force', 'right');
        p.label('crank', axle[0] + 0.9, axle[1], 'signal', 'right');
        if (t > 4.4 && t < 6.4) cross(p, -4, 2.6, t - 4.4, 0.7);
      },
    },
    {
      say: 'A screw makes many turns into a short distance and a huge {F:push}. Between screw and nut run threaded {signal:rollers}, so nothing scrapes.',
      alt: 'Left the end of a roller screw: six rollers circle between the yellow screw and the nut like planets. Right the side: the screw turns and the nut travels along it.',
      seconds: 9,
      still: 5,
      draw(p, t) {
        const turns = 4 * (ease(t, 0.3, 4.2) - ease(t, 4.8, 8.7)), turn = turns * TAU, screw = 0.62, roller = 0.33, y = -1.9;
        p.mat();
        rollerEnd(p, 0, 2.35, 0.95, 0.5, turn);
        p.label('screw', 0, 2.35 + 0.35, 'velocity', 'up');
        p.label('rollers walk around', -2.1, 3.4, 'signal', 'left');
        p.label('nut', 1.7, 0.9, 'signal', 'right');
        p.box(-5.1, y, 1, 1.7, { fill: 'player', round: 0.2 });
        thread(p, -4.6, 5.4, y, screw, 0.75, turns);
        const nut = -2.5 + 0.75 * turns;
        rollerNut(p, nut, y, 2, screw, roller, turn);
        p.label(`nut: ${num(5 * turns)} mm`, nut, y - 1.5, 'signal', 'down');
        p.label('motor', -4.9, y - 0.9, 'velocity', 'down');
      },
    },
    {
      say: 'One plain ridge that carries all the {F:push} gets crushed. Six rollers with ten ridges each {goal:share} it among 60 spots.',
      alt: 'Above, one ridge carries the whole push as one thick arrow and gets hot and bent. Below, a row of ridges carries many small arrows and stays cool.',
      seconds: 7,
      still: 3.5,
      draw(p, t) {
        const k = during(t, 0.6, 6, 1), hot = ease(t, 1, 3) * (1 - ease(t, 6, 6.8));
        p.mat();
        const saw = (x0: number, n: number, y: number, step: number, high: number): P[] => Array.from({ length: 2 * n + 1 }, (_, i): P => [x0 + (i * step) / 2, y + (i % 2 ? high : 0)]);
        // One ridge of a plain nut pushes along the screw, on one ridge of the screw. The red one bends.
        const give = 0.32 * hot;
        p.box(0, 1.1, 10.6, 1, { fill: 'steel', round: 0.05 });
        p.shape([[-1, 1.55], [give, 2.6 - give / 2], [1, 1.55]], { fill: hot > 0.4 ? 'danger' : 'steel', thick: 0.05 });
        p.shape([[-5.3, 2.7], [-2.05, 2.7], [-1.05 + give, 1.65], [-0.02 + give, 2.7], [3.4, 2.7], [3.4, 3.5], [-5.3, 3.5]], { fill: 'graphite', thick: 0.05 });
        p.arrow(-0.75 + give - 3.4 * k, 2.14, 3.4 * k, 0, 'force', { width: 0.55 });
        p.label('one ridge: 2500 N', -2.6, 3.5, 'danger', 'up');
        p.label('screw', 4.4, 1.1, 'signal', 'up');
        // Many ridges: the screw below, a roller above, both pressed together along the screw.
        const y = -3.3, step = 0.98;
        p.shape([[-4.9, y - 1], ...saw(-4.9, 10, y, step, 0.7), [4.9, y - 1]], { fill: 'steel', thick: 0.05 });
        p.shape([[-4.82, y + 1.6], ...saw(-4.82, 10, y + 0.12, step, 0.7), [4.98, y + 1.6]], { fill: 'brass', thick: 0.05 });
        for (let i = 0; i < 10; i++) p.arrow(-4.9 + (i + 0.27) * step - 0.55 * k, y + 0.37, 0.55 * k, 0, 'force', { width: 0.13 });
        p.label('screw', 4.4, y - 0.35, 'signal', 'down');
        p.label('one of six rollers: 42 N each', -1.6, y + 1.6, 'goal', 'up');
      },
    },
    {
      say: 'The {L:lead} is the distance for one turn. Make it finer, and the same motor {F:pushes} harder, but it climbs slower. Can it lift the robot?',
      alt: 'An upright screw with a nut carries a robot. The player drags two ridges closer together. The orange push grows until it lifts the robot, slowly.',
      seconds: 6,
      still: 3,
      drag: { L: { label: 'Lead', min: 0.005, max: 0.03, value: 0.03, step: 0.001, at: ({ L }) => [-4.9, -3.6 + 110 * L] } },
      numbers: ({ L }) => ({ T: TORQUE, F: (0.8 * TAU * TORQUE) / L }),
      formula: 'F = 0.8 * 2 pi * T / L',
      twice: 'Twice the {L:lead}: twice as fast, but half the {F:push}. The 0.8 is what friction leaves.',
      draw(p, t, { L, F }) {
        const strong = F >= ROBOT, lead = 110 * L, x = -3.1, speed = 1.1, turns = strong ? speed * t : 0.03 * Math.sin(t * 20), y = strong ? -1.4 + Math.min(1.5, turns * lead * 0.45) : -1.4 + turns * lead;
        p.mat();
        // The screw stands in its motor. Its ridges are drawn at five times their size.
        p.at(x, 0, { turn: 90 * DEG }, () => thread(p, -3.6, 4.4, 0, 0.55, lead, strong ? turns * 0.45 : turns));
        p.box(x, -4, 1.9, 1.1, { fill: 'player', round: 0.25 });
        for (const d of [0, lead]) p.line([[-5.2, -3.6 + d], [-3.7, -3.6 + d]], 'signal', { width: 0.06, dash: true });
        p.at(x, y, { turn: 90 * DEG }, () => rollerNut(p, 0, 0, 0.9, 0.55, 0.26, turns * TAU * 0.45));
        p.spin(x, -2.75, 0.85, 200 * DEG, 'torque', { width: 0.24 });
        p.box(x + 3.2, y, 4.2, 0.4, { fill: 'graphite', round: 0.1 });
        p.box(x + 4, y + 1.05, 1.7, 1.6, { fill: 'shell', round: 0.3 });
        head(p, x + 4, y + 2.75, 1.2, strong ? 'happy' : 'worried');
        p.arrow(x + 4, y - 0.35 - Math.min(2.6, F * 0.00104), 0, Math.min(2.6, F * 0.00104), 'force', { width: 0.42 });
        p.label(`${num(F)} N`, x + 4.6, y - 1, 'force', 'right');
        p.label(strong ? 'lifts it' : `needs ${ROBOT} N`, 3.2, 4.2, strong ? 'goal' : 'danger', 'up');
        p.label(`${num(1000 * L)} mm`, -4.9, -3.6 + lead + 0.4, 'signal', 'up');
      },
    },
    {
      say: 'Two screws move an ankle. If one gets {signal:longer} and one shorter, it leans sideways. If both get longer, it leans back. Watch that in the game.',
      alt: 'Left a robot from the front: its left screw gets longer, the right one shorter, and it leans over; then the other way. Right a robot from the side: its screws get longer and it leans back.',
      seconds: 8,
      still: 2,
      draw(p, t) {
        const side = 11 * DEG * Math.sin((t / 8) * TAU), back = 11 * DEG * Math.sin((t / 8) * TAU), a = -3.1, b = 2.7, lead = 0.055;
        p.floor(-4.2);
        // From the front. Lengths follow from the lean, and the motors turn as far as that takes.
        const top = (x: number, dx: number, lean: number): P => { const c = Math.cos(lean), s = Math.sin(lean); return [x + dx * c - 2.7 * s, -3.25 + dx * s + 2.7 * c]; };
        standing(p, a, -side, false, 'happy', () => {});
        const ends: [P, P][] = [-1, 1].map((k) => [[a + k * 0.95, -3.6], top(a, k * 0.95, -side)]);
        const length = ([from, to]: [P, P]) => Math.hypot(to[0] - from[0], to[1] - from[1]);
        for (const e of ends) rod(p, ...e, (length(e) - 3.05) / lead);
        standing(p, b, back, true, 'happy', () => {});
        const front: [P, P] = [[b + 1.3, -3.6], top(b, 0.85, back)];
        rod(p, ...front, (length(front) - 3.05) / lead);
        const name = (d: number) => (d > 0 ? 'longer' : 'shorter');
        if (Math.abs(side) > 3 * DEG) {
          p.label(name(side), a - 1.7, -1.7, 'signal', 'left');
          p.label(name(-side), a + 1.55, -1.7, 'signal', 'right');
          p.label(`both ${name(back)}`, b + 1.7, -1.6, 'signal', 'right');
        }
        p.label('front', a, -4.5, 'signal', 'down');
        p.label('side', b, -4.5, 'signal', 'down');
      },
    },
  ],
  live: {
    formula: { crank: 'F = T / r', screw: 'F = 0.8 * 2 pi * T / L' },
    say: ({ screw, F }) => (screw ? 'The screw can push with 2513 N.' : F > 95 ? 'The crank is at its limit: 100 N.' : 'The crank gives up at 100 N.'),
    every: 0.3,
  },
  won: ({ most }) => `One ankle screw carried up to {F:${num(most)} N}. A crank on the same motor ends at 100 N. The price of the screw: only 5 mm for each turn.`,
});
