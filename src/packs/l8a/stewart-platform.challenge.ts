import { Euler, Quaternion, Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { add, bar, DEG, GHOST, ramp, text } from './l8a-parallel-parts.ts';
import type { Triple } from './l8a-parallel-parts.ts';

const HOME = 0.36; // m, height of the platform joints at the start
const FOOT_R = 0.2, TOP_R = 0.13, FOOT_Z = 0.05; // m
const SHORT = 0.24, LONG = 0.455; // m, the stroke of every leg
/** Six feet on the ground in pairs, six joints under the platform in pairs, half a turn apart: triangles are stiff. */
const ring = (r: number, half: number, turn: number, z: number): Triple[] => [0, 120, 240].flatMap((a) => [-half, half].map((d): Triple =>
  [r * Math.cos((a + turn + d) * DEG), r * Math.sin((a + turn + d) * DEG), z]));
const FEET = ring(FOOT_R, 14, 30, FOOT_Z);
const TIPS = ring(TOP_R, 46, 30, 0); // relative to the platform
const HOME_LEG = Math.hypot(...add(add(TIPS[0], [0, 0, HOME]), FEET[0], -1));

const TRAY = { half: 0.17, wide: 0.026, wall: 0.02, z: 0.035 }; // a gutter, closed on the left and open on the right
const SLOPE = 4; // degrees that the gutter leans back when the platform is level
const BALL = 0.016, CUP = { r: 0.05, h: 0.075 };
/** Where the cups stand: beyond the open end of the gutter for a platform shifted to `x` and twisted by `turn`. */
const CUPS = [{ x: 0.09, turn: 0, rim: 0.33 }, { x: 0.05, turn: -30, rim: 0.42 }, { x: -0.03, turn: 28, rim: 0.27 }]
  .map(({ x, turn, rim }) => ({ x: x + 0.24 * Math.cos(turn * DEG), y: 0.24 * Math.sin(turn * DEG), rim }));
const CALM = 0.4; // m/s, slower than this a ball counts as caught

const leg = (foot: Triple, i: number) => {
  const tip = add(TIPS[i], [0, 0, HOME]), way = add(tip, foot, -1);
  return `<body name="leg${i}" pos="${text(foot)}" zaxis="${text(way)}">
    <joint axis="1 0 0" armature=".002" damping=".01"/><joint axis="0 1 0" armature=".002" damping=".01"/>
    <geom class="ghost" type="sphere" size=".02" mass=".02" material="graphite"/>
    <geom class="ghost" type="capsule" size=".0135" fromto="0 0 0 0 0 .235" mass=".15" material="sky"/>
    <body name="rod${i}"><joint name="leg${i}" type="slide" axis="0 0 1" armature=".2"/>
      ${bar([0, 0, 0.17], [0, 0, HOME_LEG], 0.008, 'steel', 0.08)}
      <geom class="ghost" type="sphere" size=".014" pos="0 0 ${HOME_LEG}" mass=".01" material="graphite"/>
      <site name="rod${i}" pos="0 0 ${HOME_LEG}"/></body></body>`;
};
const ballAt = (i: number): Triple => [-0.42 + 0.045 * i, -0.3, BALL];

export default defineChallenge({
  hook: 'Six legs hold one platform. Move it one way, and all six change.',
  goal: 'Pour one ball into each of the three cups.',
  why: 'Six legs share the load and move it in all six ways. That is how flight simulators carry a whole cockpit.',
  hints: ['Bring the open end of the gutter just above a cup. Then tilt it slowly to the right.', 'Twist aims the gutter at the cups in front and behind.', 'Is a leg at its end? Move less far, or tilt less. The bars at the back show all six.'],
  camera: { from: [0.04, -1.32, 0.9], look: [0, 0, 0.28] },
  mat: { size: [1, 0.7] },
  controls: {
    move: { type: 'handle', label: 'Shift and lift', at: [0, -0.15, HOME], x: [-0.11, 0.11], z: [0.29, 0.46], geoms: ['deck'] },
    tilt: { type: 'slider', label: 'Tilt', min: -10, max: 25, value: 0, step: 0.5, unit: '°', keys: ['ArrowLeft', 'ArrowRight'] },
    twist: { type: 'slider', label: 'Twist', min: -35, max: 35, value: 0, step: 1, unit: '°', keys: ['KeyQ', 'KeyE'] },
  },
  mjcf: bench(`${GHOST}
    <worldbody>
      <body name="robot"><geom class="ghost" type="cylinder" size=".235 .016" pos="0 0 .016" material="iron"/>
        <geom class="ghost" type="box" size=".08 .05 .04" pos="0 -.03 .07" material="shell"/></body>
      ${FEET.map(leg).join('')}
      <body name="deck" pos="0 0 ${HOME}"><freejoint/>
        <geom name="deck" class="ghost" type="cylinder" size=".135 .009" pos="0 0 .012" mass=".8" material="player"/>
        <body pos="0 0 ${TRAY.z}" euler="0 ${-SLOPE} 0">
          <geom type="box" size="${TRAY.half} ${TRAY.wide} .004" mass=".1" material="shell"/>
          ${[-1, 1].map((s) => `<geom type="box" size="${TRAY.half} .003 ${TRAY.wall / 2}" pos="0 ${s * TRAY.wide} ${TRAY.wall / 2}" mass=".03" material="shell"/>`).join('')}
          <geom type="box" size=".003 ${TRAY.wide} ${TRAY.wall / 2}" pos="${-TRAY.half} 0 ${TRAY.wall / 2}" mass=".02" material="shell"/>
          <site name="load" pos="${-TRAY.half + 0.03} 0 ${BALL + 0.012}"/>
        </body>
        ${TIPS.map((p, i) => `<site name="tip${i}" pos="${text(p)}"/>`).join('')}
      </body>
      ${CUPS.map(({ x, y, rim }) => `<body pos="${x.toFixed(4)} ${y.toFixed(4)} ${rim}">
        ${Array.from({ length: 8 }, (_, k) => `<geom type="box" size=".004 .021 ${CUP.h / 2}" pos="${CUP.r * Math.cos(k * 45 * DEG)} ${CUP.r * Math.sin(k * 45 * DEG)} ${-CUP.h / 2}" euler="0 0 ${k * 45}" material="glass"/>`).join('')}
        <geom type="cylinder" size="${CUP.r} .004" pos="0 0 ${-CUP.h}" material="mint"/>
        <geom class="ghost" type="cylinder" size=".013 ${(rim - CUP.h) / 2}" pos="0 0 ${-CUP.h - (rim - CUP.h) / 2}" material="iron"/></body>`).join('')}
      ${CUPS.map((_, i) => `<body name="ball${i}" pos="${text(ballAt(i))}"><freejoint/><geom name="ball${i}" type="sphere" size="${BALL}" mass=".03" condim="6" friction=".8 .003 .0002" priority="1" solref=".006 1" material="brass"/></body>`).join('')}
    </worldbody>
    <equality>${FEET.map((_, i) => `<connect site1="rod${i}" site2="tip${i}" solref=".004 1"/>`).join('')}</equality>
    <actuator>${FEET.map((_, i) => `<position name="leg${i}" joint="leg${i}" kp="12000" dampratio="1" forcerange="-300 300"/>`).join('')}</actuator>`),

  start({ sim, controls, viz, tell, sfx, hold }) {
    const motors = FEET.map((_, i) => sim.actuator(`leg${i}`)), slides = FEET.map((_, i) => sim.joint(`leg${i}`));
    const balls = CUPS.map((_, i) => sim.body(`ball${i}`)), load = sim.site('load'), floor = sim.geom('floor');
    const face = viz.face(sim.body('robot'), v(0, -0.082, 0.07), 0.05);
    const feet = FEET.map((p) => new Vector3(...p)), tips = TIPS.map((p) => new Vector3(...p));
    const zones = CUPS.map(({ x, y, rim }) => viz.zone('disc', v(CUP.r - 0.004, 0, CUP.h / 2 - 0.004), v(x, y, rim - CUP.h / 2)));
    // Six bars at the back: how far each leg is out. A red bar is at its end.
    const bars = FEET.map((_, i) => ({ frame: viz.line('signal', { width: 0.0025, shadow: false }), now: viz.line('signal', { width: 0.009, shadow: false }), end: viz.line('danger', { width: 0.012, shadow: false }), x: -0.52 + 0.04 * i }));
    viz.label('Leg lengths', 'signal').at(v(-0.42, 0.3, 0.4));
    const pos = v(0, 0, HOME), wish = v(0, 0, HOME), euler = new Euler(0, 0, 0, 'ZYX'), quat = new Quaternion(), p = v(0, 0, 0), q = v(0, 0, 0);
    const out = new Float64Array(6), filled = CUPS.map(() => false);
    const level = hold(0.25), lies = hold(1, { again: true }), deck = sim.body('deck');
    let tilt = 0, twist = 0, turn = 0, riding = false, blocked = 0, quiet = 0, since = 0;
    const last = new Float64Array(6); // the legs when the last ball fell into its cup

    /** Leg lengths for a platform pose: from each foot to its joint under the platform. False if a leg cannot. */
    const solve = (at: Vector3, lean: number, about: number): boolean => {
      quat.setFromEuler(euler.set(0, lean, about));
      let fits = true;
      for (let i = 0; i < 6; i++) {
        out[i] = p.copy(tips[i]).applyQuaternion(quat).add(at).distanceTo(feet[i]);
        if (out[i] < SHORT || out[i] > LONG) fits = false;
      }
      return fits;
    };
    return {
      turn: () => turn,
      riding: () => riding,
      step(dt) {
        // The pose follows the controls at a calm pace, and stops where a leg reaches its end.
        const goal = controls.move.value, dx = goal.x - pos.x, dz = goal.z - pos.z, far = Math.hypot(dx, dz), k = Math.min(1, (0.16 * dt) / (far || 1));
        const lean = ramp(tilt, controls.tilt.value * DEG, 0.35 * dt), about = ramp(twist, controls.twist.value * DEG, 0.6 * dt);
        wish.set(pos.x + dx * k, 0, pos.z + dz * k);
        if (solve(wish, lean, about)) {
          pos.copy(wish);
          tilt = lean;
          twist = about;
          blocked = 0;
        } else {
          blocked += dt;
          // Try each part of the move alone, so that a full stop never traps the player.
          if (solve(wish, tilt, twist)) pos.copy(wish);
          if (solve(pos, lean, twist)) tilt = lean;
          if (solve(pos, tilt, about)) twist = about;
          solve(pos, tilt, twist);
        }
        for (let i = 0; i < 6; i++) motors[i].ctrl = out[i] - HOME_LEG;
        quiet -= dt;
        if (blocked > 0.3 && quiet < 0 && turn < CUPS.length) {
          quiet = 6;
          sfx('thud', 0.5);
          tell(LONG - Math.max(...out) < Math.min(...out) - SHORT ? 'Red bar: a leg is all the way out, so the whole platform stops. Go lower.' : 'Red bar: a leg is all the way in, so the whole platform stops. Go higher.');
        }

        if (turn === CUPS.length) return;
        const ball = balls[turn];
        if (!riding) {
          if (level(Math.abs(controls.tilt.value) < 3 && Math.abs(tilt) < 3 * DEG) === 1) {
            ball.place(load.pos);
            viz.puff(load.pos, undefined, { count: 5 });
            sfx('pop');
            riding = true;
            since = sim.time;
          }
          return;
        }
        if (sim.time - since < 0.1) return;
        const { pos: at } = ball;
        for (let i = 0; i < CUPS.length; i++) {
          const { x, y, rim } = CUPS[i];
          if (Math.hypot(at.x - x, at.y - y) > CUP.r || at.z > rim - 0.03 || at.z < rim - CUP.h || ball.vel.length() > CALM) continue;
          if (filled[i]) {
            riding = false;
            tell('That cup has a ball already. Level the platform for the same ball.');
            sfx('pop');
            return;
          }
          filled[i] = true;
          zones[i].fill = 1;
          riding = false;
          turn++;
          last.set(out);
          sfx('ding');
          viz.pop(`${turn} of 3`, zones[i].pos, 'goal');
          if (turn < CUPS.length) tell('Level the platform to get the next ball.');
          return;
        }
        // On the floor, or caught between two cups, where it would lie forever.
        if (sim.touching(ball, floor) || lies(ball.vel.length() < 0.02 && !sim.touching(ball, deck)) === 1) {
          riding = false;
          sfx('thud');
          tell('Missed. Level the platform for a new ball, and bring the open end just above a cup.');
        }
      },
      progress: () => turn / CUPS.length,
      live(n) {
        // The leg with the least way left, and the triangle that it is the long side of.
        let leg = 0, least = Infinity;
        for (let i = 0; i < 6; i++) {
          const left = Math.min(out[i] - SHORT, LONG - out[i]);
          if (left < least) [leg, least] = [i, left];
          n[`l${i + 1}`] = last[i];
        }
        p.copy(tips[leg]).applyQuaternion(quat.setFromEuler(euler.set(0, tilt, twist))).add(pos).sub(feet[leg]);
        n.d = Math.hypot(p.x, p.y);
        n.h = p.z;
        n.L = Math.hypot(n.d, n.h);
        n.end = LONG - n.L < n.L - SHORT ? LONG : SHORT;
      },
      frame() {
        for (let i = 0; i < 6; i++) {
          const { frame, now, end, x } = bars[i], share = (slides[i].pos + HOME_LEG - SHORT) / (LONG - SHORT), top = 0.1 + 0.24 * Math.min(1, Math.max(0.03, share));
          frame.set(p.set(x, 0.3, 0.1), q.set(x, 0.3, 0.34));
          const extreme = share > 0.97 || share < 0.03;
          now.set(p.set(x, 0.3, 0.1), q.set(x, 0.3, top));
          end.set(p, q);
          now.visible = !extreme;
          end.visible = extreme;
        }
        for (let i = 0; i < zones.length; i++) zones[i].visible = !filled[i];
        face.mood = turn === CUPS.length ? 'happy' : blocked > 0.2 ? 'dizzy' : 'calm';
      },
    };
  },

  *solution(s) {
    const moves = [
      { text: 'To shift level, every leg takes another length.', x: 0.09, z: 0.36, tilt: 13, twist: 0 },
      { text: 'Twist, shift and lift: all six legs, all together.', x: 0.05, z: 0.42, tilt: 13, twist: -30 },
      { text: 'The last cup is low and behind.', x: -0.03, z: 0.31, tilt: 13, twist: 28 },
    ];
    for (const [i, { text: say, x, z, tilt, twist }] of moves.entries()) {
      yield s.until(() => s.run.riding());
      s.say(say);
      yield s.set('move', [x, 0, z], 1);
      yield s.set('twist', twist, 0.8);
      yield s.wait(1);
      if (i === 0) s.say('Now tilt, and the ball rolls out.');
      yield s.set('tilt', tilt, 1);
      yield s.until(() => s.run.turn() > i);
      yield s.set('tilt', 0, 0.8);
      yield s.wait(0.3);
      yield s.all(s.set('move', [0, 0, 0.4], 0.8), s.set('twist', 0, 0.8));
    }
    yield s.wait(1);
  },
});
