import { DEG, arm, bench, cross, defineLesson, during, ease, heat, mix, num, tick, track } from '@lesson';
import type { P, Pen, Scene } from '@lesson';
import { elbowOf, reachBody } from './l8a-serial-lesson.ts';

// Metres from the pivot, as in the game: mouth of an oven, middle of its casting, half the opening, and the boom.
const MOUTH = 0.6, SEAT = 0.77, HOLE = 0.055, GRAB = 0.715, SHORT = 0.36, LONG = 0.78;
const FLOOR = -4.2, HOT = heat(0.95);

/** An oven cut open, on the line that leaves the pivot at `tilt`. */
function oven(p: Pen, [x, y]: P, u: number, tilt: number, full: boolean, stand = true): void {
  if (stand) p.bar([x + u * 0.75 * Math.cos(tilt), y + u * 0.75 * Math.sin(tilt) - 0.5], [x + u * 0.75 * Math.cos(tilt), FLOOR], 0.5, { fill: 'graphite' });
  p.at(x, y, { turn: tilt }, () => {
    p.box(u * 0.735, 0, u * 0.27, u * 2 * HOLE, { fill: '#5a2a26', round: 0, thick: 0 });
    p.box(u * 0.865, 0, u * 0.025, u * 0.16, { fill: HOT, round: 0.05 });
    for (const side of [-1, 1]) p.box(u * 0.735, side * u * (HOLE + 0.015), u * 0.27, u * 0.03, { fill: 'stone', round: 0.05 });
    if (full) p.box(u * SEAT, 0, u * 0.056, u * 0.056, { fill: HOT, round: 0.06 });
  });
}
/** The arm from the side: pedestal, turret, and a boom that slides through its housing. */
function polar(p: Pen, [x, y]: P, u: number, tilt: number, reach: number, holds = false): void {
  p.box(x, FLOOR + 0.2, 2.4, 0.4, { fill: 'graphite' });
  p.box(x, (y - 0.9 + FLOOR) / 2, 1.8, y - 0.9 - FLOOR, { fill: 'shell', round: 0.2 });
  p.box(x, y - 0.55, 0.9, 1.3, { fill: 'graphite' });
  p.at(x, y, { turn: tilt }, () => {
    if (holds) p.box(u * (reach + 0.055), 0, u * 0.056, u * 0.056, { fill: HOT, round: 0.06 });
    p.bar([u * (reach - 0.6), 0], [u * (reach - 0.02), 0], 0.36, { fill: 'steel' });
    p.box(u * (reach - 0.012), 0, u * 0.028, u * 0.054, { fill: 'graphite', round: 0.05 });
    p.box(0, 0, u * 0.26, 0.85, { fill: 'sky' });
  });
  p.disc(x, y, 0.3, { fill: 'graphite' });
}

const U = 10, HUB: P = [-3.5, -0.5];
// The bent arm of the first step. Its hand moves in along the middle of the oven until the forearm meets the upper lip.
const ELBOW = [4.4, 4.2] as const, ROOT: P = [-3.5, -1.6], THICK = 0.4;
const JAM = (() => {
  const lip = HUB[0] + U * MOUTH;
  for (let x = lip; x < 6; x += 0.01) {
    const elbow = elbowOf(ROOT, [x, HUB[1]], ...ELBOW), slope = Math.atan2(elbow[1] - HUB[1], x - elbow[0]);
    if ((x - lip) * Math.tan(slope) + THICK / 2 / Math.cos(slope) > U * HOLE) return x;
  }
  return 6;
})();

