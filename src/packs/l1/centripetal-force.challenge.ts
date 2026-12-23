import { Mesh, MeshBasicMaterial, RingGeometry } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';

/** A lap: how many times as fast as the first one, and on which ring (radius and half width in metres). */
interface Lap { fast: number; ring: number }
const RINGS = [{ r: 0.6, wide: 0.08 }, { r: 0.3, wide: 0.05 }, { r: 0.45, wide: 0.065 }] as const;
/** The laps to predict: faster, then a small ring, then the way out. A miss brings another one of the same kind. */
const LAPS: readonly (readonly Lap[])[] = [
  [{ fast: 2, ring: 0 }, { fast: 1.5, ring: 0 }, { fast: 1.2, ring: 0 }],
  [{ fast: 1, ring: 1 }, { fast: 1.5, ring: 1 }, { fast: 0.75, ring: 1 }],
  [{ fast: 1, ring: 2 }, { fast: 1.25, ring: 2 }, { fast: 1.5, ring: 2 }],
];
const APART = 1.35; // no pull may do for two laps in a row: the needs differ at least this many times
const MISSES = 2; // the third miss ends the attempt
const MASS = 2, GATE_Y = -0.5;
const EDGE_X = 1.02, EDGE_Y = 0.72; // the snow around the ice
const GATE = 0.24; // half the width of the gate at the right end of the ice, in front
const SCALE = 0.035; // m per N
const LIFT = 0.14; // height of the rope

