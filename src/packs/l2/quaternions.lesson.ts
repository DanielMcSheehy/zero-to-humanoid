import { CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion, TorusGeometry, Vector3 } from 'three';
import { DEG, axes, bench, defineLesson, ease, num, track } from '@lesson';
import type { P, Pen, Scene } from '@lesson';
import { table } from './learn-l2-arm.ts';

const MIDDLE = 0.4; // height of the head, the same ball with a beam as in the game
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);

/** The ball of the game on its stand. `size` is its radius. */
const ball = (size: number, stand = true): string => bench(`
  <default><geom contype="0" conaffinity="0"/></default>
  <worldbody>
    ${stand ? `<geom type="cylinder" size=".1 .01" pos="0 0 .01" material="graphite"/><geom type="cylinder" size=".018 ${MIDDLE / 2 - 0.05}" pos="0 0 ${MIDDLE / 2 - 0.05}" material="steel"/>` : ''}
    <body name="ball" mocap="true" pos="0 0 ${MIDDLE}">
      <geom type="sphere" size="${size}" material="sky"/>
      <geom type="cylinder" size="${size * 0.32} ${size * 0.3}" pos="0 ${-size * 1.05} 0" euler="90 0 0" material="graphite"/>
      <geom type="cylinder" size="${size * 0.17} ${size * 0.15}" pos="0 0 ${size * 1.05}" material="rose"/>
      <site name="lens" pos="0 ${-size * 1.35} 0"/>
    </body>
  </worldbody>`);

const camera: Scene['camera'] = { from: [0.62, -1.12, 0.8], look: [0, 0, 0.4] };

/** A top view of the ball, looking along `a`. 0 is down, towards the viewer of the game. */
function above(p: Pen, at: P, a: number, size: number, alpha = 1): void {
  p.fade(alpha, () => p.at(...at, { turn: a, scale: size }, () => {
    p.box(0, -1, 0.62, 0.5, { fill: 'graphite', round: 0.08 });
    p.disc(0, 0, 1, { fill: 'sky' });
    p.disc(0, 0, 0.17, { fill: 'rose', thick: 0.04 });
  }));
}

const NUMBERS = ['w', 'x', 'y', 'z'] as const;