const piece: Scene = {
  camera: { from: [0.6, -1.55, 1.15], look: [0, 0.05, 0.38] }, mat: { size: [1.3, 1] },
  mjcf: bench(`<worldbody><geom type="box" size=".13 .12 .02" pos="0 -.25 .02" material="iron"/><geom type="box" size=".1 .09 .11" pos="0 -.25 .15" material="shell"/>
    <body name="turret" pos="0 -.25 .42"><joint name="turn" axis="0 0 -1"/><geom type="cylinder" size=".075 .02" pos="0 0 -.14" material="graphite"/>
      <geom type="box" size=".012 .04 .075" pos=".058 0 -.05" material="graphite"/><geom type="box" size=".012 .04 .075" pos="-.058 0 -.05" material="graphite"/>
      <body name="housing"><joint name="tilt" axis="1 0 0"/><geom type="box" size=".04 .15 .035" material="sky"/><geom type="cylinder" size=".024 .075" euler="0 90 0" material="graphite"/>
        <body name="boom"><joint name="reach" type="slide" axis="0 1 0"/><geom type="capsule" size=".012" fromto="-.018 -.6 0 -.018 -.03 0" material="steel"/><geom type="capsule" size=".012" fromto=".018 -.6 0 .018 -.03 0" material="steel"/>
          <geom type="cylinder" size=".027 .014" pos="0 -.014 0" euler="90 0 0" material="graphite"/><site name="tip"/></body></body></body></worldbody>`),
  start({ sim, viz }) {
    const turn = sim.joint('turn'), tilt = sim.joint('tilt'), slide = sim.joint('reach'), body = reachBody(viz, 0.15), tip = sim.site('tip').pos, at = tip.clone();
    const names = [viz.label('turn: an arc', 'player'), viz.label('and tilt: a piece of a ball', 'player'), viz.label('and reach: a thick piece', 'player')];
    const [left, right, low, high] = [-70, 60, -20, 35].map((a) => a * DEG);
    return (t) => {
      const swung = ease(t, 0.4, 2.6), up = ease(t, 3.2, 4.8), thick = ease(t, 5.4, 7), a1 = mix(left, right, swung), b1 = mix(low + 1.2 * DEG, high, up), r0 = mix(LONG - 0.015, SHORT, thick);
      turn.pos = a1 - 0.7 * ease(t, 7.2, 8.4); tilt.pos = b1 - 0.4 * ease(t, 7.4, 8.8); slide.pos = r0 + (LONG - SHORT) * ease(t, 7.4, 8.8);
      body.set((i, j, k, out) => {
        const a = mix(left, a1, i), b = mix(low, b1, j), r = mix(r0, LONG, k);
        out[0] = r * Math.cos(b) * Math.sin(a); out[1] = -0.25 + r * Math.cos(b) * Math.cos(a); out[2] = 0.42 + r * Math.sin(b);
      });
      const stage = t < 3.2 ? 0 : t < 5.4 ? 1 : 2;
      names.forEach((name, i) => { name.visible = i === stage; });
      names[stage].at(at.set(0, 0.1, 0.86), 0);
    };
  },
};

// The drag: a casting that floats in the air, a little up and far out.
const BIG = 10.5, FOOT: P = [-3.4, -1.5], THERE = { tilt: 24 * DEG, r: 0.68 };
const out = (b: number, r: number): [number, number] => [FOOT[0] + BIG * r * Math.cos(b), FOOT[1] + BIG * r * Math.sin(b)];

const OVENS = [-36, 4, 42]; // turn of the three ovens of the game, in degrees to the right

