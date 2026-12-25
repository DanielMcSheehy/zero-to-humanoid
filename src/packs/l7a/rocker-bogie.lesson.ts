import { Quaternion, Vector3 } from 'three';
import { bench, clamp, defineLesson, during, ease, face, num, track, wheel } from '@lesson';
import type { P, Pen } from '@lesson';

const R = 0.055, LONG = 0.15, SIDE = 0.13, HIGH = 0.09; // metres, as in the game: wheel radius, pin to wheel forward and sideways, pin above the axles
const show = 'contype="0" conaffinity="0"';

// 3D: furniture and a rover with four wheels, each with a stone under one foot.
const FOOT = 0.13, LEGS = 0.2, SLAB = 0.045, STOOL = [90, 210, 330].map((a) => (a * Math.PI) / 180).map((a): P => [0.15 * Math.sin(a), 0.15 * Math.cos(a)]);
const TABLE: P[] = [[FOOT, FOOT], [FOOT, -FOOT], [-FOOT, -FOOT], [-FOOT, FOOT]];
const furniture = (name: string, feet: readonly P[], top: string) => `<body name="${name}" pos="0 0 1"><freejoint/>
  <geom ${show} ${top} pos="0 0 ${LEGS}" material="wood"/>
  ${feet.map(([x, y], i) => `<geom name="${name}${i}" ${show} type="capsule" size=".013" fromto="${x} ${y} .013 ${0.75 * x} ${0.75 * y} ${LEGS}" material="steel"/>`).join('')}</body>`;
const arm3d = (s: number) => `<body name="arm${s}" pos="0 ${s * SIDE} 0"><joint name="pin${s}" axis="0 1 0"/>
  <geom ${show} type="capsule" size=".009" fromto="-.108 0 0 .108 0 0" material="brass"/><geom name="bolt${s}" ${show} type="cylinder" size=".02 .014" euler="90 0 0" material="graphite"/>
  ${[1, -1].map((f) => `<geom ${show} type="capsule" size=".009" fromto="${f * 0.108} 0 0 ${f * LONG} 0 ${-HIGH}" material="brass"/>
    <geom ${show} type="cylinder" size="${R} .02" pos="${f * LONG} 0 ${-HIGH}" euler="90 0 0" material="rubber"/>
    <geom name="hub${f}${s}" ${show} type="cylinder" size="${R * 0.62} .024" pos="${f * LONG} 0 ${-HIGH}" euler="90 0 0" material="goal"/>`).join('')}</body>`;
const UP = new Vector3(0, 0, 1);
/** Turns a body so that its floor plane rises by gx along x and by gy along y. */
const leaning = (q: Quaternion, n: Vector3, gx: number, gy: number) => q.setFromUnitVectors(UP, n.set(-gx, -gy, 1).normalize());

