import { Mesh, MeshBasicMaterial, RingGeometry } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';

/** The tasks: from which speed to which (times the first speed), on a ring that goes from one radius to another (m), in how many laps. */
const TASKS = [
  { fast: [1, 1], ring: [0.5, 0.5], laps: 1, say: '' },
  { fast: [1, 2], ring: [0.5, 0.5], laps: 2, say: 'It speeds up now. Pull along with it!' },
  { fast: [1.2, 1.2], ring: [0.58, 0.29], laps: 2, say: 'The same speed all the time, but the ring gets smaller.' },
] as const;
const MASS = 2, WIDE = 0.16; // kg, and half the width of the ring for each metre of its radius
const EDGE_X = 1.02, EDGE_Y = 0.72; // the snow around the ice
const GATE = 0.24, GATE_Y = -0.45; // half the width of the gate at the right end of the ice, in front
const LAST = { fast: 1, ring: 0.45 }; // the circle to leave from
const SCALE = 0.035; // m per N
const LIFT = 0.14; // height of the rope
const HELP = 1.6; // seconds that the robot helps after a start

export default defineChallenge({
  hook: 'This skating robot cannot steer. All it has is a rope.',
  goal: 'Keep it in the green ring with the rope. At the end, let it out of the gate.',
  why: 'A robot that turns fast needs grip to pull it inwards. Without enough grip it slides straight on.',
  hints: ['Drifting out? Pull more. Drifting in? Pull less.', 'A little faster needs a lot more pull: twice the speed takes four times as much.', 'Let go when the blue arrow points at the gate, not when the robot is nearest to it.'],
  simplified: 'The rope pulls straight to the pole, the ice has no friction, and the skates set the speed. After each start the robot helps for a moment.',
  camera: { from: [0, -1.9, 2.1], look: [0, -0.04, 0] },
  mat: { size: [2.3, 1.65] },
  controls: {
    pull: { type: 'slider', label: 'Rope pull', min: 0.5, max: 18, step: 0.1, value: 1, unit: 'N', keys: ['ArrowLeft', 'ArrowRight'] },
    release: { type: 'tap', label: 'Let go', key: 'Space' },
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
  start({ sim, controls, viz, hud, rng, tell, sfx }) {
    const robot = sim.body('robot'), x = sim.joint('x'), y = sim.joint('y');
    const face = viz.face(robot, v(0, -0.047, 0.178), 0.045);
    const ring = viz.add(new Mesh(new RingGeometry(1 - WIDE, 1 + WIDE, 72), new MeshBasicMaterial({ color: QUANTITY.goal, transparent: true, opacity: 0.3, depthWrite: false })));
    ring.position.z = 0.0095;
    const gate = viz.zone('box', v(0.05, GATE - 0.015, 0.05), v(1.07, GATE_Y, 0.055));
    const pull = viz.arrow('force', { scale: SCALE }), speed = viz.arrow('velocity', { scale: 0.2, unit: 'm/s', digits: 1 });
    const rope = viz.line('signal', { width: 0.004 });
    const trail = viz.trail('velocity', { every: 0.06, beads: 44, size: 0.008 });
    const lapTag = viz.label('', 'goal');
    const gauge = hud.gauge({ label: 'Distance to the pole', unit: 'm', min: 0, max: 1, digits: 2, color: 'signal' });
    const pole = v(0, 0, LIFT), hook = v(0, 0, LIFT), force = v(0, 0, 0), at = v(0, 0, 0.1);
    const base = rng.pick([0.75, 0.8, 0.85]); // m/s, the first speed
    // `done` counts the radians skated inside the ring. Speed and ring follow it, so they wait for a robot that has left the ring.
    let task = 0, done = 0, wait = 0.5, held = true, out = false, want = base, radius = 0.5, since = 0; // since: seconds after a start
    const slow = { v: 0, F: 0 }, fast = { v: 0, F: 0 }; // while it sped up, for the lesson
    const last = { v: base, F: controls.pull.value };

    const plan = () => {
      const { fast: [a, b], ring: [c, d], laps } = TASKS[Math.min(task, TASKS.length - 1)], k = Math.min(1, done / (laps * 2 * Math.PI));
      want = base * (task < TASKS.length ? a + (b - a) * k : LAST.fast);
      radius = task < TASKS.length ? c + (d - c) * k : LAST.ring;
    };
    /** Back to the bottom of the ring, ready to skate to the right. What was skated of a task counts half. */
    const again = () => {
      done *= 0.5;
      plan();
      x.pos = 0;
      y.pos = -radius;
      x.vel = y.vel = 0;
      held = true;
      out = false;
      wait = 0.8;
      since = 0;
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
    };

    return {
      task: () => task,
      /** The pull that holds the ring right now, for the solution. */
      need: () => (MASS * want * want) / radius,
      step(dt) {
        const over = task > TASKS.length;
        controls.release.enabled = task === TASKS.length && held && wait <= 0;
        if (wait > 0) {
          x.vel = out ? x.vel * 0.985 : 0;
          y.vel = out ? y.vel * 0.985 : 0;
          if ((wait -= dt) > 0) return;
          if (out) return again();
          x.vel = want; // off it goes
          return;
        }
        const px = x.pos, py = y.pos, r = Math.hypot(px, py), vx = x.vel, vy = y.vel;
        if (held) {
          const now = Math.hypot(vx, vy);
          // Just after a start the pull goes from the right one to the player's, so that there is time to set it.
          since += dt;
          const right = (MASS * want * want) / radius, pulling = right + (controls.pull.value - right) * Math.min(1, since / HELP);
          // The winch pulls along the rope and calms the in-and-out motion. The skates only set the speed.
          const inward = pulling + ((1.6 * MASS * want) / radius) * ((px * vx + py * vy) / r), drive = (12 * (want - now)) / now;
          force.x = (-inward * px) / r;
          force.y = (-inward * py) / r;
          x.push(force.x + drive * vx);
          y.push(force.y + drive * vy);
          last.v = want;
          last.F = pulling;
        }
        trail.add(robot.pos, dt);
        if (over) return;
        if (held && controls.release.value) {
          held = false;
          sfx('pop');
          face.mood = 'worried';
        }
        if (!held && px > EDGE_X - 0.02 && Math.abs(py - GATE_Y) < GATE - 0.02) {
          viz.pop('Straight out!', robot.pos, 'goal');
          sfx('ding');
          face.mood = 'happy';
          task++;
          return;
        }
        if (Math.abs(px) > EDGE_X - 0.02 || Math.abs(py) > EDGE_Y - 0.02) return crash(held ? 'Not enough pull: it slides out of the turn.' : 'Without the rope it goes straight on, and misses the gate. Once more.');
        if (held && r < 0.13) return crash('Too much pull: it winds itself into the pole.');
        const inside = Math.abs(r - radius) < WIDE * radius;
        if (held) face.mood = inside ? 'happy' : 'worried';
        if (!held || task === TASKS.length || !inside) return;
        done += ((px * vy - py * vx) / (r * r)) * dt;
        plan();
        const { laps } = TASKS[task], k = done / (laps * 2 * Math.PI);
        if (task === 1 && k > 0.08) {
          const now = slow.F === 0 ? slow : fast;
          now.v = want;
          now.F = controls.pull.value;
        }
        if (k < 1) return;
        viz.pop('Held!', robot.pos, 'goal');
        sfx('ding');
        done = 0;
        task++;
        plan();
        tell(task < TASKS.length ? TASKS[task].say : 'The gate is open. Hold the ring, and let go at the right moment.');
      },
      progress: () => (Math.min(task, TASKS.length) + Number(task > TASKS.length) + (task < TASKS.length ? Math.min(0.99, done / (TASKS[task].laps * 2 * Math.PI)) : 0)) / (TASKS.length + 1),
      live(n) {
        // The circle that this pull makes. Without the rope there is none, so the last numbers stay.
        n.m = MASS;
        n.v = last.v;
        n.F = last.F;
        n.r = (MASS * n.v ** 2) / n.F;
        n.free = held ? 0 : 1;
        n.ring = radius;
        n.open = task === TASKS.length ? 1 : 0;
        n.v1 = slow.v;
        n.F1 = slow.F;
        n.v2 = fast.v;
        n.F2 = fast.F;
      },
      frame() {
        const { pos, vel } = robot, moving = wait <= 0;
        at.x = hook.x = pos.x;
        at.y = hook.y = pos.y;
        rope.visible = held;
        if (held) rope.set(pole, hook);
        pull.visible = held && moving;
        if (pull.visible) pull.set(hook, force);
        speed.set(at, vel);
        gauge.set(Math.hypot(pos.x, pos.y));
        gate.visible = task === TASKS.length;
        ring.visible = task <= TASKS.length;
        ring.scale.set(radius, radius, 1);
        lapTag.visible = task < TASKS.length && done > 0.3;
        if (lapTag.visible) lapTag.number(Math.min(100, (done / (TASKS[task].laps * 2 * Math.PI)) * 100), '%').at(pos, 0.3);
      },
    };
  },
  *solution(s) {
    s.say('1 N bends the path too little: it slides out.');
    yield s.wait(2.4);
    for (const [task, text] of ['More pull holds it in the ring.', 'Faster and faster: the pull must grow much more than the speed.', 'A smaller ring is a sharper turn. That takes more pull, too.', 'Now the last circle.'].entries()) {
      s.say(text);
      while (s.run.task() === task && task < 3) yield s.set('pull', s.run.need(), 0.1);
    }
    yield s.set('pull', s.run.need(), 0.3);
    yield s.wait(3);
    s.say('Without a pull it goes straight on. Let go when the blue arrow points at the gate.');
    const robot = s.sim.body('robot');
    yield s.until(() => robot.vel.x > 0.5 && Math.abs(robot.pos.y + ((1.05 - robot.pos.x) * robot.vel.y) / robot.vel.x - GATE_Y) < 0.03);
    yield s.tap('release');
    yield s.until(() => s.run.task() > 3);
  },
});
