import { Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';

/**
 * Three valleys. `slopes` lists how steep the ground is at some distance from the bottom line: [metres, slope]. Along the
 * valley it is curved by `along`. `turn` is where the valley points, `at` the lowest point, `far` where the robot starts.
 * One wide bowl; a gentle plain that ends in a gorge; a cliff, then a plain and a bowl. No step size suits all of a way.
 */
const FIELDS = [
  { slopes: [[0, 0], [0.6, 0.36]], along: 0.3, turn: 0.3, at: v(0.02, 0, 0), far: 0.4 },
  { slopes: [[0, 0], [0.05, 0.5], [0.12, 0.75], [0.17, 0.045], [0.6, 0.045]], along: 0.3, turn: -0.2, at: v(0, 0.01, 0), far: 0.42 },
  { slopes: [[0, 0], [0.1, 0.22], [0.16, 0.08], [0.29, 0.08], [0.34, 1.5], [0.6, 1.5]], along: 0.3, turn: 0.15, at: v(-0.02, 0, 0), far: 0.41 },
] as const;
type Field = (typeof FIELDS)[number];
const HALF = { x: 0.52, y: 0.34 }, BASE = 0.03, DEEP = -0.8; // metres
const COLS = 73, ROWS = 49;
const GOAL = 0.032; // m, radius of the green disc
const HOPS = 12, STAY = 5; // hops that the battery lasts for each valley, and landings in a row on the disc
const AIR = 0.38, REST = 0.42; // s in the air for each hop, and on the ground, feeling the slope
const FOOT = 0.022, G = 9.81;

/** Height of the landscape, and its slope in `out`. */
function land({ slopes, along, turn, at }: Field, x: number, y: number, out?: { x: number; y: number }): number {
  const c = Math.cos(turn), s = Math.sin(turn), dx = x - at.x, dy = y - at.y, u = c * dx + s * dy, w = -s * dx + c * dy, far = Math.abs(u);
  // Between two entries the slope changes evenly, so the height is the area below it.
  let h = 0, steep = 0;
  for (let i = 1; i < slopes.length; i++) {
    const [u0, s0] = slopes[i - 1], [u1, s1] = slopes[i];
    if (far <= u0 && i > 1) break;
    const to = i === slopes.length - 1 ? far : Math.min(far, u1);
    steep = s0 + ((s1 - s0) * (to - u0)) / (u1 - u0);
    h += ((s0 + steep) / 2) * (to - u0);
  }
  if (out) {
    const a = steep * Math.sign(u), b = along * w;
    out.x = a * c - b * s;
    out.y = a * s + b * c;
  }
  return h + (along * w * w) / 2;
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
  hook: 'This robot is blind, and it never stops hopping. You set its stride.',
  goal: 'Change the step size on the way, until it stays on the green disc.',
  why: 'Robots learn this way: measure the slope of the error, step downhill, repeat. The step size makes or breaks it.',
  hints: ['On gentle ground the hops get tiny. Turn the step size up, or the battery runs out.', 'Steep ground ahead? Turn it down before the next hop, or it leaps across the valley.', 'Jumps from side to side? Halve the step size. It must land on the disc 5 times in a row.'],
  simplified: 'The robot stays upright by itself, and each hop gets the take-off speed that a formula finds. Flight and landing are simulated.',
  camera: { from: [0, -1.51, 1.35], look: [0, 0, 0.29] },
  mat: { size: [1.25, 0.85] },
  controls: {
    rate: { type: 'slider', label: 'Step size', min: 0.05, max: 2, value: 0.4, step: 0.05, unit: 'm', keys: ['ArrowLeft', 'ArrowRight'] },
  },
  mjcf: bench(`<asset>${FIELDS.map((f, i) => `<hfield name="land${i}" ${hills(f)}/>`).join('')}</asset>
    <worldbody>
      ${FIELDS.map((_, i) => `<body name="land${i}" mocap="true" pos="0 0 ${DEEP}"><geom name="land${i}" type="hfield" hfield="land${i}" material="sky" friction="2.5 .005 .0001" priority="1"/></body>`).join('')}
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

    const grad = { x: 0, y: 0 }, start = new Vector3(), last = new Vector3(), here = new Vector3(), down = new Vector3();
    const gentle = { r: 0, g: 0 }, steep = { r: 0, g: 0 }; // the last hops of the player on such ground, for the lesson
    const idle = controls.rate.value;
    let round = 0, side = 1, hops = 0, state: 'swap' | 'look' | 'rest' | 'air' | 'done' | 'lost' = 'swap', clock = 0, before = 0, moved = false, stays = 0;
    const field = () => FIELDS[Math.min(round, FIELDS.length - 1)];

    /** The robot waits above while the land changes, then stands at the start of the valley. */
    const begin = () => {
      const { at, turn, far } = field(), away = side * (far + rng.range(-0.015, 0.015));
      start.set(at.x + away * Math.cos(turn), at.y + away * Math.sin(turn), 0);
      goal.pos.set(at.x, at.y, BASE + 0.016); // its green floor lies just above the ground, which curves up
      for (const line of path) line.hide();
      state = 'swap';
      clock = hops = stays = goal.fill = 0;
    };
    const put = () => {
      axes[0].pos = start.x;
      axes[1].pos = start.y;
      axes[2].pos = BASE + land(field(), start.x, start.y) + FOOT + 0.004;
      for (let i = 0; i < 3; i++) axes[i].vel = 0;
      state = 'look';
      clock = 0;
      sim.forward();
    };
    const measure = () => land(field(), robot.pos.x, robot.pos.y, grad);
    const hop = () => {
      const { pos } = robot, rate = controls.rate.value;
      measure();
      const g = Math.hypot(grad.x, grad.y);
      if (g < 0.15 && Math.hypot(pos.x - goal.pos.x, pos.y - goal.pos.y) > 0.1) Object.assign(gentle, { r: rate, g });
      else if (g > 0.4) Object.assign(steep, { r: rate, g });
      // A hop that leaves the land by far still ends inside the picture.
      const cut = Math.min(1, 0.95 / Math.max(1e-9, rate * g)), dx = -rate * grad.x * cut, dy = -rate * grad.y * cut;
      last.copy(pos);
      before = pos.z - FOOT - BASE;
      axes[0].vel = dx / AIR;
      axes[1].vel = dy / AIR;
      axes[2].vel = (BASE + land(field(), pos.x + dx, pos.y + dy) + FOOT - pos.z) / AIR + (G * AIR) / 2;
      hops++;
      clock = 0;
      state = 'air';
      sfx('tap', 0.6);
    };
    /** The same valley again: that costs a few seconds. */
    const lose = (reason: string) => {
      state = 'lost';
      clock = 0;
      sfx('fail', 0.4);
      tell(reason);
    };
    side = rng.pick([-1, 1]);
    begin();

    return {
      round: () => round,
      /** Slope under the foot, and the way that is left. For the solution. */
      feel: () => {
        measure();
        return { g: Math.hypot(grad.x, grad.y), left: Math.hypot(robot.pos.x - goal.pos.x, robot.pos.y - goal.pos.y) };
      },
      resting: () => state === 'rest' || state === 'look',
      step(dt) {
        clock += dt;
        plot.push(land(field(), robot.pos.x, robot.pos.y) * 100);
        for (let i = 0; i < FIELDS.length; i++) {
          const wish = FIELDS[i] === field() ? BASE : DEEP;
          places[i].z += Math.max(-1.6 * dt, Math.min(1.6 * dt, wish - places[i].z));
          lands[i].place(places[i]);
        }
        if (controls.rate.value !== idle) moved = true;
        if (round === FIELDS.length) return;
        if (state === 'swap') {
          axes[2].pos = 0.75;
          axes[0].vel = axes[1].vel = axes[2].vel = 0;
          if (clock > 0.6) put();
        } else if (state === 'look') {
          if (moved && clock > 0.9) hop(); // the first time, it waits for a hand on the slider
        } else if (state === 'rest') {
          if (clock > REST) hop();
        } else if (state === 'air') {
          if (clock > 0.6 * AIR && sim.touching(foot, lands[round])) {
            const { pos } = robot, { at } = field();
            path[hops - 1].set(last, here.copy(pos));
            sfx('thud', 0.4);
            state = 'rest';
            clock = 0;
            const inside = Math.hypot(pos.x - at.x, pos.y - at.y) < GOAL;
            stays = inside ? stays + 1 : 0;
            goal.fill = stays / STAY;
            if (stays > 0) sfx('tap');
            if (stays === STAY) {
              state = 'done';
              viz.pop('Lowest point!', pos, 'goal');
              sfx('ding');
              round++;
              if (round < FIELDS.length) tell(round === 1 ? 'Next: a plain, then a gorge. One step size will not do for both.' : 'Last: down a cliff, then over a plain. Start with care.');
            } else if (pos.z - FOOT - BASE > before + 0.004) viz.pop('Higher!', pos, 'danger');
            if (state === 'rest' && hops === HOPS) lose('Battery empty. Longer strides on gentle ground, shorter ones where it is steep.');
          } else if (clock > 2 * AIR) lose('Right out of the valley: that step size was too big for such a steep place.');
        } else if (clock > 1.3) {
          if (state === 'done') side = -side;
          begin();
        }
      },
      live(n) {
        if (state !== 'air' && state !== 'swap') measure(); // the slope under the foot
        n.r = controls.rate.value;
        n.g = Math.hypot(grad.x, grad.y);
        n.hop = n.r * n.g;
        n.r1 = gentle.r;
        n.g1 = gentle.g;
        n.r2 = steep.r;
        n.g2 = steep.g;
      },
      progress: () => round / FIELDS.length,
      frame() {
        battery.set(HOPS - hops);
        for (let i = 0; i < FIELDS.length; i++) meshes[i].visible = places[i].z > DEEP + 0.01;
        slope.visible = state === 'look' || state === 'rest';
        if (slope.visible) {
          here.copy(robot.pos);
          here.z -= FOOT - 0.012;
          slope.set(here, down.set(-grad.x, -grad.y, -(grad.x ** 2 + grad.y ** 2)));
        }
        face.mood = state === 'done' || round === FIELDS.length ? 'happy' : state === 'lost' ? 'dizzy' : robot.pos.z - FOOT - BASE > before + 0.004 && state === 'rest' ? 'worried' : 'calm';
      },
    };
  },

  *solution(s) {
    const says = ['A wide bowl: big steps, smaller ones near the bottom.', 'Gentle at first: turn it up. At the gorge: far down.', 'The cliff first: a tiny step size. On the plain: up again.'];
    yield s.until(() => s.run.resting());
    for (let round = 0; round < FIELDS.length; round++) {
      s.say(says[round]);
      while (s.run.round() === round) {
        yield s.until(() => s.run.resting() || s.run.round() > round);
        if (s.run.round() > round) break;
        // A stride of a hand and a half, but never further than the disc.
        const { g, left } = s.run.feel();
        yield s.set('rate', Math.max(0.05, Math.min(0.15, left) / Math.max(0.05, g)), 0.25);
        yield s.until(() => !s.run.resting());
      }
      if (round < FIELDS.length - 1) yield s.until(() => s.run.resting());
    }
  },
});
