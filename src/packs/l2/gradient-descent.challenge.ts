import { Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';

/**
 * Two landscapes. The height is the error: `a` is the curvature across the valley, `b` along it, `turn` where the valley points,
 * `at` the lowest point.
 */
const FIELDS = [
  { a: 0.9, b: 0.62, turn: 0.4, at: v(0.18, 0.02, 0), start: v(-0.42, -0.2, 0), hops: 3 },
  { a: 3, b: 0.6, turn: 0.5, at: v(-0.08, 0.03, 0), start: v(0.32, 0.02, 0), hops: 6 },
] as const;
type Field = (typeof FIELDS)[number];
/** The steep valley comes twice, the second time from the other side. */
const ROUNDS = [{ land: 0, start: FIELDS[0].start }, { land: 1, start: FIELDS[1].start }, { land: 1, start: v(-0.42, 0.05, 0) }] as const;
const HALF = { x: 0.52, y: 0.34 }, BASE = 0.03, DEEP = -0.8; // metres
const COLS = 73, ROWS = 49;
const GOAL = 0.042; // m, radius of the green disc
const AIR = 0.38; // s in the air for each hop
const FOOT = 0.022, G = 9.81;

/** Height of the landscape, and its slope in `out`. */
function land({ a, b, turn, at }: Field, x: number, y: number, out?: { x: number; y: number }): number {
  const c = Math.cos(turn), s = Math.sin(turn), dx = x - at.x, dy = y - at.y, u = c * dx + s * dy, w = -s * dx + c * dy;
  if (out) {
    out.x = a * u * c - b * w * s;
    out.y = a * u * s + b * w * c;
  }
  return (a * u * u + b * w * w) / 2;
}

/** Heights as MuJoCo wants them: rows of rising y, the last row first in the text. It scales them to 0..1. */
function hills(field: Field): string {
  const rows: string[] = [];
  let top = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    const row: string[] = [];
    for (let c = 0; c < COLS; c++) {
      const h = land(field, ((2 * c) / (COLS - 1) - 1) * HALF.x, ((2 * r) / (ROWS - 1) - 1) * HALF.y);
      top = Math.max(top, h);
      row.push(h.toFixed(5));
    }
    rows.push(row.join(' '));
  }
  return `nrow="${ROWS}" ncol="${COLS}" size="${HALF.x} ${HALF.y} ${top.toFixed(5)} ${BASE}" elevation="${rows.join(' ')}"`;
}