export default defineLesson({
  symbols: {
    b: { name: 'tilt', color: 'player', unit: '°', times: 1 / DEG }, r: { name: 'reach', color: 'signal', unit: 'cm', times: 100 }, h: { name: 'height', color: 'goal', unit: 'cm', times: 100 },
  },
  steps: [
    {
      say: 'A hot casting sits deep in an oven, where nobody wants to reach. A bent arm {danger:hits the lip}. A straight boom slides in and out.',
      alt: 'An oven cut open. The forearm of a bent arm meets the upper lip. Then a straight boom slides through the mouth, takes the casting and pulls it out.',
      seconds: 11, still: 3,
      draw(p, t) {
        const bent = t < 4.6, got = t > 7.6;
        p.floor(FLOOR);
        oven(p, HUB, U, 0, !got);
        if (bent) {
          const x = mix(0.4, JAM, ease(t, 0.3, 1.9)) + during(t, 1.9, 4) * 0.03 * (Math.sin(t * 36) - 1), hand: P = [x, HUB[1]];
          p.box(ROOT[0], FLOOR + 0.2, 2.4, 0.4, { fill: 'graphite' });
          p.box(ROOT[0], (ROOT[1] + FLOOR) / 2, 1.1, ROOT[1] - FLOOR, { fill: 'mint', round: 0.2 });
          arm(p, [ROOT, elbowOf(ROOT, hand, ...ELBOW), hand], { width: THICK });
          p.disc(...hand, 0.24, { fill: 'graphite' });
          cross(p, HUB[0] + U * MOUTH - 0.3, HUB[1] + 1.9, t - 1.9, 0.6);
        } else {
          polar(p, HUB, U, 0, track(t, [[5, 0.42], [7.4, GRAB], [7.8, GRAB], [9.8, 0.42]]), got);
          tick(p, 0.9, 1.4, t - 9.8, 0.6);
        }
      },
    },
    {
      say: 'Turn, tilt and reach have one motor each. They add up to {player:an arc, a piece of a ball, a thick piece}. That is all this arm can reach.',
      alt: 'A 3D arm with a straight boom. Turning draws an arc, tilting widens it to a piece of a ball, sliding the boom in makes that piece thick.',
      seconds: 10, still: 8.4, scene: piece,
    },
    {
      say: 'Tilt the boom, then slide it. Part of its {r:reach} lifts the tip {h:high}, the rest goes forward. Try to touch the casting.',
      alt: 'A boom with two yellow knobs, one to tilt it and one to slide it out. A triangle shows how high and how far out the tip is.',
      drag: {
        b: { label: 'Tilt', min: -15 * DEG, max: 35 * DEG, value: 6 * DEG, step: DEG, at: ({ b }) => out(b, 0.24) },
        r: { label: 'Reach', min: 0.4, max: LONG, value: 0.45, step: 0.01, at: ({ b, r }) => out(b, r) },
      },
      numbers: ({ b, r }) => ({ h: r * Math.sin(b) }),
      formula: 'h = r * sin(b)', twice: 'Twice the {r:reach}: twice the {h:height}, on the same straight line.',
      draw(p, _, { b, r, h }) {
        const area: P[] = [], tip = out(b, r), foot: P = [tip[0], FOOT[1]], touch = Math.hypot(out(THERE.tilt, THERE.r)[0] - tip[0], out(THERE.tilt, THERE.r)[1] - tip[1]) < 0.5;
        for (let i = 0; i <= 20; i++) area.push(out((-15 + 2.5 * i) * DEG, LONG));
        for (let i = 20; i >= 0; i--) area.push(out((-15 + 2.5 * i) * DEG, 0.4));
        p.floor(FLOOR);
        p.area(area, 'player', 0.16);
        p.line([FOOT, out(b, 0.86)], 'signal', { width: 0.07, dash: true });
        p.box(...out(THERE.tilt, THERE.r), 0.62, 0.62, { fill: touch ? 'goal' : HOT, turn: THERE.tilt, round: 0.08 });
        polar(p, FOOT, BIG, b, r);
        p.line([FOOT, foot], 'white', { width: 0.1 });
        if (Math.abs(h) > 0.006) p.arrow(...foot, 0, tip[1] - foot[1], 'goal', { width: 0.24 });
        p.label(`${num(100 * h)} cm high`, foot[0] + 0.6, (foot[1] + tip[1]) / 2, 'goal', 'right');
        p.label(`${num(100 * r * Math.cos(b))} cm forward`, (FOOT[0] + foot[0]) / 2 + 0.6, FOOT[1] - (b < 0 ? -1.3 : 0.75), 'signal', b < 0 ? 'up' : 'down');
        p.label(touch ? 'touched' : `tilt ${num(b / DEG)}°, reach ${num(100 * r)} cm`, 0, 3.9, touch ? 'goal' : 'signal', 'up');
      },
    },
    {
      say: 'If you swing while the boom is still {danger:inside}, it jams. So pull it straight {r:out} first, then swing to the tank.',
      alt: 'With its boom deep in a slanted oven the arm tries to tilt and jams. Then it pulls the casting straight out, tilts down and drops it into a water tank.',
      seconds: 11, still: 2.6,
      draw(p, t) {
        // 2.2 degrees are left until the palm meets the wall: 5.5 cm of hole, 2.7 cm of palm, 71.5 cm out.
        const aim = 14 * DEG, jam = -2.2 * DEG * during(t, 0.7, 4, 0.5) + during(t, 1.2, 3.6) * 0.3 * DEG * (1 + Math.sin(t * 36));
        const tilt = track(t, [[6.3, 0], [8, -34]]) * DEG + aim + jam, r = track(t, [[4.6, GRAB], [6.2, 0.42]]), drop = ease(t, 8.5, 9.2);
        const tank = HUB[0] + U * 0.475 * Math.cos(-20 * DEG), from: P = [HUB[0] + U * (r + 0.055) * Math.cos(tilt), HUB[1] + U * (r + 0.055) * Math.sin(tilt)];
        p.floor(FLOOR);
        oven(p, HUB, U, aim, false);
        p.box(tank, FLOOR + 0.75, 1.9, 1.5, { fill: 'mint' });
        if (t < 8.5) polar(p, HUB, U, tilt, r, true);
        else {
          p.box(from[0], mix(from[1], FLOOR + 0.6, drop), 0.56, 0.56, { fill: heat(0.95 - 0.8 * ease(t, 9.1, 10)), round: 0.06 });
          polar(p, HUB, U, tilt, r);
        }
        p.box(tank, FLOOR + 0.62, 1.6, 1.1, { fill: 'rgb(150 196 240 / 0.6)', thick: 0, round: 0.06 });
        if (t < 4.4) {
          cross(p, HUB[0] + U * MOUTH - 0.5, 2.6, t - 1.3, 0.6);
          if (t > 1.3) p.label('stuck', HUB[0] + U * MOUTH - 0.5, 3.4, 'danger', 'up');
        } else p.label(t < 6.3 ? 'straight out' : t < 8.4 ? 'then swing' : 'and drop', 0, 3.4, 'goal', 'up');
        tick(p, tank + 1.6, FLOOR + 1.9, t - 9.4, 0.55);
      },
    },
    {
      say: 'Unimate, the first factory robot, was a polar arm for hot castings. In the game, turn and tilt until the line is {goal:green}, then reach.',
      alt: 'From above, an arm turns past three ovens. A line from its boom turns green when it points into a mouth, and only then the boom slides in.',
      seconds: 10, still: 6.3,
      draw(p, t) {
        const u = 9, hub: P = [0, -3.5], turn = track(t, [[0.3, -70], [2.8, 4], [3.6, 4], [5, 42], [8.6, 42], [9.8, 10]]);
        const r = track(t, [[5.8, 0.42], [7, GRAB], [7.3, GRAB], [8.5, 0.42]]), aimed = OVENS.some((a) => Math.abs(a - turn) < 1.8), got = t > 7.15;
        p.mat();
        for (const a of OVENS) p.at(...hub, { turn: (90 - a) * DEG }, () => {
          p.box(u * 0.735, 0, u * 0.27, u * 2 * HOLE, { fill: '#5a2a26', round: 0, thick: 0 });
          p.box(u * 0.865, 0, u * 0.025, u * 0.16, { fill: HOT, round: 0.05 });
          for (const side of [-1, 1]) p.box(u * 0.735, side * u * (HOLE + 0.015), u * 0.27, u * 0.03, { fill: 'stone', round: 0.05 });
          if (a !== 42 || !got) p.box(u * SEAT, 0, u * 0.056, u * 0.056, { fill: HOT, round: 0.06 });
        });
        p.at(...hub, { turn: (90 - turn) * DEG }, () => {
          if (r < 0.7 && !got) p.line([[u * r, 0], [u * 0.73, 0]], aimed ? 'goal' : 'signal', { width: aimed ? 0.17 : 0.09 });
          if (got) p.box(u * (r + 0.055), 0, u * 0.056, u * 0.056, { fill: HOT, round: 0.06 });
          p.disc(0, 0, 0.75, { fill: 'graphite' });
          p.bar([u * Math.max(-0.12, r - 0.6), 0], [u * (r - 0.02), 0], 0.34, { fill: 'steel' });
          p.box(u * (r - 0.012), 0, u * 0.028, u * 0.054, { fill: 'graphite', round: 0.05 });
          p.box(0.1, 0, u * 0.24, 0.85, { fill: 'sky' });
        });
        if (t < 8.6) p.label(got ? 'straight back' : aimed ? (t > 5.8 ? 'only reach' : 'aimed') : 'not yet', -3.6, -3.4, aimed ? 'goal' : 'signal', 'up');
      },
    },
  ],
  live: {
    formula: 'h = r * sin(b)',
    say: ({ a, inside }) => (inside ? 'Tip inside an oven: only {r:reach} can move.' : `Turn ${num(a)}°. The {h:height} counts from the pivot.`),
  },
  won: ({ a1, b1, r1 }) => `The last casting was ${num(Math.abs(a1))}° to the ${a1 < 0 ? 'left' : 'right'}, at a tilt of ${num(b1 / DEG)}°, {r:${num(100 * r1)} cm} out. So your tip was {h:${num(100 * Math.abs(r1 * Math.sin(b1)))} cm} ${b1 < 0 ? 'below' : 'above'} the pivot, and the boom ran on one straight line.`,
});
