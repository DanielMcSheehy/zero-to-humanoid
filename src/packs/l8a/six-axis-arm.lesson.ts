import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial, Quaternion, Vector3 } from 'three';
import { DEG, bench, cross, defineLesson, during, ease, mix, num, tick, track } from '@lesson';
import type { P, Pen, Scene } from '@lesson';
import { sixAxisArm } from '../../kits/arm/index.ts';
import { QUANTITY } from '../../viz/palette.ts';
import { sixArm, sixPose } from './l8a-serial-lesson.ts';

/** A socket cut open, with its mouth at x, y. A tool with this lean fits. */
function socket(p: Pen, x: number, y: number, lean: number, fits: boolean): void {
  p.at(x, y, { turn: Math.PI - lean }, () => {
    p.box(0, -0.65, 0.8, 1.3, { fill: '#1b2036', thick: 0, round: 0 });
    for (const side of [-1, 1]) p.box(side * 0.5, -0.7, 0.28, 1.4, { fill: fits ? 'goal' : 'mint', round: 0.08 });
    p.box(0, -1.35, 1.28, 0.26, { fill: fits ? 'goal' : 'mint', round: 0.08 });
  });
}

// The arm of the game in 3D. Its tool has a fin, so that a spin shows.
const FOOT = -0.25, SHOULDER = 0.24, UPPER = 0.3, FORE = 0.26, TOOL = 0.2; // metres
const model = sixAxisArm({
  pos: [FOOT, 0, 0],
  tool: {
    body: `<geom type="capsule" fromto="0 0 0 0 0 .1" size=".008" mass=".02" material="steel"/>
      <geom type="box" size=".026 .004 .022" pos=".026 0 .045" mass=".01" material="rose"/><geom type="sphere" pos="0 0 .11" size=".012" mass=".01" material="brass"/>`,
    tip: [0, 0, 0.11],
  },
});
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const camera: Scene['camera'] = { from: [0.2, -1.1, 0.58], look: [-0.02, 0, 0.33] };

/** Joint angles for a tip and a tool direction in space, elbow up. All vectors are kept by the caller's scene. */
function solver() {
  const wrist = new Vector3(), aim = new Vector3(), fin = new Vector3(), turn = new Quaternion(), one = new Quaternion(), q = [0, 0, 0, 0, 0, 0];
  return (tip: Vector3, way: Vector3, spin: number): number[] => {
    wrist.copy(tip).addScaledVector(way, -TOOL);
    const out = Math.hypot(wrist.x - FOOT, wrist.y), up = wrist.z - SHOULDER, far = Math.hypot(out, up);
    q[0] = Math.atan2(wrist.y, wrist.x - FOOT);
    q[1] = Math.atan2(out, up) - Math.acos((UPPER ** 2 + far ** 2 - FORE ** 2) / (2 * UPPER * far));
    q[2] = Math.PI - Math.acos((UPPER ** 2 + FORE ** 2 - far ** 2) / (2 * UPPER * FORE));
    turn.setFromAxisAngle(Z, q[0]).multiply(one.setFromAxisAngle(Y, q[1] + q[2]));
    aim.copy(way).applyQuaternion(one.copy(turn).invert());
    const side = aim.x < 0 ? -1 : 1;
    q[4] = side * Math.atan2(Math.hypot(aim.x, aim.y), aim.z);
    q[3] = Math.hypot(aim.x, aim.y) < 1e-6 ? 0 : Math.atan2(side * aim.y, side * aim.x);
    turn.multiply(one.setFromAxisAngle(Z, q[3])).multiply(one.setFromAxisAngle(Y, q[4]));
    fin.copy(Y).addScaledVector(way, -way.y).applyQuaternion(turn.invert());
    q[5] = Math.atan2(fin.y, fin.x) - Math.PI / 2 + spin;
    return q;
  };
}

const NAMES = ['1 turns the base', '2 is the shoulder', '3 is the elbow', '4 rolls the forearm', '5 bends the wrist', '6 spins the tool'];
const TURN = 1.7; // seconds for one joint
const count: Scene = {
  camera, mat: { size: [0.86, 0.5] }, mjcf: bench(model.xml),
  start({ sim, viz }) {
    const joints = model.joints.map((name) => sim.joint(name)), home = [0, 5, 85, 0, 45, 0].map((a) => a * DEG);
    const names = NAMES.map((name, i) => viz.label(name, i < 3 ? 'goal' : 'signal'));
    const round = viz.twist('player', { full: 1, radius: 0.085 }), hub = new Vector3(), axle = new Vector3();
    return (t) => {
      const now = Math.min(5, Math.floor(t / TURN)), s = t - now * TURN;
      const swing = Math.sin(ease(s, 0.15, 1.55) * 2 * Math.PI), wide = now < 3 ? 26 : 55;
      joints.forEach((joint, i) => { joint.pos = home[i] + (i === now ? swing * wide * DEG : 0); });
      const at = 3 * joints[now].id;
      hub.fromArray(sim.data.xanchor, at);
      round.set(hub, axle.fromArray(sim.data.xaxis, at).multiplyScalar(0.8));
      names.forEach((name, i) => { name.visible = i === now; });
      names[now].at(hub, 0.13);
    };
  },
};

