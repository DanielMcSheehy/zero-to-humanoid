import { Mesh, MeshBasicMaterial, RingGeometry } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';

/** What the robot must do, one after the other, and how fast it skates (m/s). */
const TASKS = [
  { speed: 0.8, gate: false },
  { speed: 1.6, gate: false },
  { speed: 1.1, gate: true },
] as const;
const MASS = 2, RING = 0.5, WIDE = 0.07; // the ring to skate in, metres
const EDGE_X = 1.02, EDGE_Y = 0.72; // the snow around the ice
const GATE = 0.2; // half the width of the gate at the right end of the ice, in front
const SCALE = 0.035; // m per N
const LIFT = 0.14; // height of the rope

export default defineChallenge({
  hook: 'This skating robot cannot steer. All it has is a rope.',
  goal: 'Do one lap in the green ring, slow, then fast. Then send it out the gate.',
  why: 'A robot that turns fast needs grip to pull it inwards. Without enough grip it slides straight on.',
  hints: ['Too little pull: it slides out. Too much: it winds into the pole.', 'Twice as fast needs four times the pull. Try 2.5 N, then 10 N.', 'Let go when the blue arrow points at the gate, not when the robot is nearest to it.'],
  simplified: 'The rope is a straight pull towards the pole, the ice has no friction, and the skates keep the speed.',
  camera: { from: [0, -1.9, 2.1], look: [0, -0.04, 0] },
  mat: { size: [2.3, 1.65] },
  controls: {
    pull: { type: 'slider', label: 'Rope pull', min: 0, max: 15, step: 0.1, value: 1, unit: 'N', keys: ['ArrowLeft', 'ArrowRight'] },
    release: { type: 'tap', label: 'Let go', key: 'Space' },
  },
  mjcf: bench(`
    <default><geom contype="0" conaffinity="0"/></default>
    <worldbody>
      <geom type="box" size="1.02 .72 .004" pos="0 0 .004" rgba=".87 .93 .98 1"/>
      ${[-1, 1].map((s) => `<geom type="capsule" size=".035" fromto="-1.05 ${s * 0.76} .02 1.05 ${s * 0.76} .02" material="shell"/>`).join('')}
      <geom type="capsule" size=".035" fromto="-1.06 -.75 .02 -1.06 .75 .02" material="shell"/>
      <geom type="capsule" size=".035" fromto="1.06 ${-RING + GATE + 0.04} .02 1.06 .75 .02" material="shell"/>
      <geom type="cylinder" size=".016 .045" pos="1.06 ${-RING + GATE} .05" material="goal"/>
      <geom type="cylinder" size=".016 .045" pos="1.06 ${-RING - GATE} .05" material="goal"/>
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
  start({ sim, controls, viz, hud, tell, sfx }) {
    const robot = sim.body('robot'), x = sim.joint('x'), y = sim.joint('y');
    const face = viz.face(robot, v(0, -0.047, 0.178), 0.045);
    const ring = viz.add(new Mesh(new RingGeometry(RING - WIDE, RING + WIDE, 72), new MeshBasicMaterial({ color: QUANTITY.goal, transparent: true, opacity: 0.3, depthWrite: false })));
    ring.position.z = 0.0095;
    const gate = viz.zone('box', v(0.05, GATE - 0.015, 0.05), v(1.07, -RING, 0.055));
    const pull = viz.arrow('force', { scale: SCALE }), speed = viz.arrow('velocity', { scale: 0.2 });
    const rope = viz.line('signal', { width: 0.004 });
    const trail = viz.trail('velocity', { every: 0.06, beads: 44, size: 0.008 });
    const lapTag = viz.label('', 'goal');
    const gauge = hud.gauge({ label: 'Distance to the pole', unit: 'm', min: 0, max: 1, digits: 2, color: 'signal', goal: [RING - WIDE, RING + WIDE] });
    const pole = v(0, 0, LIFT), hook = v(0, 0, LIFT), force = v(0, 0, 0), at = v(0, 0, 0.1);
    let task = 0, lap = 0, held = true, wait = 0.5, out = false;
    const pulls = [0, 0]; // N, at the end of the slow and of the fast lap

    /** Back to the start, at the bottom of the ring and skating to the right. */
    const again = () => {
      x.pos = 0;
      y.pos = -RING;
      x.vel = y.vel = 0;
      lap = 0;
      held = true;
      out = false;
      wait = 0.7;
      trail.clear();
      face.mood = 'calm';
    };
    again();
    const crash = (why: string) => {
      viz.puff(robot.pos, undefined, { count: 14, spread: 0.8 });
      sfx('thud', 0.5);
      face.mood = 'dizzy';
      tell(why);
      out = true;
      wait = 0.8;
      x.vel = y.vel = 0;
    };

    return {
      task: () => task,
      ready: () => wait > 0 && !out,
      step(dt) {
        const done = task === TASKS.length;
        controls.release.enabled = !done && TASKS[task].gate && held && wait <= 0;
        if (wait > 0) {
          if ((wait -= dt) > 0) return;
          if (out) return again();
          x.vel = TASKS[Math.min(task, 2)].speed; // off it goes
          return;
        }
        const px = x.pos, py = y.pos, r = Math.hypot(px, py), vx = x.vel, vy = y.vel;
        if (held) {
          const { speed: want } = TASKS[Math.min(task, 2)], now = Math.hypot(vx, vy);
          // The winch pulls along the rope and calms the in-and-out motion. The skates only keep the speed.
          const inward = controls.pull.value + 4 * ((px * vx + py * vy) / r), drive = (12 * (want - now)) / now;
          force.x = (-inward * px) / r;
          force.y = (-inward * py) / r;
          x.push(force.x + drive * vx);
          y.push(force.y + drive * vy);
        }
        trail.add(robot.pos, dt);
        if (done) return;
        if (controls.release.value) {
          held = false;
          sfx('pop');
          face.mood = 'worried';
        }
        if (!held && px > EDGE_X - 0.02 && Math.abs(py + RING) < GATE - 0.02) {
          viz.pop('Straight out!', robot.pos, 'goal');
          sfx('ding');
          face.mood = 'happy';
          task++;
          return;
        }
        if (Math.abs(px) > EDGE_X - 0.02 || Math.abs(py) > EDGE_Y - 0.02) {
          return crash(held ? 'Not enough pull: it slides out of the turn.' : 'Without the rope it goes straight on, and misses the gate.');
        }
        if (held && r < 0.13) return crash('Too much pull: it winds itself into the pole.');
        if (!held || TASKS[task].gate) return;
        const inside = Math.abs(r - RING) < WIDE;
        lap = inside ? lap + ((px * vy - py * vx) / (r * r)) * dt : 0;
        face.mood = inside ? 'happy' : 'calm';
        if (lap < 2 * Math.PI) return;
        viz.pop('One lap!', robot.pos, 'goal');
        sfx('ding');
        lap = 0;
        pulls[task] = controls.pull.value;
        task++;
        tell(TASKS[task].gate ? 'Now find the ring again, and let go at the right moment.' : 'Twice as fast now. Is the pull still enough?');
      },
      progress: () => (task + Math.min(0.99, lap / (2 * Math.PI))) / TASKS.length,
      live(n) {
        const pull = held ? controls.pull.value : 0;
        n.m = MASS;
        n.v = TASKS[Math.min(task, 2)].speed;
        // The circle that this pull makes. Without a pull it is endless: 200 m is as good as straight.
        n.r = pull > 0 ? (MASS * n.v ** 2) / pull : 200;
        n.F = (MASS * n.v ** 2) / n.r;
        n.pull = pull;
        n.gate = task < TASKS.length && !TASKS[task].gate ? 0 : 1;
        n.slow = pulls[0];
        n.fast = pulls[1];
      },
      frame() {
        const { pos, vel } = robot;
        at.x = hook.x = pos.x;
        at.y = hook.y = pos.y;
        const moving = wait <= 0;
        rope.visible = held;
        if (held) rope.set(pole, hook);
        pull.visible = held && moving;
        if (pull.visible) pull.set(hook, force);
        speed.visible = moving;
        if (moving) speed.set(at, vel);
        gauge.set(Math.hypot(pos.x, pos.y));
        gate.visible = task < TASKS.length && TASKS[task].gate;
        ring.visible = task < TASKS.length;
        lapTag.visible = lap > 0.3;
        lapTag.number(Math.min(100, (lap / (2 * Math.PI)) * 100), '%').at(pos, 0.3);
      },
    };
  },
  *solution(s) {
    s.say('1 N bends the path too little: it slides out.');
    yield s.wait(2.4);
    s.say('2.5 N holds it in the ring.');
    yield s.set('pull', 2.6, 0.5);
    yield s.until(() => s.run.task() === 1, 25);
    s.say('Twice the speed needs four times the pull.');
    yield s.set('pull', 10.2, 0.25);
    yield s.until(() => s.run.task() === 2, 25);
    s.say('Slower again, so less pull.');
    yield s.set('pull', 4.8, 0.4);
    yield s.wait(4);
    s.say('Without a pull it goes straight on. Let go when the blue arrow points at the gate.');
    const robot = s.sim.body('robot');
    yield s.until(() => robot.vel.x > 0.5 && Math.abs(robot.pos.y + ((1.05 - robot.pos.x) * robot.vel.y) / robot.vel.x + RING) < 0.03);
    yield s.tap('release');
    yield s.until(() => s.run.task() === 3);
  },
});