export default defineChallenge({
  hook: 'This robot is blind. It feels only the slope under its foot.',
  goal: 'Hop to the green lowest point in three runs, before the battery is empty.',
  why: 'Robots learn this way: measure the slope of the error, step downhill, repeat. The step size makes or breaks it.',
  hints: ['Each hop goes straight downhill. Its length is step size x slope.', 'Too small and the battery runs out. Too big and it lands higher on the other side.', 'About 1.3 works in the wide valley, about 0.5 in the steep one.'],
  simplified: 'The robot stays upright by itself, and each hop gets the take-off speed that a formula finds. Flight and landing are simulated.',
  camera: { from: [0, -1.4, 1.15], look: [0, 0, 0.17] },
  mat: { size: [1.25, 0.85] },
  controls: {
    rate: { type: 'slider', label: 'Step size', min: 0.05, max: 2, value: 0.2, step: 0.05, keys: ['ArrowLeft', 'ArrowRight'] },
    hop: { type: 'tap', label: 'Hop', key: 'Space' },
  },
  mjcf: bench(`<asset>${FIELDS.map((f, i) => `<hfield name="land${i}" ${hills(f)}/>`).join('')}</asset>
  <worldbody>
    ${FIELDS.map((_, i) => `<body name="land${i}" mocap="true" pos="0 0 ${i === 0 ? BASE : DEEP}"><geom name="land${i}" type="hfield" hfield="land${i}" material="${i === 0 ? 'mint' : 'sky'}" friction="2.5 .005 .0001" priority="1"/></body>`).join('')}
    <body name="robot">
      <joint name="x" type="slide" axis="1 0 0"/><joint name="y" type="slide" axis="0 1 0"/><joint name="z" type="slide" axis="0 0 1"/>
      <geom name="foot" type="sphere" size="${FOOT}" mass=".3" material="rubber"/>
      <geom type="capsule" size=".008" fromto="0 0 .01 0 0 .06" mass=".05" material="steel" contype="0" conaffinity="0"/>
      <geom type="box" size=".036 .03 .03" pos="0 0 .085" mass=".3" material="shell" contype="0" conaffinity="0"/>
    </body>
  </worldbody>`),
  start({ sim, viz, hud, controls, tell, sfx }) {
    const robot = sim.body('robot'), foot = sim.geom('foot'), axes = [sim.joint('x'), sim.joint('y'), sim.joint('z')] as const;
    const lands = [sim.body('land0'), sim.body('land1')], heights = [v(0, 0, BASE), v(0, 0, DEEP)].map((p) => new Vector3().copy(p as Vector3));
    const meshes = [0, 1].map((i) => viz.scene.meshes[sim.geom(`land${i}`).id]!);
    const face = viz.face(robot, v(0, -0.033, 0.088), 0.03);
    const goal = viz.zone('disc', v(GOAL, 0, 0.012), v(0, 0, 0));
    const slope = viz.arrow('signal', { scale: 0.2, width: 0.007 }), step = viz.line('player', { width: 0.005 }), ring = viz.zone('disc', v(0.022, 0, 0.004), v(0, 0, 0));
    ring.uniforms.color.value.setHex(0xffc21a);
    const path = Array.from({ length: 6 }, () => viz.line('velocity', { width: 0.004 }));
    const battery = hud.gauge({ label: 'Hops left', min: 0, max: 6, digits: 0, color: 'energy' });
    const plot = hud.plot({ label: 'Error = height', unit: 'cm', min: 0, max: 26, seconds: 12, lines: [{ label: 'Error', color: 'signal' }] });
    const used = [0, 0]; // step size that reached the bottom of each land, for the lesson
    const grad = { x: 0, y: 0 }, last = new Vector3(), here = new Vector3(), there = new Vector3(), down = new Vector3();
    let round = 0, hops = 0, state: 'ready' | 'air' | 'landing' | 'swap' | 'lost' = 'ready', clock = 0, before = 0;

    const run = () => ROUNDS[Math.min(round, 2)], field = () => FIELDS[run().land];
    const put = () => {
      const { start } = run();
      axes[0].pos = start.x;
      axes[1].pos = start.y;
      axes[2].pos = BASE + land(field(), start.x, start.y) + FOOT + 0.004;
      for (let i = 0; i < 3; i++) axes[i].vel = 0;
      hops = 0;
      state = 'ready';
      for (const line of path) line.hide();
      sim.forward();
    };
    /** Where the next hop would land. */
    const next = () => {
      const { pos } = robot;
      land(field(), pos.x, pos.y, grad);
      let dx = -controls.rate.value * grad.x, dy = -controls.rate.value * grad.y;
      // A hop that leaves the land by far still ends inside the picture.
      const cut = Math.min(1, 0.95 / Math.max(1e-9, Math.hypot(dx, dy)));
      dx *= cut;
      dy *= cut;
      there.set(pos.x + dx, pos.y + dy, 0);
      there.z = BASE + land(field(), there.x, there.y);
      return there;
    };
    const inside = (p: Vector3) => Math.abs(p.x) < HALF.x - 0.01 && Math.abs(p.y) < HALF.y - 0.01;
    const above = () => robot.pos.z - FOOT - BASE;
    /** Shows what went wrong for a moment, then starts this run again. */
    const lose = (reason: string) => {
      state = 'lost';
      clock = 0;
      sfx('fail', 0.4);
      tell(reason);
    };
    put();

    return {
      round: () => round,
      ready: () => state === 'ready' && round < 3,
      step(dt) {
        clock += dt;
        plot.push(land(field(), robot.pos.x, robot.pos.y) * 100);
        for (let i = 0; i < 2; i++) {
          const wish = i === run().land ? BASE : DEEP;
          heights[i].z += Math.max(-1.6 * dt, Math.min(1.6 * dt, wish - heights[i].z));
          lands[i].place(heights[i]);
        }
        if (round === 3) return;
        if (state === 'swap') {
          axes[2].pos = 0.75; // waits in the air while the land changes
          axes[2].vel = 0;
          if (clock > 0.7) put();
        } else if (state === 'ready' && controls.hop.value) {
          const to = next(), { pos } = robot;
          last.copy(pos);
          before = above();
          axes[0].vel = (to.x - pos.x) / AIR;
          axes[1].vel = (to.y - pos.y) / AIR;
          axes[2].vel = (to.z + FOOT - pos.z) / AIR + (G * AIR) / 2;
          hops++;
          clock = 0;
          state = 'air';
          sfx('tap');
        } else if (state === 'air' && clock > 0.6 * AIR && sim.touching(foot, lands[run().land])) {
          state = 'landing';
          clock = 0;
          sfx('thud', 0.5);
          here.copy(robot.pos);
          path[hops - 1].set(last, here);
        } else if (state === 'air' && clock > 2 * AIR) {
          lose('Right out of the valley! Choose a smaller step size.');
        } else if (state === 'lost') {
          if (clock > 1.2) put();
        } else if (state === 'landing' && clock > 0.25) {
          state = 'ready';
          const { pos } = robot, { at } = field(), now = above();
          if (Math.hypot(pos.x - at.x, pos.y - at.y) < GOAL) {
            used[run().land] = controls.rate.value;
            round++;
            sfx('ding');
            viz.pop('Lowest point!', pos, 'goal');
            clock = 0;
            if (round < 3) {
              state = 'swap';
              tell(round === 1 ? 'A new valley, with steep sides. Does the same step size still work?' : 'The same valley from the other side. What does the step size depend on?');
            }
          } else if (now > before + 0.004) {
            viz.pop('Higher!', pos, 'danger');
            lose('It landed higher than before: the step size is too big for this slope.');
          } else if (hops === field().hops) {
            lose('Battery empty. Another step size gets there in fewer hops.');
          }
        }
      },
      live(n) {
        if (state === 'ready') next(); // measures the slope under the foot
        n.r = controls.rate.value;
        n.g = Math.hypot(grad.x, grad.y);
        n.hop = n.r * n.g;
        n.wide = used[0];
        n.steep = used[1];
      },
      progress: () => round / 3,
      frame() {
        const { at, hops: all } = field(), { pos } = robot;
        goal.pos.set(at.x, at.y, heights[run().land].z + 0.008);
        for (let i = 0; i < 2; i++) meshes[i].visible = heights[i].z > DEEP + 0.01;
        battery.set(all - hops);
        const show = state === 'ready' && round < 3;
        ring.visible = step.visible = slope.visible = show;
        if (show) {
          const to = next();
          here.copy(pos);
          here.z -= FOOT - 0.012;
          down.set(-grad.x, -grad.y, -(grad.x ** 2 + grad.y ** 2));
          slope.set(here, down);
          if (inside(to)) ring.pos.copy(to);
          else ring.visible = false;
          step.set(here, to);
        }
        face.mood = round === 3 ? 'happy' : state === 'lost' ? 'dizzy' : 'calm';
      },
    };
  },
  *solution(s) {
    s.say('A tiny step size: hardly any progress.');
    yield s.tap('hop');
    yield s.wait(0.2);
    yield s.until(() => s.run.ready());
    s.say('A wide, gentle valley allows a big step size.');
    yield s.set('rate', 1.3, 1);
    while (s.run.round() === 0) {
      yield s.tap('hop');
      yield s.wait(0.2);
      yield s.until(() => s.run.ready() || s.run.round() > 0);
      yield s.wait(0.3);
    }
    yield s.until(() => s.run.ready());
    s.say('The same step size in a steep valley: it lands higher than before.');
    yield s.wait(0.5);
    yield s.tap('hop');
    yield s.wait(0.2);
    yield s.until(() => s.run.ready());
    yield s.wait(0.6);
    s.say('Smaller, so that every hop ends lower.');
    yield s.set('rate', 0.5, 1);
    while (s.run.round() < 3) {
      if (s.run.round() === 2) s.say('Another start, the same steepness: the same step size works.');
      yield s.tap('hop');
      yield s.wait(0.2);
      yield s.until(() => s.run.ready() || s.run.round() === 3);
      yield s.wait(0.3);
    }
  },
});