const SPOT = new Vector3(0.19, 0, 0.2);
/** Lean of the tool when the wrist is locked straight: the forearm and the tool are then one stiff link. */
const STUCK = (() => {
  const far = Math.hypot(SPOT.x - FOOT, SPOT.z - SHOULDER), link = FORE + TOOL;
  const a = Math.atan2(SPOT.x - FOOT, SPOT.z - SHOULDER) - Math.acos((UPPER ** 2 + far ** 2 - link ** 2) / (2 * UPPER * far));
  return Math.atan2(SPOT.x - FOOT - UPPER * Math.sin(a), SPOT.z - SHOULDER - UPPER * Math.cos(a));
})();
const TILT = 42 * DEG, SWING = 40 * DEG;
/** The tool direction: `tilt` more than the stuck one, then swung sideways. */
function aimed(tilt: number, swing: number, out: Vector3): Vector3 {
  const lean = STUCK + tilt;
  return out.set(Math.sin(lean), 0, Math.cos(lean)).multiplyScalar(Math.cos(swing)).addScaledVector(Y, Math.sin(swing));
}
const free: Scene = {
  camera, mat: { size: [0.86, 0.5] },
  mjcf: bench(`${model.xml}<worldbody><geom type="cylinder" size=".012 ${(SPOT.z - 0.02) / 2}" pos="${SPOT.x} 0 ${(SPOT.z - 0.02) / 2}" material="graphite"/>
    <geom type="cylinder" size=".04 .006" pos="${SPOT.x} 0 .006" material="graphite"/></worldbody>`),
  start({ sim, viz }) {
    const joints = model.joints.map((name) => sim.joint(name)), solve = solver(), way = new Vector3(), tip = new Vector3(), above = new Vector3();
    /** Everywhere the tool has been, as a flat fan around the spot. */
    const fan = (color: number, at: (k: number) => Vector3) => {
      const points: number[] = [], index: number[] = [];
      for (let i = 0; i <= 24; i++) {
        points.push(...tip.copy(SPOT).addScaledVector(at(i / 24), -0.19).toArray());
        if (i > 0) index.push(0, i, i + 1);
      }
      const shape = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array([...SPOT.toArray(), ...points]), 3)).setIndex(index);
      return viz.add(new Mesh(shape, new MeshBasicMaterial({ color, transparent: true, opacity: 0.38, side: DoubleSide, depthWrite: false })));
    };
    const tilts = fan(QUANTITY.goal, (k) => aimed(k * TILT, 0, way)), swings = fan(QUANTITY.velocity, (k) => aimed(TILT, (2 * k - 1) * SWING, way));
    const spot = viz.label('the spot', 'goal');
    const notes = [viz.label('3 joints: one angle', 'danger'), viz.label('joint 5: it tilts', 'signal'), viz.label('joint 4: it swings', 'signal'), viz.label('joint 6: it spins', 'signal')];
    return (t) => {
      const come = ease(t, 0.3, 1.8);
      const tilt = TILT * track(t, [[3.2, 0], [4.4, 1], [5, 0.3], [5.6, 1]]);
      const swing = SWING * track(t, [[5.9, 0], [6.6, 1], [7.8, -1], [8.4, 0]]);
      const spin = 150 * DEG * track(t, [[8.8, 0], [9.7, 1], [10.8, 0]]);
      // With a locked wrist it can only come in along other angles of its own, never aim.
      tip.copy(SPOT).addScaledVector(X, -0.1 * (1 - come)).addScaledVector(Z, 0.16 * (1 - come));
      solve(tip, aimed(tilt, swing, way), spin).forEach((q, i) => { joints[i].pos = q; });
      const stage = t < 3.2 ? 0 : t < 5.8 ? 1 : t < 8.6 ? 2 : 3;
      tilts.visible = stage === 1; swings.visible = stage === 2;
      notes.forEach((note, i) => { note.visible = i === stage; });
      notes[stage].at(above.set(0.1, 0, 0.62), 0);
      spot.at(above.set(SPOT.x + 0.1, 0, SPOT.z - 0.07), 0);
    };
  },
};

