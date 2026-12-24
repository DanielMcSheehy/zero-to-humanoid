import { Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';

/**
 * Three valleys, wide to steep. The height is the error: `a` is the curvature across the valley, `b` along it, `turn` where
 * the valley points, `at` the lowest point. Each is 2.6 times as steep as the one before, so no step size fits two of them.
 */
const FIELDS = [
  { a: 0.5, b: 0.2, turn: 0.3, at: v(0.02, 0, 0) },
  { a: 1.3, b: 0.52, turn: -0.25, at: v(0, 0.01, 0) },
  { a: 3.4, b: 1.36, turn: 0.2, at: v(-0.02, 0, 0) },
] as const;
type Field = (typeof FIELDS)[number];
const HALF = { x: 0.52, y: 0.34 }, BASE = 0.03, DEEP = -0.8; // metres
const COLS = 73, ROWS = 49;
const GOAL = 0.03; // m, radius of the green disc
const HOPS = 2, NEED = 4; // hops for each run, and valleys to solve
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
  goal: 'Two hops to the green disc, in four valleys. A miss costs one valley.',
  why: 'Robots learn this way: measure the slope of the error, step downhill, repeat. The step size makes or breaks it.',
  hints: ['A steep slope makes long hops by itself. A gentle one needs a big step size.', 'The strip tells how long the first hop will be. One square on the mat is 10 cm.', 'About 1.9 in the wide valley, 0.75 in the middle one, 0.3 in the steep one.'],
  simplified: 'The robot stays upright by itself, and each hop gets the take-off speed that a formula finds. Flight and landing are simulated.',
  camera: { from: [0, -1.51, 1.35], look: [0, 0, 0.29] },
  mat: { size: [1.25, 0.85] },
  controls: {
    rate: { type: 'slider', label: 'Step size', min: 0.1, max: 2.2, value: 1, step: 0.05, unit: 'm', keys: ['ArrowLeft', 'ArrowRight'] },
    go: { type: 'tap', label: 'Hop twice', key: 'Space' },
  },
  mjcf: bench(`<asset>${FIELDS.map((f, i) => `<hfield name="land${i}" ${hills(f)}/>`).join('')}</asset>
    <worldbody>
      ${FIELDS.map((_, i) => `<body name="land${i}" mocap="true" pos="0 0 ${DEEP}"><geom name="land${i}" type="hfield" hfield="land${i}" material="mint" friction="2.5 .005 .0001" priority="1"/></body>`).join('')}
      <body name="robot">
        <joint name="x" type="slide" axis="1 0 0"/><joint name="y" type="slide" axis="0 1 0"/><joint name="z" type="slide" axis="0 0 1"/>
        <geom name="foot" type="sphere" size="${FOOT}" mass=".3" material="rubber"/>
        <geom type="capsule" size=".008" fromto="0 0 .01 0 0 .06" mass=".05" material="steel" contype="0" conaffinity="0"/>
        <geom type="box" size=".036 .03 .03" pos="0 0 .085" mass=".3" material="shell" contype="0" conaffinity="0"/>
      </body>
    </worldbody>`),

  start({ sim, viz, hud, controls, rng, tell, sfx }) {
    const robot = sim.body('robot'), foot = sim.geom('foot'), axes = [sim.joint('x'), sim.joint('y'), sim.joint('z')] as const;
    const lands = FIELDS.map((_, i) => sim.body(`land${i}`)), places = FIELDS.map(() => new Vector3(0, 0, DEEP)), meshes = FIELDS.map((_, i) => viz.scene.meshes[sim.geom(`land${i}`).id]!);
    const face = viz.face(robot, v(0, -0.033, 0.088), 0.03);
    const goal = viz.zone('disc', v(GOAL, 0, 0.012), v(0, 0, 0));
    const slope = viz.arrow('signal', { scale: 0.2, width: 0.007 });
    const path = Array.from({ length: HOPS }, () => viz.line('velocity', { width: 0.004 }));
    const battery = hud.gauge({ label: 'Hops left', min: 0, max: HOPS, digits: 0, color: 'energy' });
    const plot = hud.plot({ label: 'Error = height', unit: 'cm', min: 0, max: 30, seconds: 12, lines: [{ label: 'Error', color: 'signal' }] });

    const used = FIELDS.map(() => 0); // step size that reached the bottom of each valley, for the lesson
    const done: number[] = []; // valleys that are solved
    const grad = { x: 0, y: 0 }, start = new Vector3(), last = new Vector3(), here = new Vector3(), down = new Vector3();
    let now = 0, hops = 0, rate = 0, state: 'swap' | 'ready' | 'air' | 'landing' | 'after' = 'swap', clock = 0, before = 0, happy = false;
    const field = () => FIELDS[now];

    /** Another valley: never the one that was just played, and first those that are not solved. */
    const deal = (not = -1) => {
      const left = FIELDS.map((_, i) => i).filter((i) => i !== not && (done.length >= FIELDS.length || !done.includes(i)));
      now = rng.pick(left);
      // Near or far: no single length of hop fits both.
      const { at, turn } = field(), far = (rng.next() < 0.5 ? rng.range(0.15, 0.19) : rng.range(0.35, 0.41)) * (rng.next() < 0.5 ? -1 : 1);
      start.set(at.x + far * Math.cos(turn), at.y + far * Math.sin(turn), 0);
      goal.pos.set(at.x, at.y, BASE + 0.008);
      for (const line of path) line.hide();
      state = 'swap';
      clock = hops = 0;
    };
    const put = () => {
      axes[0].pos = start.x;
      axes[1].pos = start.y;
      axes[2].pos = BASE + land(field(), start.x, start.y) + FOOT + 0.004;
      for (let i = 0; i < 3; i++) axes[i].vel = 0;
      state = 'ready';
      sim.forward();
    };
    const measure = () => land(field(), robot.pos.x, robot.pos.y, grad);
    const hop = () => {
      const { pos } = robot;
      measure();
      let dx = -rate * grad.x, dy = -rate * grad.y;
      // A hop that leaves the land by far still ends inside the picture.
      const cut = Math.min(1, 0.95 / Math.max(1e-9, Math.hypot(dx, dy)));
      dx *= cut;
      dy *= cut;
      last.copy(pos);
      before = pos.z - FOOT - BASE;
      axes[0].vel = dx / AIR;
      axes[1].vel = dy / AIR;
      axes[2].vel = (BASE + land(field(), pos.x + dx, pos.y + dy) + FOOT - pos.z) / AIR + (G * AIR) / 2;
      hops++;
      clock = 0;
      state = 'air';
      sfx('tap');
    };
    /** A miss costs one solved valley, so a setting that fits only some of them never gets there. */
    const miss = (reason: string) => {
      const lost = done.pop() !== undefined;
      tell(`${reason} ${lost ? 'One valley lost.' : 'Here is another valley.'}`);
      state = 'after';
      clock = 0;
      happy = false;
      sfx('fail', 0.4);
    };
    deal();

    return {
      /** Valley that waits for a step size: 0 is wide, 2 is steep. Undefined while the robot is busy. */
      valley: () => (state === 'ready' && done.length < NEED ? now : undefined),
      solved: () => done.length,
      step(dt) {
        clock += dt;
        plot.push(land(field(), robot.pos.x, robot.pos.y) * 100);
        for (let i = 0; i < FIELDS.length; i++) {
          const wish = i === now ? BASE : DEEP;
          places[i].z += Math.max(-1.6 * dt, Math.min(1.6 * dt, wish - places[i].z));
          lands[i].place(places[i]);
        }
        controls.rate.enabled = controls.go.enabled = state === 'ready' || state === 'swap';
        if (done.length === NEED) return;
        if (state === 'swap') {
          axes[2].pos = 0.75; // waits in the air while the land changes
          axes[0].vel = axes[1].vel = axes[2].vel = 0;
          if (clock > 0.6) put();
        } else if (state === 'ready') {
          if (!controls.go.value) return;
          rate = controls.rate.value;
          hop();
        } else if (state === 'air') {
          if (clock > 0.6 * AIR && sim.touching(foot, lands[now])) {
            state = 'landing';
            clock = 0;
            sfx('thud', 0.5);
            path[hops - 1].set(last, here.copy(robot.pos));
          } else if (clock > 2 * AIR) miss('Right out of the valley: that step size is too big for this slope.');
        } else if (state === 'landing' && clock > 0.25) {
          const { pos } = robot, { at } = field(), side = (pos.x - at.x) * (start.x - at.x) < 0;
          if (Math.hypot(pos.x - at.x, pos.y - at.y) < GOAL) {
            used[now] = rate;
            done.push(now);
            viz.pop('Lowest point!', pos, 'goal');
            sfx('ding');
            state = 'after';
            clock = 0;
            happy = true;
            if (done.length < NEED) tell(done.length === NEED - 1 ? 'One more valley.' : 'Now a valley with another shape.');
          } else if (pos.z - FOOT - BASE > before + 0.004) {
            viz.pop('Higher!', pos, 'danger');
            miss('It landed higher than before: too big for this slope.');
          } else if (hops < HOPS) hop();
          else miss(side ? 'It jumped across the lowest point and is still not there.' : 'Two hops, and still on its way.');
        } else if (state === 'after' && clock > (happy ? 0.8 : 1.6)) deal(now);
      },
      live(n) {
        if (state === 'ready') measure(); // the slope under the foot
        n.r = state === 'air' || state === 'landing' ? rate : controls.rate.value;
        n.g = Math.hypot(grad.x, grad.y);
        n.hop = n.r * n.g;
        n.wide = used[0];
        n.steep = used[2];
      },
      progress: () => done.length / NEED,
      frame() {
        battery.set(HOPS - hops);
        for (let i = 0; i < FIELDS.length; i++) meshes[i].visible = places[i].z > DEEP + 0.01;
        slope.visible = state === 'ready' && done.length < NEED;
        if (slope.visible) {
          here.copy(robot.pos);
          here.z -= FOOT - 0.012;
          slope.set(here, down.set(-grad.x, -grad.y, -(grad.x ** 2 + grad.y ** 2)));
        }
        face.mood = state === 'after' || done.length === NEED ? (happy ? 'happy' : 'dizzy') : 'calm';
      },
    };
  },

  *solution(s) {
    const FIT = [1.9, 0.75, 0.3], WHY = ['Wide and gentle: the slope is small, so the step size may be big.', 'Steeper now: a smaller step size.', 'Very steep: the slope alone makes long hops. A tiny step size.'];
    let spoiled = false;
    while (s.run.solved() < NEED) {
      yield s.until(() => s.run.valley() !== undefined);
      const valley = s.run.valley()!;
      if (s.run.solved() === 1 && !spoiled) {
        spoiled = true;
        s.say('Keep the same step size in another valley? It does not get there.');
        yield s.wait(0.4);
      } else {
        s.say(WHY[valley]);
        yield s.set('rate', FIT[valley], 0.8);
        yield s.wait(0.3);
      }
      yield s.tap('go');
      yield s.wait(0.2);
      yield s.until(() => s.run.valley() !== undefined || s.run.solved() === NEED);
    }
  },
});
