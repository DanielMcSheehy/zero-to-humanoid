import { DEG, bench, cross, defineLesson, during, ease, mix, num, tick, track } from '@lesson';
import type { P, Pen, Scene } from '@lesson';
import { reachBody } from './l8a-serial-lesson.ts';

const NEAREST = 0.19, FARTHEST = 0.38, SLOT = 0.36; // metres from the post, as in the game
const RACKS = [180, 60, 0]; // degrees around the post, as in the game

/** A tray with two glasses, on its own floor at x, y. */
function tray(p: Pen, x: number, y: number, turn = 0): void {
  p.at(x, y, { turn }, () => {
    glass(p, -0.4, 0.09, 0);
    glass(p, 0.4, 0.09, 0);
    p.box(0, 0, 1.9, 0.18, { fill: 'wood', round: 0.05 });
  });
}
function glass(p: Pen, x: number, y: number, turn: number): void {
  p.at(x, y, { turn }, () => {
    p.box(0, 0.4, 0.42, 0.8, { fill: 'white', round: 0.08 });
    p.box(0, 0.27, 0.34, 0.46, { fill: 'rose', round: 0.06, thick: 0 });
  });
}
/** The arm from the side: a carriage on a post, and a boom with a flat fork that ends at `x`. `y` is the top of the fork. */
function sideArm(p: Pen, post: number, x: number, y: number, floor: number): void {
  p.box(post, floor + 0.2, 1.9, 0.4, { fill: 'graphite' });
  p.bar([post, floor + 0.4], [post, 3.6], 0.42, { fill: 'steel' });
  p.bar([x - 7.4, y - 0.12], [x - 1.8, y - 0.12], 0.42, { fill: 'sky' });
  p.box(x - 0.95, y - 0.07, 1.9, 0.14, { fill: 'steel', round: 0.04 });
  p.box(post, y - 0.12, 0.95, 0.95, { fill: 'mint' });
}

const reach: Scene = {
  camera: { from: [0.12, -1.12, 0.9], look: [0, 0, 0.22] }, mat: { size: [1, 0.9] },
  mjcf: bench(`<worldbody><geom type="cylinder" size=".08 .012" pos="0 0 .012" material="graphite"/><geom type="cylinder" size=".055 .03" pos="0 0 .05" material="mint"/>
    <body name="post"><joint name="turn" axis="0 0 1"/><geom type="cylinder" size=".022 .24" pos="0 0 .3" material="steel"/><geom type="cylinder" size=".03 .01" pos="0 0 .545" material="graphite"/>
      <body name="lift"><joint name="lift" type="slide" axis="0 0 1"/><geom type="cylinder" size=".042 .034" material="mint"/>
        <body name="boom"><joint name="reach" type="slide" axis="1 0 0"/><geom type="box" size=".145 .014 .012" pos="-.205 0 0" material="sky"/><geom type="box" size=".008 .03 .012" pos="-.062 0 0" material="graphite"/>
          <geom type="box" size=".052 .006 .003" pos="-.004 .02 -.003" material="steel"/><geom type="box" size=".052 .006 .003" pos="-.004 -.02 -.003" material="steel"/>
          <site name="fork"/></body></body></body></worldbody>`),
  start({ sim, viz }) {
    const turn = sim.joint('turn'), lift = sim.joint('lift'), slide = sim.joint('reach'), body = reachBody(viz, 0.17), rim = viz.line('player', { width: 0.006, shadow: false });
    const names = [viz.label('turn: a circle', 'player'), viz.label('and reach: a ring', 'player'), viz.label('and height: a thick pipe', 'player')], fork = sim.site('fork').pos, at = fork.clone();
    return (t) => {
      const around = ease(t, 0.4, 3), wide = ease(t, 3.6, 5.2), high = ease(t, 5.8, 7.6), start = 200 * DEG;
      const angle = start + around * 2 * Math.PI, inner = mix(FARTHEST - 0.012, NEAREST, wide), top = mix(0.115, 0.4, high);
      turn.pos = angle + 0.5 * Math.sin(Math.max(0, t - 3.6) * 1.1); slide.pos = mix(FARTHEST, NEAREST, wide) + (FARTHEST - NEAREST) * ease(t, 7.8, 8.8); lift.pos = top;
      body.set((i, j, k, out) => {
        const a = mix(start, angle, i), r = mix(inner, FARTHEST, j);
        out[0] = r * Math.cos(a); out[1] = r * Math.sin(a); out[2] = mix(0.1, top, k);
      });
      const stage = t < 3.6 ? 0 : t < 5.8 ? 1 : 2;
      names.forEach((name, i) => { name.visible = i === stage; });
      names[stage].at(at.set(0, 0, 0.6), 0);
      rim.set(at.set(0, 0, fork.z), fork);
    };
  },
};