const U = 13, BASE: P = [-4.3, -1.15], FLOOR = -4.2;
const HOLD: P = [1.3, -1.1], FIT = 135 * DEG; // the spot of the drag, and the lean of its socket
const held = (t: number) => sixPose(BASE, U, HOLD, t);
const deg = (a: number) => `${num(a / DEG)}°`;

// Welds on the back of a car: spot, and the lean that stands square on the metal.
const WELDS: { at: P; lean: number }[] = [{ at: [1.75, 1.05], lean: 150 }, { at: [0.75, -0.35], lean: 115 }, { at: [0.55, -1.9], lean: 90 }, { at: [0.95, -2.85], lean: 62 }];

export default defineLesson({
  symbols: {
    t: { name: 'tool angle', color: 'player', unit: '°', times: 1 / DEG },
    a: { name: 'shoulder', unit: '°', times: 1 / DEG }, b: { name: 'elbow', unit: '°', times: 1 / DEG },
    c: { name: 'wrist', color: 'signal', unit: '°', times: 1 / DEG },
  },
  steps: [
    {
      say: 'Most factory arms have six joints, and here is why. This probe is at the right {goal:spot}, but it only goes in at the right {danger:angle}.',
      alt: 'An arm pushes a slanted probe into a socket. It jams at the rim. Then the wrist turns the probe upright and it slides in to the bottom.',
      seconds: 10, still: 3.4,
      draw(p, t) {
        const mouth: P = [1.7, -1.5], off = 42 * DEG * (1 - ease(t, 4.9, 6.5)), shake = during(t, 2.1, 3.8) * 0.03 * Math.sin(t * 38);
        // Height of the ball over the mouth: 0.28 in is where the slanted rod meets the rim.
        const y = track(t, [[0.2, 2], [1.4, 0.5], [2, -0.28], [4, -0.28], [4.7, 0.45], [6.6, 0.45], [7.8, -1]]);
        p.floor(FLOOR);
        p.box(mouth[0], (mouth[1] - 1.4 + FLOOR) / 2, 1.9, mouth[1] - 1.4 - FLOOR, { fill: 'shell' });
        socket(p, ...mouth, Math.PI, t > 7.8);
        sixArm(p, sixPose(BASE, U, [mouth[0], mouth[1] + y + shake], Math.PI - off), FLOOR);
        if (t > 2.1 && t < 4.7) p.label('right spot, wrong angle', 2.7, 0.9, 'danger', 'up');
        else if (t > 4.9 && t < 7.8) p.label(t < 6.6 ? 'the wrist turns it' : 'now it slides in', 2.7, 2.4, t < 6.6 ? 'signal' : 'goal', 'up');
        if (t < 4.7) cross(p, 3.6, -0.6, t - 2.3, 0.6);
        tick(p, 3.6, -0.6, t - 7.8, 0.6);
      },
    },
    {
      say: 'Count its joints. {goal:1, 2 and 3} are big and carry the hand to a spot. {c:4, 5 and 6} sit in the wrist and aim the tool.',
      alt: 'The arm of the game turns its joints one after the other, from the base to the tool. A label names each one.',
      seconds: 6 * TURN, still: 7.3, scene: count,
    },
    {
      say: 'Three joints reach the {goal:spot}, but the tool arrives at one angle only. Each wrist joint frees one more turn, so six give any angle.',
      alt: 'With a locked wrist the tool arrives slanted. Then joint 5 lets it tilt, joint 4 lets it swing sideways and joint 6 lets it spin, always on the same spot.',
      seconds: 11, still: 7, scene: free,
    },
    {
      say: 'Turn the tool to fit the socket. The tip stays, so every joint has to move along. The {c:wrist} makes up what is missing.',
      alt: 'The tip of the arm stays at a slanted socket. A yellow knob turns the tool around the tip, and shoulder, elbow and wrist follow.',
      drag: { t: { label: 'Tool angle', min: 85 * DEG, max: 180 * DEG, value: 172 * DEG, step: DEG, at: ({ t }) => held(t).wrist } },
      numbers({ t }) {
        // Whole degrees, so that the sum on the page is right to the last digit.
        const { a, b } = held(t), whole = (x: number) => Math.round(x / DEG) * DEG;
        return { a: whole(a), b: whole(b), c: whole(t) - whole(a) - whole(b) };
      },
      formula: 'c = t - a - b', twice: 'Without a wrist joint, c is 0, and the tool angle is just shoulder plus elbow. No choice is left.',
      draw(p, _, { t, a, b, c }) {
        const pose = held(t), off = Math.abs(t - FIT) / DEG, fits = off < 5.5;
        p.floor(FLOOR);
        p.bar([HOLD[0] + 0.95, HOLD[1] - 0.95], [HOLD[0] + 0.95, FLOOR], 0.5, { fill: 'shell' });
        socket(p, HOLD[0] + 0.16, HOLD[1] - 0.16, FIT, fits);
        const [x, y] = HOLD, back: P = [x - 4.3 * Math.sin(FIT), y - 4.3 * Math.cos(FIT)];
        p.line([HOLD, back], 'goal', { width: 0.07, dash: true });
        sixArm(p, pose, FLOOR);
        p.label(`shoulder ${deg(a)}`, BASE[0], BASE[1] - 0.6, 'signal', 'down');
        p.label(`elbow ${deg(b)}`, pose.elbow[0], pose.elbow[1] + 0.35, 'signal', 'up');
        p.label(`wrist ${deg(c)}`, pose.wrist[0] + 0.45, pose.wrist[1] + 0.2, 'signal', 'right');
        p.label(`tool ${deg(t)}`, HOLD[0] - 0.9, HOLD[1] - 0.6, 'player', 'down');
        p.label(fits ? 'it fits' : `${num(off)}° off`, 3.1, -1.6, fits ? 'goal' : 'danger', 'right');
      },
    },
    {
      say: 'Each weld on a car has its own spot and angle, a job for six joints. In the game, turn them one by one, then just drag the hand.',
      alt: 'An arm welds four places on the back of a car, from above, from behind and from below. Its tool stands square on the metal each time.',
      seconds: 11, still: 1.4,
      draw(p, t) {
        const leg = 2.6, i = Math.min(3, Math.floor(t / leg)), s = t - i * leg, next = WELDS[Math.min(3, i + 1)], { at, lean } = WELDS[i];
        const go = i < 3 ? ease(s, 1.7, 2.6) : 0, a = mix(lean, next.lean, go) * DEG, away = 0.14 + 0.75 * Math.sin(Math.PI * go);
        const tip: P = [mix(at[0], next.at[0], go) - away * Math.sin(a), mix(at[1], next.at[1], go) - away * Math.cos(a)];
        p.floor(FLOOR);
        p.bleed(() => {
          p.shape([[1.25, -2.95], [0.55, -2.6], [0.55, -0.95], [1.05, 0.35], [2.4, 1.35], [7, 1.35], [7, -2.95]], { fill: 'sky', round: 0.3 });
          p.shape([[1.75, 0.2], [2.6, 0.85], [7, 0.85], [7, -0.3], [1.75, -0.3]], { fill: 'white', round: 0.2, thick: 0 });
        });
        p.box(0.75, -1.35, 0.25, 0.7, { fill: 'danger', round: 0.08, thick: 0 });
        p.disc(3.9, -3, 1.15, { fill: 'rubber' });
        p.disc(3.9, -3, 0.6, { fill: 'steel' });
        WELDS.forEach((w, k) => { if (k < i || (k === i && s > 1.1)) p.disc(...w.at, 0.15, { fill: 'goal', thick: 0 }); });
        sixArm(p, sixPose([-4.4, -1.15], U, tip, a, 0.14), FLOOR);
        if (s > 0.2 && s < 1.6) for (let k = 0; k < 5; k++) {
          const turn = a + Math.PI + (k - 2) * 0.55, r = 0.3 + 0.35 * ((s * 5 + k * 0.4) % 1);
          p.line([at, [at[0] + r * Math.sin(turn), at[1] + r * Math.cos(turn)]], 'brass', { width: 0.09 });
        }
        p.label(['from above', 'slanted', 'level', 'from below'][go > 0.5 ? i + 1 : i], -1.2, 4.1, 'signal', 'up');
      },
    },
  ],
  live: {
    say: ({ six, far, d, left }) => (left === 0 ? 'All three are in.' : six ? `Next socket ${num(far)} cm away. Angle {c:${num(d)}°} off, 25° fits.` : `Spot {goal:${num(far)} cm} off, angle {c:${num(d)}°} off.`),
  },
  won: ({ used, tilt, off }) => `You turned ${used} joints one by one to match a spot and an angle. Then one drag moved all six. The last socket asked for ${num(tilt)}° from straight down: you were ${num(off)}° off.`,
});