// 2D: the six wheels of one side, seen from the side. The arm carries the front wheel and, twice as near to its pin, the beam with the other two.
const WHEELS = [-0.2, 0, 0.2] as const;
type Three = readonly [rear: number, middle: number, front: number];
interface Pose { beam: number; pin: number; at: Three }
/** Every wheel follows its own ground. The beam sits halfway between its wheels, the hull a third of the way from the beam to the front. */
function bends(ground: Three): Pose {
  const beam = (ground[0] + ground[1]) / 2;
  return { beam, pin: beam + (ground[2] - beam) / 3, at: ground };
}
/** A stiff frame lies on the two wheels that hold the hull between them. The third one hangs. */
function stiff(ground: Three): Pose {
  let best: Pose | undefined;
  for (const [i, k] of [[0, 1], [0, 2], [1, 2]] as const) {
    const slope = (ground[k] - ground[i]) / (WHEELS[k] - WHEELS[i]), on = (x: number) => ground[i] + slope * (x - WHEELS[i]);
    if (WHEELS.some((x, j) => on(x) < ground[j] - 1e-6)) continue;
    const pose: Pose = { beam: on(-0.1), pin: on(0), at: [on(-0.2), on(0), on(0.2)] };
    if (!best || pose.pin < best.pin) best = pose;
  }
  return best!;
}
interface Side { x: number; y: number; size: number; loose: boolean; mood?: 'happy' | 'calm' | 'worried'; ground: Three; roll?: number }
/** One side of the rover. x, y is the ground below the pin at the hull, one metre is `size` units. */
function sixWheels(p: Pen, pose: Pose, { x, y, size, loose, mood = 'calm', ground, roll = 0 }: Side): void {
  const at = (mx: number, mz: number): P => [x + mx * size, y + mz * size], top = R + HIGH;
  const pin = at(0, pose.pin + top), beam = at(-0.1, pose.beam + 0.04 + R), hubs = WHEELS.map((w, i) => at(w, pose.at[i] + R));
  const tilt = Math.atan2(pose.at[2] - pose.beam, 0.3), knee: P = [pin[0] + 0.13 * size * Math.cos(tilt), pin[1] + 0.13 * size * Math.sin(tilt)];
  p.at(...pin, { scale: size }, () => {
    p.box(-0.01, 0.055, 0.27, 0.075, { fill: 'shell', round: 0.02, thick: 0.004 });
    p.bar([0.09, 0.08], [0.09, 0.15], 0.016, { fill: 'steel', thick: 0.003 });
    p.box(-0.03, 0.1, 0.32, 0.014, { fill: 'sky', round: 0.005, thick: 0.004 });
  });
  p.box(pin[0] + 0.09 * size, pin[1] + 0.175 * size, 0.1 * size, 0.07 * size, { fill: 'shell', round: 0.016 * size, thick: 0.004 * size });
  face(p, pin[0] + 0.09 * size, pin[1] + 0.175 * size, 0.085 * size, mood, 0.4);
  hubs.forEach((hub, i) => {
    wheel(p, ...hub, R * size, -roll / R);
    const air = pose.at[i] > ground[i] + 0.004;
    p.disc(...hub, R * 0.42 * size, { fill: air ? 'danger' : 'goal', thick: 0.02 });
  });
  const width = 0.022 * size;
  p.bar(beam, hubs[0], width, { fill: 'brass' });
  p.bar(beam, hubs[1], width, { fill: 'brass' });
  p.bar(beam, pin, width, { fill: 'brass' });
  p.bar(pin, knee, width, { fill: 'brass' });
  p.bar(knee, hubs[2], width, { fill: 'brass' });
  for (const spot of [pin, beam]) p.disc(...spot, 0.019 * size, { fill: loose ? 'player' : 'graphite', thick: 0.03 });
}

/** Half-buried stones: where, and how high. The axle of a wheel that rolls over them. */
const STONES: readonly P[] = [[0, 0.05], [0.42, 0.055], [0.9, 0.045]];
function axleAt(x: number): number {
  let high = 0;
  for (const [at, h] of STONES) for (let i = -8; i <= 8; i++) {
    const sx = at + (0.075 * i) / 8, away = x - sx;
    if (Math.abs(away) < R) high = Math.max(high, h * Math.sqrt(1 - (i / 8) ** 2) + Math.sqrt(R * R - away * away) - R);
  }
  return high;
}
const START = -0.45, SPEED = 0.17; // metres and m/s of the drive in the last picture
const groundAt = (x: number): Three => [axleAt(x - 0.2), axleAt(x), axleAt(x + 0.2)];
/** For places along that drive: which wheels of the stiff rover hang. */
const HANGS = Array.from({ length: 180 }, (_, i): readonly [number, readonly boolean[]] => {
  const x = START + 0.01 * i, ground = groundAt(x);
  return [x, stiff(ground).at.map((h, k) => h > ground[k] + 0.004)];
});