export default defineLesson({
  symbols: {
    a: { name: 'turn', color: 'signal', unit: '°', times: 1 / DEG },
    w: { name: 'first number', color: 'signal', digits: 2 },
    x: { name: 'x', digits: 2 }, y: { name: 'y', digits: 2 }, z: { name: 'z', digits: 2 },
  },
  steps: [
    {
      say: 'Two rings and a roll can point this eye anywhere. But look straight up, and two axles fall on one line: one {danger:direction is gone}.',
      alt: 'An eye in two rings. When it looks straight up, the axle for left and right and the axle of the beam lie on one line. Turning either of them now only spins the eye on the spot.',
      seconds: 10, still: 6.4,
      scene: {
        camera, mat: { size: [0.9, 0.7] }, mjcf: ball(0.1, false),
        start({ sim, viz }) {
          const eye = sim.body('ball'), lens = sim.site('lens'), beam = viz.line('energy', { width: 0.012, shadow: false }), end = new Vector3(), at = new Vector3(0, 0, MIDDLE);
          const steel = new MeshStandardMaterial({ color: 0x8d93a3, metalness: 0.5, roughness: 0.35, side: DoubleSide }), sand = new MeshStandardMaterial({ color: 0xc9a86a, metalness: 0.6, roughness: 0.35, side: DoubleSide });
          const ring = (r: number, material: MeshStandardMaterial) => {
            const group = viz.add(new Group());
            group.position.copy(at);
            group.add(new Mesh(new TorusGeometry(r, 0.0085, 12, 80), material));
            return group;
          };
          const outer = ring(0.3, steel), inner = ring(0.23, sand), pin = new Mesh(new CylinderGeometry(0.008, 0.008, 0.52, 12).rotateZ(Math.PI / 2), sand);
          inner.add(pin); // the up and down axle, through both rings
          const stand = [viz.line('signal', { width: 0.016 }), viz.line('danger', { width: 0.016 })], roll = [viz.line('signal', { width: 0.016 }), viz.line('danger', { width: 0.016 })];
          const low = new Vector3(0, 0, 0.02), high = new Vector3(0, 0, MIDDLE - 0.09), back = new Vector3(), tail = new Vector3();
          const side = viz.label('left and right'), spin = viz.label('roll'), lost = viz.label('one line', 'danger');
          const yaw = new Quaternion(), q = new Quaternion(), about = new Quaternion(), flat = new Quaternion().setFromAxisAngle(X, Math.PI / 2);
          return (t) => {
            const turn = 40 * DEG * (ease(t, 0.4, 1.4) - ease(t, 1.6, 2.6)) + 110 * DEG * (ease(t, 5, 6.4) - ease(t, 9.2, 10)), pitch = 90 * DEG * (ease(t, 2.8, 4.6) - ease(t, 8.8, 9.8)), rolled = 110 * DEG * (ease(t, 6.8, 8.2) - ease(t, 8.8, 9.6));
            yaw.setFromAxisAngle(Z, turn);
            q.copy(yaw).multiply(about.setFromAxisAngle(X, -pitch));
            outer.quaternion.copy(yaw).multiply(flat);
            inner.quaternion.copy(q);
            q.multiply(about.setFromAxisAngle(Y, rolled));
            eye.place(at, q);
            end.set(0, -0.38, 0).applyQuaternion(q).add(at);
            beam.set(lens.pos, end);
            const locked = pitch > 80 * DEG;
            back.set(0, 0.09, 0).applyQuaternion(q).add(at);
            tail.set(0, 0.23, 0).applyQuaternion(q).add(at);
            for (const k of [0, 1]) {
              stand[k].set(low, high.setZ(MIDDLE - 0.3));
              roll[k].set(back, tail);
              stand[k].visible = roll[k].visible = locked === (k === 1);
            }
            side.at(low.setZ(0.1), 0);
            low.setZ(0.02);
            spin.at(tail, 0.045);
            spin.visible = !locked;
            side.visible = !locked;
            lost.visible = locked;
            lost.at(at.setZ(0.1), 0);
            at.setZ(MIDDLE);
          };
        },
      },
    },
    {
      say: 'Here is another way. From any pose to any other, there is always {signal:one axle} with one turn around it. No rings, nothing to line up.',
      alt: 'Green lines show the next pose of the eye. Each time a dark axle shows up, and one single turn around it brings the eye there.',
      seconds: 9, still: 5.2,
      scene: {
        camera, mat: { size: [0.9, 0.7] }, mjcf: ball(0.13),
        start({ sim, viz }) {
          const eye = sim.body('ball'), lens = sim.site('lens'), goal = [viz.line('goal', { width: 0.012, shadow: false }), viz.line('goal', { width: 0.01, shadow: false })], beam = viz.line('energy', { width: 0.012, shadow: false }), end = new Vector3(), at = new Vector3(0, 0, MIDDLE);
          const axis = viz.arrow('signal', { scale: 1, width: 0.012 }), arc = viz.twist('signal', { full: 2 * Math.PI, radius: 0.21 }), tail = new Vector3(), long = new Vector3();
          const pose = (n: Vector3, a: number) => new Quaternion().setFromAxisAngle(n.normalize(), a);
          const poses = [new Quaternion(), pose(new Vector3(0.2, -0.3, 1), 1.9), pose(new Vector3(-1, 0.25, 0.2), 1.5)];
          const legs = poses.map((from, i) => {
            const to = poses[(i + 1) % 3], d = to.clone().multiply(from.clone().invert()), sign = d.w < 0 ? -1 : 1, n = new Vector3(d.x, d.y, d.z).multiplyScalar(sign);
            return { from, to, turn: 2 * Math.atan2(n.length(), d.w * sign), n: n.normalize() };
          });
          const q = new Quaternion(), about = new Quaternion();
          return (t) => {
            const i = Math.min(2, Math.floor(t / 3)), s = t - 3 * i, { from, to, turn, n } = legs[i], k = ease(s, 1, 2.5);
            q.copy(about.setFromAxisAngle(n, turn * k)).multiply(from);
            eye.place(at, q);
            goal[0].set(tail.set(0, -0.2, 0).applyQuaternion(to).add(at), long.set(0, -0.4, 0).applyQuaternion(to).add(at));
            goal[1].set(tail.set(0, 0, 0.13).applyQuaternion(to).add(at), long.set(0, 0, 0.21).applyQuaternion(to).add(at));
            goal[0].visible = goal[1].visible = k < 0.97;
            beam.set(lens.pos, end.set(0, -0.42, 0).applyQuaternion(q).add(at));
            axis.set(tail.copy(n).multiplyScalar(-0.3).add(at), long.copy(n).multiplyScalar(0.62));
            arc.set(tail.copy(n).multiplyScalar(0.2).add(at), long.copy(n).multiplyScalar(Math.max(0.05, turn * k)));
            arc.visible = turn * k > 0.5;
          };
        },
      },
    },
    {
      say: 'From above: {a:turn} it. The numbers walk round a circle, but only half as far. {w:w} is the cosine of half the turn.',
      alt: 'An eye seen from above turns with the knob. Next to it an arrow on a circle turns half as far. Its two sides are the numbers w and z.',
      drag: { a: { label: 'Turn', min: 0, max: 360 * DEG, value: 40 * DEG, step: DEG, at: ({ a }) => [-3.1 + 2.35 * Math.sin(a), 1.2 - 2.35 * Math.cos(a)] } },
      numbers: ({ a }) => ({ a, w: Math.cos(a / 2), z: Math.sin(a / 2) }),
      formula: 'w = cos(a / 2)', twice: '{a:90°} gives 0.71, twice as much gives 0. After a full turn all signs are swapped, and it is the same pose.',
      draw(p, t, { a, w, z }) {
        const eye: P = [-3.1, 1.2], c: P = [2.6, 1.2], r = 2.2, tip: P = [c[0] + r * w, c[1] + r * z];
        p.mat();
        above(p, eye, 0, 1, 0.22);
        p.line([[eye[0] + 1.2 * Math.sin(a), eye[1] - 1.2 * Math.cos(a)], [eye[0] + 2.2 * Math.sin(a), eye[1] - 2.2 * Math.cos(a)]], 'energy', { width: 0.16 });
        above(p, eye, a, 1);
        p.twist(...eye, 1.5, -90 * DEG, a, 'signal', { width: 0.16 });
        p.disc(...c, r + 0.25, { fill: 'white', thick: 0.06 });
        p.line([[c[0] - r, c[1]], [c[0] + r, c[1]]], '#aab4c8', { width: 0.05 });
        p.line([[c[0], c[1] - r], [c[0], c[1] + r]], '#aab4c8', { width: 0.05 });
        p.text('w', c[0] + r - 0.3, c[1] - 0.6, { size: 0.5 });
        p.text('z', c[0] - 0.55, c[1] + r - 0.35, { size: 0.5 });
        p.arc(...c, r, 0, a / 2, 'goal', { width: 0.12, alpha: 0.7 + 0.3 * Math.sin(t * 4) });
        p.line([tip, [tip[0], c[1]]], 'signal', { width: 0.07, dash: true });
        p.arrow(...c, tip[0] - c[0], tip[1] - c[1], 'signal', { width: 0.24 });
        p.label(`half: ${num(a / 2 / DEG)}°`, c[0], c[1] - r - 0.2, 'goal', 'down');
        p.label(`turn: ${num(a / DEG)}°`, eye[0], c[1] - r - 0.2, 'signal', 'down');
        const at = table(p, 0, -3.65, [[w, 0, 0, z]], { w: 1.7, h: 0.9, size: 0.6, tint: (_, k) => (k === 0 || k === 3 ? 'signal' : undefined) });
        for (const [k, name] of NUMBERS.entries()) p.text(name, at(0, k)[0], -2.7, { size: 0.5 });
      },
    },
    {
      say: 'x, y and z say where the {signal:axle} points. Same turn, other axle: they share the rest between them, and the squares always add up to 1.',
      alt: 'The eye turns by 120 degrees while its axle swings from upright to lying. The first number stays at one half, the other three change with the axle.',
      seconds: 9, still: 5.4,
      formula: 'w^2 + x^2 + y^2 + z^2 = 1',
      numbers(_, t) {
        const lie = 90 * DEG * track(t, [[0.6, 0.17], [2.6, 1], [3.6, 1], [5.2, 0.5], [7, 0.5], [8.6, 0.17]]), side = 55 * DEG * track(t, [[3.6, 0], [5.2, 1], [7, 1], [8.6, 0]]), s = Math.sin(60 * DEG);
        return { w: 0.5, x: -s * Math.sin(lie) * Math.cos(side), y: s * Math.sin(lie) * Math.sin(side), z: s * Math.cos(lie) };
      },
      scene: {
        camera, mat: { size: [0.9, 0.7] }, mjcf: ball(0.13),
        start({ sim, viz }) {
          const eye = sim.body('ball'), lens = sim.site('lens'), beam = viz.line('energy', { width: 0.012, shadow: false }), end = new Vector3(), at = new Vector3(0, 0, MIDDLE);
          const axis = viz.arrow('signal', { scale: 1, width: 0.013 }), arc = viz.twist('signal', { full: 2 * Math.PI, radius: 0.2 }), n = new Vector3(), tail = new Vector3(), long = new Vector3(), q = new Quaternion();
          const names = [viz.label('x'), viz.label('y'), viz.label('z')];
          // Red, green and blue rods, as in the game.
          for (const [i, dir] of [X, Y, Z].entries()) {
            const rod = viz.add(new Mesh(new CylinderGeometry(0.0055, 0.0055, 0.28, 10).translate(0, 0.14, 0), new MeshBasicMaterial({ color: [0xd9858c, 0x74bd9b, 0x7ba9dc][i] })));
            rod.position.copy(at);
            rod.quaternion.setFromUnitVectors(Y, dir);
          }
          return (_, { w, x, y, z }) => {
            q.set(x, y, z, w);
            eye.place(at, q);
            beam.set(lens.pos, end.set(0, -0.4, 0).applyQuaternion(q).add(at));
            n.set(x, y, z).normalize();
            axis.set(tail.copy(n).multiplyScalar(-0.28).add(at), long.copy(n).multiplyScalar(0.62));
            arc.set(tail.copy(n).multiplyScalar(0.21).add(at), long.copy(n).multiplyScalar(120 * DEG));
            for (const [i, dir] of [X, Y, Z].entries()) names[i].at(tail.copy(dir).multiplyScalar(0.32).add(at));
          };
        },
      },
    },
    {
      say: 'Right over the top, two of three angles {danger:jump} half a turn. Four numbers glide. In the game, read them: which axle, and how far?',
      alt: 'An eye follows a drone from the front over the top to the back. In the upper graph the angle lines jump at the top. In the lower graph the lines of w and x stay smooth.',
      seconds: 9, still: 6.4,
      draw(p, t) {
        const e = 180 * DEG * ease(t, 0.6, 7.6), up = Math.min(e, Math.PI - e) / DEG, over = e > 90 * DEG, now = e / DEG, c: P = [-4, -0.6], r = 1;
        p.mat();
        p.arc(...c, r + 0.5, 0, Math.PI, 'white', { width: 0.06 });
        p.line([[c[0] - Math.cos(e) * 0.6, c[1] + Math.sin(e) * 0.6], [c[0] - Math.cos(e) * (r + 0.2), c[1] + Math.sin(e) * (r + 0.2)]], 'energy', { width: 0.14 });
        p.at(...c, { turn: -e, scale: 0.75 }, () => { p.box(-0.62, 0, 0.36, 0.42, { fill: 'graphite', round: 0.06 }); p.disc(0, 0, 0.6, { fill: 'sky' }); p.disc(0, 0.62, 0.12, { fill: 'rose', thick: 0.03 }); });
        p.at(c[0] - Math.cos(e) * (r + 0.5), c[1] + Math.sin(e) * (r + 0.5), { scale: 0.8 }, () => { p.bar([-0.42, 0.1], [0.42, 0.1], 0.1, { fill: 'graphite' }); p.box(0, 0, 0.5, 0.28, { fill: 'shell', round: 0.08 }); });
        const angles = axes(p, { x: 2, y: 2.35, w: 7.3, h: 4.2, from: [0, -10], to: [180, 200], names: ['', '3 angles, °'], marksY: [0, 90, 180] });
        const four = axes(p, { x: 2, y: -2.35, w: 7.3, h: 4.2, from: [0, -1.1], to: [180, 1.1], names: ['way over the top', '4 numbers'], marksY: [-1, 0, 1] });
        const until = Math.max(0.01, now);
        angles.curve((k) => 90 - Math.abs(90 - k), 'velocity', { until });
        angles.line(over ? [[0, 0], [90, 0], [90, 180], [until, 180]] : [[0, 0], [until, 0]], 'danger', { width: 0.12 });
        four.curve((k) => Math.cos((k / 2) * DEG), 'signal', { until });
        four.curve((k) => -Math.sin((k / 2) * DEG), 'goal', { until });
        p.label('up', ...angles.at(until, up), 'velocity', up > 45 ? 'down' : 'up');
        if (over) p.label('left-right, roll', ...angles.at(92, 135), 'danger', 'right');
        p.label('w', ...four.at(until, Math.cos(e / 2)), 'signal', 'right');
        p.label('x', ...four.at(until, -Math.sin(e / 2)), 'goal', 'right');
      },
    },
  ],
  live: { formula: 'w = cos(a / 2)', say: ({ asks, w1, x1, y1, z1 }) => (asks ? `Next: w ${short(w1)}, x ${short(x1)}, y ${short(y1)}, z ${short(z1)}. Which lamp?` : 'One axle, one turn, no stop on the way.') },
  won: ({ a1, axis }) => `The last turn was {a:${num(a1)}°} about ${['x', 'y', 'z'][axis]}. Half of it is ${num(Math.abs(a1) / 2)}°, and its cosine is {w:${num(Math.cos((a1 * DEG) / 2), 2)}}: that was your w. The other number named the rod.`,
});

/** A number of the board, without the zeros that say nothing. */
function short(value: number): string {
  return Math.abs(value) < 0.005 ? '0' : num(value, 2);
}