export default defineChallenge({
  hook: 'This skating robot cannot steer. All it has is a rope.',
  goal: 'Hold one lap. Then set the pull before each new lap: three misses end it.',
  why: 'A robot that turns fast needs grip to pull it inwards. Without enough grip it slides straight on.',
  hints: ['Compare each new lap with the last one: how much faster, how much smaller the ring?', 'Twice as fast needs four times the pull. Half the radius needs twice the pull.', 'Pull = 2 kg × speed × speed / radius. Let go when the blue arrow points at the gate.'],
  simplified: 'The rope is a straight pull towards the pole, the ice has no friction, and the skates keep the speed.',
  camera: { from: [0, -1.9, 2.1], look: [0, -0.04, 0] },
  mat: { size: [2.3, 1.65] },
  controls: {
    pull: { type: 'slider', label: 'Rope pull', min: 0, max: 16, step: 0.1, value: 1, unit: 'N', keys: ['ArrowLeft', 'ArrowRight'] },
    go: { type: 'tap', label: 'Skate / let go', key: 'Space' },
  },
  mjcf: bench(`
    <default><geom contype="0" conaffinity="0"/></default>
    <worldbody>
      <geom type="box" size="1.02 .72 .004" pos="0 0 .004" rgba=".87 .93 .98 1"/>
      ${[-1, 1].map((s) => `<geom type="capsule" size=".035" fromto="-1.05 ${s * 0.76} .02 1.05 ${s * 0.76} .02" material="shell"/>`).join('')}
      <geom type="capsule" size=".035" fromto="-1.06 -.75 .02 -1.06 .75 .02" material="shell"/>
      <geom type="capsule" size=".035" fromto="1.06 ${GATE_Y + GATE + 0.04} .02 1.06 .75 .02" material="shell"/>
      <geom type="cylinder" size=".016 .045" pos="1.06 ${GATE_Y + GATE} .05" material="goal"/>
      <geom type="cylinder" size=".016 .045" pos="1.06 ${GATE_Y - GATE} .05" material="goal"/>
      <geom type="cylinder" size=".045 .012" pos="0 0 .018" material="iron"/>
      <geom type="cylinder" size=".014 .085" pos="0 0 .09" material="steel"/>
      <geom type="sphere" size=".022" pos="0 0 .18" material="brass"/>
      <body name="robot" pos="0 0 .012">
        <joint name="x" type="slide" axis="1 0 0"/><joint name="y" type="slide" axis="0 1 0"/>
        <geom type="box" size=".05 .006 .008" pos="0 -.03 .008" mass=".1" material="steel"/>
        <geom type="box" size=".05 .006 .008" pos="0 .03 .008" mass=".1" material="steel"/>
        <geom type="cylinder" size=".055 .05" pos="0 0 .07" mass="${MASS - 0.4}" material="sky"/>
        <geom type="cylinder" size=".058 .008" pos="0 0 .128" mass=".05" material="graphite"/>
        <geom type="box" size=".056 .046 .038" pos="0 0 .178" mass=".1" material="shell"/>
        <geom type="sphere" size=".012" pos="0 0 .23" mass=".05" material="rose"/>
      </body>
    </worldbody>`),
  start({ sim, controls, viz, hud, rng, tell, fail, sfx }) {
    const robot = sim.body('robot'), x = sim.joint('x'), y = sim.joint('y');
    const face = viz.face(robot, v(0, -0.047, 0.178), 0.045);
    const rings = RINGS.map(({ r, wide }) => {
      const ring = viz.add(new Mesh(new RingGeometry(r - wide, r + wide, 72), new MeshBasicMaterial({ color: QUANTITY.goal, transparent: true, opacity: 0.3, depthWrite: false })));
      ring.position.z = 0.0095;
      return ring;
    });
    const gate = viz.zone('box', v(0.05, GATE - 0.015, 0.05), v(1.07, GATE_Y, 0.055));
    const pull = viz.arrow('force', { scale: SCALE }), speed = viz.arrow('velocity', { scale: 0.2, unit: 'm/s', digits: 1 });
    const rope = viz.line('signal', { width: 0.004 }), size = viz.line('signal', { width: 0.006 });
    const trail = viz.trail('velocity', { every: 0.06, beads: 44, size: 0.008 });
    const lapTag = viz.label('', 'goal'), ringTag = viz.label('');
    const gauge = hud.gauge({ label: 'Distance to the pole', unit: 'm', min: 0, max: 1, digits: 2, color: 'signal' });
    const pole = v(0, 0, LIFT), hook = v(0, 0, LIFT), force = v(0, 0, 0), at = v(0, 0, 0.1), middle = v(0, 0, 0.012), rim = v(0, 0, 0.012), start = v(0, 0, 0);
    const base = rng.pick([0.8, 0.9, 1]); // m/s, the speed of the first lap
    const need = ({ fast, ring }: Lap) => (MASS * (fast * base) ** 2) / RINGS[ring].r;
    // The first lap is for trying: there the pull can be changed on the way, and falling out costs nothing.
    let round = 0, now: Lap = { fast: 1, ring: 0 }, tried: Lap[] = [], misses = 0;
    let phase: 'try' | 'plan' | 'lap' | 'open' | 'free' | 'out' = 'try';
    let lap = 0, wait = 0.5, flown = false; // flown: it was let go, so the pull was right and only the gate is left
    // The last lap that was skated, and the first two that were held, for the lesson.
    const last = { v: base, F: controls.pull.value }, first = { v: base, F: 0 }, second = { v: base, F: 0 };

    /** Back to the start, at the bottom of the ring, ready to skate to the right. */
    const place = () => {
      x.pos = 0;
      y.pos = -RINGS[now.ring].r;
      x.vel = y.vel = 0;
      lap = 0;
      trail.clear();
      face.mood = 'calm';
      ringTag.text = `${(now.fast * base).toFixed(2)} m/s, ring ${RINGS[now.ring].r.toFixed(2)} m`;
      const slope = Math.PI / 4; // the radius is drawn up to the right, away from the start
      rim.set(Math.cos(slope), Math.sin(slope), 0).multiplyScalar(RINGS[now.ring].r).setZ(0.012);
    };
    /** Another lap of this round: one that was not tried, and that needs a clearly different pull. */
    const draw = () => {
      const before = need(now);
      const other = LAPS[round - 1].find((one) => !tried.includes(one) && Math.max(need(one) / before, before / need(one)) > APART)!;
      tried.push(other);
      now = other;
      phase = 'plan';
      place();
    };
    const next = () => {
      round++;
      tried = [];
      if (round <= LAPS.length) draw();
    };
    const leave = (why: string) => {
      viz.puff(robot.pos, undefined, { count: 14, spread: 0.8 });
      sfx('thud', 0.5);
      face.mood = 'dizzy';
      const missed = phase === 'lap';
      phase = 'out';
      wait = 1.2;
      if (missed && ++misses > MISSES) return fail(`${why} The pull goes with speed × speed, divided by the radius.`);
      tell(missed ? `${why} Now another lap.` : why);
    };
    place();

    return {
      round: () => round,
      phase: () => phase,
      moving: () => wait <= 0,
      need: () => need(now),
      step(dt) {
        const want = now.fast * base, { r: radius, wide } = RINGS[now.ring];
        controls.pull.enabled = round === 0 || phase === 'plan';
        controls.go.enabled = phase === 'plan' || phase === 'open';
        if (phase === 'plan') {
          x.vel = y.vel = 0;
          if (!controls.go.value) return;
          phase = 'lap';
          wait = 0;
          x.vel = want;
          sfx('whoosh', 0.4);
        }
        if (phase === 'out') {
          x.vel *= 0.985;
          y.vel *= 0.985;
          if ((wait -= dt) > 0 || misses > MISSES) return;
          wait = 0.4;
          if (round > 0 && !flown) return draw();
          phase = flown ? 'open' : 'try';
          return place();
        }
        if (wait > 0) {
          wait -= dt;
          x.vel = wait > 0 ? 0 : want; // off it goes
          y.vel = 0;
          return;
        }
        const px = x.pos, py = y.pos, r = Math.hypot(px, py), vx = x.vel, vy = y.vel;
        if (phase !== 'free') {
          const fast = Math.hypot(vx, vy);
          // The winch pulls along the rope and calms the in-and-out motion. The skates only keep the speed.
          const inward = controls.pull.value + ((1.6 * MASS * want) / radius) * ((px * vx + py * vy) / r), drive = (12 * (want - fast)) / fast;
          force.x = (-inward * px) / r;
          force.y = (-inward * py) / r;
          x.push(force.x + drive * vx);
          y.push(force.y + drive * vy);
          last.v = want;
          last.F = controls.pull.value;
        }
        trail.add(robot.pos, dt);
        if (round > LAPS.length) return;
        if (phase === 'open' && controls.go.value) {
          phase = 'free';
          flown = true;
          sfx('pop');
          face.mood = 'worried';
        }
        if (phase === 'free') {
          if (px > EDGE_X - 0.02 && Math.abs(py - GATE_Y) < GATE - 0.02) {
            viz.pop('Straight out!', robot.pos, 'goal');
            sfx('ding');
            face.mood = 'happy';
            round++;
          } else if (Math.abs(px) > EDGE_X - 0.02 || Math.abs(py) > EDGE_Y - 0.02) leave('Without the rope it goes straight on, and misses the gate. Once more.');
          return;
        }
        const inside = Math.abs(r - radius) < wide;
        if (phase === 'try') {
          if (Math.abs(px) > EDGE_X - 0.02 || Math.abs(py) > EDGE_Y - 0.02) return leave('Not enough pull: it slides out of the turn.');
          if (r < 0.13) return leave('Too much pull: it winds itself into the pole.');
        } else if (phase === 'lap' && !inside) {
          const { value } = controls.pull;
          return leave(`${value.toFixed(1)} N was too ${r > radius ? 'little' : 'much'}: this lap needed ${need(now).toFixed(1)} N.`);
        }
        lap = inside ? lap + ((px * vy - py * vx) / (r * r)) * dt : 0;
        face.mood = inside ? 'happy' : 'calm';
        if (phase === 'open') return;
        if (phase === 'lap' && round === LAPS.length && lap > Math.PI) {
          phase = 'open';
          viz.pop('Gate open!', robot.pos, 'goal');
          sfx('ding');
          return tell('The pull is right, and the gate is open. Let go at the right moment.');
        }
        if (lap < 2 * Math.PI) return;
        viz.pop('One lap!', robot.pos, 'goal');
        sfx('ding');
        const lesson = round === 0 ? first : second;
        if (round < 2) {
          lesson.v = want;
          lesson.F = controls.pull.value;
        }
        next();
        tell(round === 1 ? 'That pull held it. Now set the pull first, then let it skate.' : 'Held! Now another ring.');
      },
      progress: () => (round + (phase === 'free' || phase === 'out' ? 0 : Math.min(0.99, lap / (2 * Math.PI)))) / (LAPS.length + 1),
      live(n) {
        // The circle that the pull of the last lap makes. Without a pull it is endless: 200 m is as good as straight.
        const rope = phase === 'free' || round > LAPS.length ? 0 : last.F;
        n.m = MASS;
        n.v = last.v;
        n.r = rope > 0 ? (MASS * n.v ** 2) / rope : 200;
        n.F = (MASS * n.v ** 2) / n.r;
        n.pull = rope;
        n.ring = RINGS[now.ring].r;
        n.next = now.fast * base;
        n.plan = phase === 'plan' ? 1 : 0;
        n.open = phase === 'open' ? 1 : 0;
        n.v1 = first.v;
        n.F1 = first.F;
        n.v2 = second.v;
        n.F2 = second.F;
      },
      frame() {
        const { pos, vel } = robot, over = round > LAPS.length, held = phase !== 'free' && phase !== 'out' && !over, moving = held && wait <= 0 && phase !== 'plan';
        at.x = hook.x = pos.x;
        at.y = hook.y = pos.y;
        rope.visible = held;
        if (held) rope.set(pole, hook);
        pull.visible = moving;
        if (moving) pull.set(hook, force);
        if (phase === 'plan') speed.set(at, start.setX(now.fast * base)); // how fast it is going to be
        else speed.set(at, vel);
        gauge.set(Math.hypot(pos.x, pos.y));
        gate.visible = phase === 'open' || phase === 'free';
        for (let i = 0; i < rings.length; i++) rings[i].visible = !over && i === now.ring;
        size.visible = ringTag.visible = phase === 'plan';
        if (size.visible) size.set(middle, rim);
        ringTag.at(rim, 0.1);
        lapTag.visible = lap > 0.3 && (phase === 'try' || phase === 'lap');
        lapTag.number(Math.min(100, (lap / (2 * Math.PI)) * 100), '%').at(pos, 0.3);
      },
    };
  },
  *solution(s) {
    s.say('1 N bends the path too little: it slides out.');
    yield s.wait(2.4);
    s.say('In the first lap I may try until it stays in the ring.');
    yield s.set('pull', s.run.need(), 0.8);
    yield s.until(() => s.run.round() === 1, 25);
    for (const text of ['Twice as fast needs four times the pull of the first lap.', 'As slow as the first lap, on half the radius: twice its pull.', 'The same speed on a middle ring: somewhere in between.']) {
      const before = s.run.round();
      s.say(text);
      yield s.wait(0.8);
      yield s.set('pull', s.run.need(), 1);
      yield s.wait(0.6);
      yield s.tap('go');
      yield s.until(() => s.run.round() > before || s.run.phase() === 'open');
    }
    s.say('Without a pull it goes straight on. Let go when the blue arrow points at the gate.');
    const robot = s.sim.body('robot');
    yield s.until(() => robot.vel.x > 0.5 && Math.abs(robot.pos.y + ((1.05 - robot.pos.x) * robot.vel.y) / robot.vel.x - GATE_Y) < 0.03);
    yield s.tap('go');
    yield s.until(() => s.run.round() > LAPS.length);
  },
});