export default defineLesson({
  symbols: {
    w: { name: 'wheels' },
    s: { name: 'seesaws', color: 'signal' },
  },

  steps: [
    {
      say: 'A Mars rover needs all its wheels on the rocks. A stool with three legs never wobbles, but with four legs, {danger:one always hangs} on a stone.',
      alt: 'A stool with three legs and a table with four legs, each with one foot on a flat stone. The stool stands still. The table tips to and fro, and a red leg hangs in the air.',
      seconds: 5,
      still: 1.2,
      scene: {
        camera: { from: [0.05, -1.05, 0.5], look: [0, 0, 0.1] },
        mat: { size: [0.92, 0.56] },
        mjcf: bench(`<worldbody>
          ${furniture('stool', STOOL, 'type="cylinder" size=".125 .012"')}${furniture('table', TABLE, 'type="box" size=".14 .14 .012"')}
          <geom ${show} type="box" size=".04 .04 ${SLAB / 2}" pos="${-0.24 + STOOL[0][0]} ${STOOL[0][1]} ${SLAB / 2}" material="stone"/>
          <geom ${show} type="box" size=".04 .04 ${SLAB / 2}" pos="${0.24 + FOOT} ${-FOOT} ${SLAB / 2}" material="stone"/>
        </worldbody>`),
        start({ sim, viz }) {
          const stool = sim.body('stool'), table = sim.body('table'), at = new Vector3(), q = new Quaternion(), n = new Vector3();
          const calm = viz.label('stands', 'goal'), air = viz.label('hangs', 'danger'), tip = new Vector3();
          let shown = -1;
          return (t) => {
            // The stone lifts one foot of the stool. Its other two stay down.
            stool.place(at.set(-0.24, 0, SLAB / 3), leaning(q, n, SLAB / 0.225, 0));
            // Foot 1 stands on the stone and foot 3 on the floor. The other two share the height of the stone: one down, one up.
            const k = 0.5 + 0.5 * clamp(1.5 * Math.cos((t / 5) * 4 * Math.PI), -1, 1), a = SLAB * k, c = SLAB - a;
            table.place(at.set(0.24, 0, SLAB / 2), leaning(q, n, (SLAB + a - c) / (4 * FOOT), (a - SLAB - c) / (4 * FOOT)));
            const high = k > 0.5 ? 0 : 2;
            if (high !== shown) {
              for (const i of [0, 2]) viz.tint(`table${i}`, i === high ? 0xe5484d : 0xb9c1cf, 0.1);
              shown = high;
            }
            calm.at(tip.set(-0.24, 0, 0.25), 0.02);
            const [x, y] = TABLE[high];
            air.at(tip.set(0.24 + x, y, 0.02), 0.05);
          };
        },
      },
    },
    {
      say: 'So cut the frame into two arms on a {player:loose pin}. When one tips up, the other stays down, and now all four wheels stand.',
      alt: 'A rover with four wheels has a stone under one front wheel. Stiff, it rocks and a red wheel hangs. Then two pins get loose, the near arm tips up alone, and every wheel is green. The stone moves up and down, and the wheels follow.',
      seconds: 9,
      still: 7.2,
      scene: {
        camera: { from: [-0.25, -0.92, 0.4], look: [0, 0, 0.13] },
        mat: { size: [0.74, 0.6] },
        mjcf: bench(`<worldbody>
          <body name="stone" mocap="true"><geom ${show} type="ellipsoid" size=".075 .07 .06" material="stone"/></body>
          <body name="hull" pos="0 0 1"><freejoint/>
            <geom ${show} type="box" size=".13 .085 .03" pos="0 0 .035" material="shell"/><geom ${show} type="box" size=".17 .1 .004" pos="-.02 0 .069" material="sky"/>
            <geom ${show} type="cylinder" size=".008 .04" pos=".1 0 .11" material="steel"/><geom ${show} type="box" size=".035 .03 .025" pos=".1 0 .17" material="shell"/>
            ${arm3d(-1)}${arm3d(1)}</body>
        </worldbody>`),
        start({ sim, viz }) {
          const hull = sim.body('hull'), stone = sim.body('stone'), near = sim.joint('pin-1'), far = sim.joint('pin1'), at = new Vector3(), q = new Quaternion(), n = new Vector3();
          const look = viz.face(hull, new Vector3(0.1, -0.031, 0.17), 0.04), note = viz.label('hangs', 'danger'), pin = viz.label('loose', 'player');
          const wheels = [['hub-1-1', -LONG, -SIDE], ['hub11', LONG, SIDE], ['hub1-1', LONG, -SIDE], ['hub-11', -LONG, SIDE]] as const;
          const shown = ['', '', '', ''];
          let painted = '';
          return (t) => {
            const loose = ease(t, 3.8, 4.4), h = track(t, [[0, 0.05], [5, 0.05], [6, 0.02], [7.2, 0.06], [8.6, 0.05], [9, 0.05]]);
            // Stiff: the near front wheel is on the stone, the far rear one on the ground. The other two share the height of the stone.
            const k = 0.5 + 0.5 * clamp(1.5 * Math.cos((t / 3.2) * 4 * Math.PI), -1, 1), a = h * (t < 3.2 ? k : 1), c = h - a;
            const gx = (h + a - c) / (4 * LONG), gy = (a - h - c) / (4 * SIDE);
            // Loose: each arm lies on its own two wheels, and the hull is halfway between both.
            const half = h / (4 * LONG), mix = (from: number, to: number) => from + (to - from) * loose;
            hull.place(at.set(0, 0, R + HIGH + mix(h / 2, h / 4)), leaning(q, n, mix(gx, half), mix(gy, -h / (4 * SIDE))));
            near.pos = -loose * half;
            far.pos = loose * half;
            stone.place(at.set(LONG, -SIDE, h - 0.06), q.identity());
            const hangs = loose > 0.9 ? -1 : k > 0.5 || t > 3.2 ? 1 : 0;
            wheels.forEach(([name, x, y], i) => {
              const state = i === hangs ? 'danger' : 'goal';
              if (shown[i] !== state) viz.tint(name, i === hangs ? 0xe5484d : 0x3fb573, 0.2);
              shown[i] = state;
              if (i === hangs) note.at(at.set(x, y, 0.2 - 0.1 * i), 0.02);
            });
            note.visible = hangs >= 0;
            pin.visible = t > 3.6;
            pin.at(at.set(0, -SIDE - 0.02, R + HIGH + h / 4), 0.05);
            const bolt = t > 3.6 ? 'player' : 'graphite';
            if (bolt !== painted) for (const s of [-1, 1]) viz.tint(`bolt${s}`, t > 3.6 ? 0xffc53d : 0x343b52, 0.1);
            painted = bolt;
            look.mood = hangs >= 0 ? 'worried' : 'happy';
          };
        },
      },
    },
    {
      say: 'With six wheels, a short beam with two of them rocks at the end of the arm. Raise the stone: the {signal:hull} climbs only a third of it.',
      alt: 'A rover with three wheels on this side. The front wheel is on a stone that the player raises. The arm and the short beam tip, all wheels touch the ground, and the hull rises a third as much as the wheel.',
      seconds: 4,
      drag: { h: { label: 'Height of the stone', min: 0, max: 0.09, value: 0.01, step: 0.005, unit: 'cm', digits: 1, times: 100, at: ({ h }) => [0.3 + 0.2 * 19 + 1.1, -3.4 + 19 * h] } },
      draw(p, t, { h }) {
        const x = 0.3, y = -3.4, size = 19, ground: Three = [0, 0, h], pose = bends(ground), top = y + (R + HIGH) * size;
        p.floor(y);
        const sx = x + 0.2 * size;
        if (h > 0) p.shape(Array.from({ length: 21 }, (_, i): P => [sx - 1.35 * Math.cos((i * Math.PI) / 20), y + h * size * Math.sin((i * Math.PI) / 20) ** 0.8]), { fill: 'stone' });
        p.line([[sx, y + h * size], [sx + 1.1, y + h * size]], 'player', { width: 0.08 });
        sixWheels(p, pose, { x, y, size, loose: true, mood: 'happy', ground });
        p.line([[-4.9, top], [x - 0.3, top]], 'signal', { width: 0.07, dash: true });
        if (pose.pin > 0.002) {
          p.arrow(-4.6, top, 0, pose.pin * size, 'signal', { width: 0.24 });
          p.line([[-4.9, top + pose.pin * size], [x - 0.3, top + pose.pin * size]], 'signal', { width: 0.07 });
        }
        p.label(`hull +${num(pose.pin * 100, 1)} cm`, -4.1, top + pose.pin * size + 0.1, 'signal', 'up');
        p.label(`wheel +${num(h * 100, 1)} cm`, sx + 0.2, y - 0.3, 'player', 'down');
        p.spot(...([x - 0.1 * size, y + (pose.beam + 0.04 + R) * size] as const), 0.7, (t * 0.75) % 1);
      },
    },
    {
      say: 'Three wheels always find the ground, like the stool. Each further wheel needs one more {s:seesaw} in the frame.',
      alt: 'Rovers from above. Three wheels form a green triangle. With four wheels, one numbered seesaw connects the two arms. With six wheels there are three: the two arms, and a beam with two wheels on each side.',
      seconds: 11,
      still: 9.5,
      formula: 'w - 3 = s',
      twice: 'Two more {w:wheels}: two more {s:seesaws}, or two wheels may hang.',
      numbers: (_, t) => ({ w: t < 4.5 ? 4 : 6, s: t < 4.5 ? 1 : 3 }),
      draw(p, t, { w }) {
        const six = w === 6, s = six ? t - 4.5 : t, xs = six ? [3.4, 0, -3.4] : [2.6, -2.6], y = 2.7, pinX = six ? 0 : 0, beamX = -1.7;
        p.mat();
        // The hull, and one arm on each side.
        p.box(pinX, 0, six ? 5 : 4.2, 2.6, { fill: 'shell', round: 0.4 });
        p.box(pinX - 0.3, 0, six ? 4.2 : 3.4, 2, { fill: 'sky', round: 0.3, thick: 0.04 });
        const count = [ease(s, 1.6, 1.9), ease(s, 3, 3.3), ease(s, 4.2, 4.5)];
        p.bar([pinX, -y], [pinX, y], 0.3, { fill: 'steel' });
        for (const side of [-1, 1]) {
          p.bar([six ? beamX : -2.6, side * y * 0.86], [xs[0], side * y * 0.86], 0.34, { fill: 'brass' });
          if (six) p.bar([-3.4, side * y * 0.99], [0, side * y * 0.99], 0.34, { fill: 'brass' });
          for (const x of xs) p.box(x, side * (y + 0.75), 1.7, 0.72, { fill: 'rubber', round: 0.2 });
        }
        // The first three find the ground alone.
        const stool: P[] = [[xs[0], y + 0.75], [xs[0], -y - 0.75], [xs[xs.length - 1], -y - 0.75]], k = during(s, 0.2, 1.7, 0.25);
        p.area(stool, 'goal', 0.4 * k);
        stool.forEach(([x, wy], i) => p.disc(x, wy, 0.3 * ease(s, 0.2 + 0.25 * i, 0.4 + 0.25 * i) + 0.001, { fill: 'goal', thick: 0.04 }));
        if (k > 0.5) p.label('3 stand like a stool', 0, 0.2, 'goal', 'up');
        const seesaw = (i: number, x: number, sy: number, wheelAt: P) => {
          if (count[i] <= 0) return;
          p.disc(...wheelAt, 0.3 * count[i] + 0.001, { fill: 'goal', thick: 0.04 });
          p.disc(x, sy, 0.62 * count[i], { fill: 'signal', thick: 0.06 });
          p.text(String(i + 1), x, sy, { size: 0.7, color: 'white' });
        };
        seesaw(0, pinX, 0, [xs[xs.length - 1], y + 0.75]);
        if (six) {
          seesaw(1, beamX, -y * 0.95, [0, -y - 0.75]);
          seesaw(2, beamX, y * 0.95, [0, y + 0.75]);
        }
        const now = count.filter((c, i) => c > 0.5 && (six || i === 0)).length;
        if (now > 0) p.label(now === 1 ? 'arm against arm' : now === 2 ? 'this pair' : 'and this pair', now === 1 ? 0 : beamX, now === 1 ? -0.7 : now === 2 ? -y + 0.4 : y - 0.4, 'signal', now === 3 ? 'down' : now === 2 ? 'up' : 'down');
      },
    },
    {
      say: 'A wheel in the air cannot {danger:push}. In the game, follow the tracks: a gap shows which wheel hung, and where the frame is still stiff.',
      alt: 'Two rovers drive over the same stones. The stiff one lifts wheels, and its tracks have gaps. The one that bends keeps all wheels on the ground, and its three tracks have no gap.',
      seconds: 10,
      still: 7.8,
      draw(p, t) {
        const x = START + SPEED * t, size = 10.2;
        for (const [y, loose] of [[0.8, false], [-3.78, true]] as const) {
          const ground = groundAt(x), pose = loose ? bends(ground) : stiff(ground), sx = (m: number) => (m - x) * size + 0.7;
          p.bleed(() => {
            p.box(0, y - 0.6, 13, 1.2, { fill: '#8ea59a', round: 0, thick: 0 });
            for (const [m, h] of STONES) p.shape(Array.from({ length: 25 }, (_, i): P => {
              const a = (i * Math.PI) / 24;
              return [sx(m) - 0.075 * size * Math.cos(a), y + h * size * Math.sin(a)];
            }), { fill: 'stone', thick: 0.04 });
            for (let i = 0; i < 3; i++) {
              const lane = y - 0.28 - 0.34 * i, from = START;
              let start = from, was = false;
              for (const [m, air] of [...HANGS, [Infinity, [false, false, false]]] as const) {
                const now = !loose && air[2 - i], end = m > x;
                if (now !== was || end) {
                  const a = sx(start + WHEELS[2 - i]), b = sx(Math.min(m, x) + WHEELS[2 - i]);
                  if (!was && b > a) p.line([[a, lane], [b, lane]], 'goal', { width: 0.17 });
                  if (was && b > a) p.line([[a + 0.12, lane], [b - 0.12, lane]], 'danger', { width: 0.07, dash: true });
                  start = m;
                  was = now;
                }
                if (end) break;
              }
            }
          });
          const hung = pose.at.some((h, i) => h > ground[i] + 0.004);
          sixWheels(p, pose, { x: 0.7, y, size, loose, mood: hung ? 'worried' : loose ? 'happy' : 'calm', ground, roll: x });
          p.label(loose ? 'bends' : 'stiff', -4.6, y + 2.6, loose ? 'goal' : 'danger', 'up');
        }
      },
    },
  ],

  live: {
    formula: 'w - 3 = s',
    say: ({ down, wheels }) => (down < wheels ? `${num(down)} of ${num(wheels)} wheels touch: {danger:one hangs}.` : `All ${num(wheels)} wheels touch the ground.`),
  },
  won: ({ rough, bent }) => `Three seesaws: arm against arm, and a rocking pair of wheels on each side. They tipped up to {s:${num(bent)}°}, and ${rough < 1 ? 'no wheel lost the ground' : `no wheel hung for more than ${num(rough)} cm`}.`,
});