// From above, for the drag. The fork slides past the post, 20 cm behind it.
const U = 12.5, POST: P = [0, -2.6], BACK = 0.2;
const over = (x: number, y: number): [number, number] => [POST[0] + U * x, POST[1] + U * y];
function topArm(p: Pen, [px, py]: P, u: number, turn: number, r: number, carries = false): void {
  p.at(px, py, { turn }, () => {
    if (carries) p.box(u * r, 0, u * 0.09, u * 0.09, { fill: 'wood', round: 0.05 });
    for (const side of [-1, 1]) p.box(u * (r - 0.004), side * u * 0.02, u * 0.104, u * 0.014, { fill: 'steel', round: 0.05, thick: carries ? 0 : 0.05 });
    p.box(u * (r - 0.062), 0, u * 0.016, u * 0.062, { fill: 'graphite', round: 0.05 });
    p.box(u * (r - 0.205), 0, u * 0.29, u * 0.03, { fill: 'sky' });
    p.disc(0, 0, u * 0.055, { fill: 'mint' });
    p.disc(0, 0, u * 0.024, { fill: 'steel' });
  });
}

const FLOOR = -4.3;
export default defineLesson({
  symbols: {
    r: { name: 'reach', color: 'signal', unit: 'cm', times: 100 }, x: { name: 'right', color: 'player', unit: 'cm', times: 100 }, y: { name: 'back', color: 'goal', unit: 'cm', times: 100 },
  },
  steps: [
    {
      say: 'A robot must bring this full tray to the upper shelf. An arm that tilts {danger:spills} it. A carriage that climbs a post keeps it level.',
      alt: 'A tilting boom raises a tray, and two glasses slide off. Then an arm on a post lifts the tray level and slides it onto the high shelf.',
      seconds: 10, still: 3.4,
      draw(p, t) {
        const shelf = 1.75, rack = 4.9;
        p.floor(FLOOR);
        p.box(rack, (3 + FLOOR) / 2, 0.35, 3 - FLOOR, { fill: 'shell' });
        for (const y of [shelf - 0.18, -1.6]) p.box(rack - 1.1, y, 2.3, 0.16, { fill: 'mint', round: 0.05 });
        if (t < 4.7) {
          const tilt = 34 * DEG * ease(t, 0.5, 2.8), hub: P = [-3.6, -1.6];
          p.box(hub[0], (hub[1] + FLOOR) / 2, 1.2, hub[1] - FLOOR, { fill: 'mint', round: 0.2 });
          p.at(...hub, { turn: tilt }, () => {
            p.bar([-0.8, 0], [4, 0], 0.42, { fill: 'sky' });
            p.box(4.6, 0.05, 1.9, 0.14, { fill: 'steel', round: 0.04 });
            p.box(4.6, 0.22, 1.9, 0.18, { fill: 'wood', round: 0.05 });
          });
          p.disc(...hub, 0.5, { fill: 'graphite' });
          // The glasses ride along until they slip, tip over the lower edge of the tray and fall.
          for (const [i, along] of [4.2, 5].entries()) {
            const slip = Math.max(0, t - 1.85 - 0.25 * i), s = along - 3.2 * slip * slip, edge = 3.6;
            const now = Math.max(edge, s), x = hub[0] + now * Math.cos(tilt) - 0.31 * Math.sin(tilt), y = hub[1] + now * Math.sin(tilt) + 0.31 * Math.cos(tilt);
            const fall = Math.max(0, slip - Math.sqrt((along - edge) / 3.2)), low = FLOOR + 0.22;
            if (fall > 0) glass(p, x - (1 - 0.9 * i) * Math.min(fall, 0.9), Math.max(low, y + 0.3 - 7 * fall * fall), Math.min(90 * DEG, tilt + 3 * fall));
            else glass(p, x, y, tilt);
          }
          cross(p, 2.9, 3.4, t - 2.6, 0.65);
        } else {
          const y = mix(-1.55, shelf + 0.12, ease(t, 5, 6.8)) - 0.12 * ease(t, 8.3, 8.7), x = mix(1.8, 4.6, ease(t, 7, 8.2));
          sideArm(p, -2.4, x, y, FLOOR);
          tray(p, x - 0.9, y + 0.09);
          tick(p, 2.6, 3.4, t - 8.7, 0.65);
        }
      },
    },
    {
      say: 'Turn, reach and height have one motor each. They add up to {player:a circle, a ring, a thick pipe}. A pipe is a cylinder, hence the name.',
      alt: 'A 3D arm on a post. Turning draws a circle, reaching in and out fills it to a ring, and climbing stacks the ring to a thick hollow cylinder.',
      seconds: 10, still: 8.9, scene: reach,
    },
    {
      say: 'Drag the fork past the post. How far must the boom {r:reach}? It is the long side of a triangle with the sides {x:right} and {y:back}.',
      alt: 'From above, a yellow knob moves the fork along a line behind the post. A triangle shows how far right, how far back and how far out it is.',
      drag: { x: { label: 'Fork to the right', min: -0.3, max: 0.3, value: -0.21, step: 0.01, at: ({ x }) => over(x, BACK) } },
      numbers: ({ x }) => ({ y: BACK, r: Math.hypot(x, BACK) }),
      formula: 'r = sqrt(x^2 + y^2)', twice: 'Twice as far {x:right} and twice as far {y:back}: twice the {r:reach}, and the same turn.',
      draw(p, _, { x, y, r }) {
        const ring: P[] = [], turn = Math.atan2(y, x);
        for (let i = 0; i <= 40; i++) ring.push(over(FARTHEST * Math.cos((i / 40) * Math.PI), FARTHEST * Math.sin((i / 40) * Math.PI)));
        for (let i = 40; i >= 0; i--) ring.push(over(NEAREST * Math.cos((i / 40) * Math.PI), NEAREST * Math.sin((i / 40) * Math.PI)));
        p.mat();
        p.area(ring, 'white', 0.35);
        p.line([over(-0.36, y), over(0.36, y)], 'white', { width: 0.07, dash: true });
        topArm(p, POST, U, turn, r);
        const hand = over(x, y), foot = over(x, 0);
        p.line([POST, hand], 'signal', { width: 0.13 });
        if (Math.abs(x) > 0.005) p.arrow(...POST, foot[0] - POST[0], 0, 'player', { width: 0.2 });
        p.arrow(...foot, 0, hand[1] - foot[1], 'goal', { width: 0.2 });
        p.label(`${num(100 * x)} cm`, (POST[0] + foot[0]) / 2, POST[1] - 0.25, 'player', 'down');
        p.label(`${num(100 * y)} cm`, foot[0] + (x < 0 ? -0.15 : 0.15), (foot[1] + hand[1]) / 2, 'goal', x < 0 ? 'left' : 'right');
        p.label(`turn ${num(turn / DEG)}°, reach ${num(100 * r)} cm`, 0, 3.2, 'signal', 'up');
      },
    },
    {
      say: 'The fork goes in below the tray, {goal:lifts} it off the shelf and pulls straight back. Without the lift, it comes back empty.',
      alt: 'The fork slides in below a tray and straight out again: the tray stays. The second time it lifts the tray first, and the tray comes along.',
      seconds: 11, still: 8.4,
      draw(p, t) {
        const shelf = -0.6, good = t > 5, s = good ? t - 5 : t, far = 4.5, near = 1.9;
        const lift = good ? ease(s, 1.7, 2.7) : 0, back = good ? ease(s, 3.2, 4.6) : ease(s, 2, 3.2), x = mix(near, far, ease(s, 0.3, 1.5) - back), y = shelf - 0.32 + 0.75 * lift;
        const on = good && y >= shelf, now = s < 1.5 ? 'in below' : good ? (s < 2.8 ? 'lift' : 'straight back') : 'straight back';
        p.floor(FLOOR);
        p.box(4.9, (2.2 + FLOOR) / 2, 0.35, 2.2 - FLOOR, { fill: 'shell' });
        for (const level of [shelf, 2, -3]) p.box(3.8, level - 0.08, 2.3, 0.16, { fill: 'mint', round: 0.05 });
        tray(p, on ? x - 0.9 : far - 0.9, Math.max(shelf, y) + 0.09);
        sideArm(p, -2.4, x, y, FLOOR);
        p.label(now, 0.2, 3.3, now === 'lift' ? 'goal' : 'signal', 'up');
        if (!good) { cross(p, 0.2, 2.3, t - 3.2, 0.6); if (t > 3.2) p.label('empty', x - 0.95, y + 0.25, 'danger', 'up'); }
        tick(p, 0.2, 2.3, s - 4.6, good ? 0.6 : 0);
      },
    },
    {
      say: 'Chip factories set machines in a ring around such arms, which pull in before they turn. In the game, watch the height of each shelf.',
      alt: 'From above: the arm takes a tray out of the left rack, pulls it in, turns past the others and slides it straight into the next rack.',
      seconds: 10, still: 5,
      draw(p, t) {
        const post: P = [0, -1.3], u = 12, turn = track(t, [[1.9, 180], [4, 60], [6.8, 60], [8, 180]]) * DEG;
        const r = track(t, [[0.4, SLOT], [1.8, 0.2], [4.2, 0.2], [5.4, SLOT], [5.9, SLOT], [6.8, 0.2], [8.1, 0.2], [9.2, SLOT]]), done = t > 5.4;
        p.mat();
        p.arc(...post, u * NEAREST, -0.6, Math.PI + 0.6, 'white', { width: 0.07, dash: true });
        for (const a of RACKS) p.at(...post, { turn: a * DEG }, () => {
          p.box(u * 0.418, 0, u * 0.03, u * 0.13, { fill: 'shell' });
          for (const side of [-1, 1]) p.box(u * 0.364, side * u * 0.052, u * 0.098, u * 0.018, { fill: 'mint', round: 0.05 });
        });
        if (done) p.at(...post, { turn: 60 * DEG }, () => p.box(u * SLOT, 0, u * 0.09, u * 0.09, { fill: 'wood', round: 0.05 }));
        topArm(p, post, u, turn, r, !done);
        if (during(t, 0.3, 9.4) > 0.5) p.label(t < 1.9 ? 'pull in' : t < 4.1 ? 'turn' : t < 5.8 ? 'reach' : 'back for the next', 0, -4.2, 'signal', 'up');
        tick(p, post[0] + u * SLOT * 0.5 - 1.3, post[1] + u * SLOT * 0.87, t - 5.4, 0.55);
      },
    },
  ],
  live: { formula: 'r = sqrt(x^2 + y^2)', say: ({ a, h }) => `Turn ${num(a)}°, height ${num(100 * h)} cm.` },
  won: ({ a, x1, y1, h1 }) => (y1 < 0.01 ? `The last tray sits straight to the right, on a shelf at ${num(100 * h1)} cm. With nothing {y:back}, the {r:reach} is all of its {x:${num(100 * x1)} cm}.`
    : `The last tray sits {x:${num(100 * x1)} cm} right and {y:${num(100 * y1)} cm} back, on a shelf at ${num(100 * h1)} cm. One turn to ${num(a)}° and a {r:reach} of ${num(100 * Math.hypot(x1, y1))} cm put it there.`),
});
