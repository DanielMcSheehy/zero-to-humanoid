import { Mesh, MeshBasicMaterial, TorusGeometry } from 'three';
import type { MeshStandardMaterial, Vector3 } from 'three';
import { bench, defineChallenge, heat, QUANTITY, v } from '@kit';
import type { ActuatorRef, Line } from '@kit';

/** Two winches on masts, WIDE metres left and right of the middle. */
const WIDE = 0.75, TOP = 1.25;
const LIMIT = 60; // N, the hardest a winch can pull
const PACE = 0.45; // m of rope per second
const START = Math.hypot(WIDE, TOP - 0.75 - 0.06);
const GOAL = 4, TIME = 10, HIGH = 2; // shots to take, seconds for each, and the one that is high up between the masts
const PIECES = 12; // a drawn rope
const lane = (i: number) => 0.12 + 0.09 * i; // the robots run one behind the other

const mast = (s: number) => `<geom class="ghost" type="cylinder" size=".022 ${TOP / 2}" pos="${s * (WIDE + 0.04)} .05 ${TOP / 2}" material="steel"/>
  <geom class="ghost" type="box" size=".1 .09 .02" pos="${s * (WIDE + 0.04)} .03 .02" material="graphite"/>
  <geom class="ghost" type="cylinder" size=".05 .035" pos="${s * WIDE} 0 ${TOP}" euler="90 0 0" material="brass"/>
  <site name="winch${s}" pos="${s * WIDE} 0 ${TOP}" group="4"/>`;
const player = (i: number, look: string) => `<body name="player${i}" mocap="true" pos="${0.45 * (i - 1)} ${lane(i)} 0">
  <geom class="ghost" type="capsule" size=".045" fromto="0 0 .05 0 0 .1" material="${look}"/><geom class="ghost" type="sphere" size=".042" pos="0 0 .185" material="shell"/></body>`;

export default defineChallenge({
  hook: 'This camera flies over the pitch, and has no motor on board.',
  goal: 'Film 4 tricks in time: hang the camera still in the green ball.',
  why: 'Only the light camera moves and the winches stay put, so a few ropes can cover a whole stadium.',
  hints: ['Each dark arc shows where one rope lets the camera go.', 'It hangs where the arcs cross. Turn one winch until its arc cuts the ball, then the other.', 'Do not follow the camera with your eyes, follow the arcs. The first trick has no clock.'],
  simplified: 'A stadium camera hangs on four ropes. Here two ropes move it in one plane, and the ropes do not touch anything.',
  camera: { from: [0, -2.75, 1.05], look: [0, 0, 0.66] },
  mat: { size: [2, 1], grid: 0.2 },
  controls: {
    left: { type: 'slider', label: 'Left rope', min: 0.4, max: 1.7, value: START, step: 0.01, unit: 'm', keys: ['KeyQ', 'KeyA'] },
    right: { type: 'slider', label: 'Right rope', min: 0.4, max: 1.7, value: START, step: 0.01, unit: 'm', keys: ['KeyE', 'KeyD'] },
  },
  // A winch is a servo on the length of its rope that can only pull: its force stays between -LIMIT and 0.
  mjcf: bench(`<default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>${mast(-1)}${mast(1)}
      <geom type="capsule" size=".014" fromto="0 -.16 0 0 -.16 .3" material="shell"/><geom type="capsule" size=".014" fromto="0 .16 0 0 .16 .3" material="shell"/>
      <geom type="capsule" size=".014" fromto="0 -.16 .3 0 .16 .3" material="shell"/>
      ${player(0, 'sky')}${player(1, 'rose')}${player(2, 'mint')}
      <body name="cam" pos="0 0 .75">
        <joint name="x" type="slide" axis="1 0 0" damping=".6"/><joint name="z" type="slide" axis="0 0 1" damping=".6"/>
        <geom type="sphere" size=".06" mass="1.9" material="shell"/>
        <geom class="ghost" type="cylinder" size=".03 .025" pos="0 0 -.06" mass=".05" material="graphite"/>
        <geom class="ghost" type="sphere" size=".012" pos="0 0 .062" mass=".05" material="brass"/>
        <site name="hook" pos="0 0 .06" group="4"/>
      </body></worldbody>
    <tendon><spatial name="left" rgba="0 0 0 0"><site site="winch-1"/><site site="hook"/></spatial>
      <spatial name="right" rgba="0 0 0 0"><site site="winch1"/><site site="hook"/></spatial></tendon>
    <actuator><position name="left" tendon="left" kp="6000" kv="220" forcerange="${-LIMIT} 0"/>
      <position name="right" tendon="right" kp="6000" kv="220" forcerange="${-LIMIT} 0"/></actuator>`),
  start({ sim, viz, hud, controls, rng, tell, sfx, hold }) {
    const cam = sim.body('cam'), hook = sim.site('hook');
    const winches = [sim.actuator('left'), sim.actuator('right')], ropes = [sim.tendon('left'), sim.tendon('right')];
    const ends = [v(-WIDE, 0, TOP), v(WIDE, 0, TOP)], paid = [START, START];
    winches[0].ctrl = winches[1].ctrl = START;
    const face = viz.face(cam, v(0, -0.055, 0.008), 0.042);
    const zone = viz.zone('ball', v(0.085, 0, 0), v(0, 0, 0)), clock = viz.label('', 'goal');
    const gauges = ['Left', 'Right'].map((side) => hud.gauge({ label: `${side} rope pulls`, unit: 'N', min: 0, max: LIMIT, color: 'force' }));
    const players = [0, 1, 2].map((i) => sim.body(`player${i}`)), faces = players.map((body) => viz.face(body, v(0, -0.04, 0.185), 0.03));
    const lines = ends.map(() => Array.from({ length: PIECES }, () => viz.line('signal', { width: 0.005 })));
    // One rope alone: the camera may be anywhere on its arc.
    const arcs = ends.map((end, i) => {
      const arc = viz.add(new Mesh(new TorusGeometry(1, 0.004, 8, 80, Math.PI / 2).rotateX(Math.PI / 2).rotateY(i === 0 ? Math.PI / 2 : Math.PI), new MeshBasicMaterial({ color: QUANTITY.signal, transparent: true, opacity: 0.75 })));
      arc.position.copy(end);
      return arc;
    });
    const a = v(0, 0, 0), b = v(0, 0, 0), there = hold(0.8, { again: true }), spot = v(0, 0, 0);
    let shot = 0, tries = -1, left = Infinity, side = rng.next() < 0.5 ? -1 : 1, slackFor = 0, fullFor = 0;
    let low = 0, high = 0; // the hardest pull of a winch at the low shots, and at the high one
    const flat = [0, 0]; // degrees from level of both ropes at the high shot
    /** The next trick: where the ropes must meet. Always on the other side of the pitch, or high up in the middle. */
    const place = () => {
      side = -side;
      tries++;
      if (shot === HIGH) zone.pos.set(side * rng.range(0.05, 0.15), 0, rng.range(1.05, 1.09));
      else zone.pos.set(side * rng.range(0.28, 0.45), 0, rng.range(0.4, 0.62));
      left = shot === 0 ? Infinity : TIME;
    };
    place();
    /** The hanging shape of a rope, a parabola: deeper the more rope is left over. */
    const drawRope = (pieces: Line[], from: Vector3, rope: number, straight: number, winch: ActuatorRef) => {
      const sag = Math.sqrt(Math.max(0, 0.375 * straight * (rope - straight - 0.004)));
      const colour = heat(Math.min(1, -winch.force / LIMIT));
      b.copy(from);
      for (let k = 0; k < PIECES; k++) {
        a.copy(b);
        const s = (k + 1) / PIECES;
        b.lerpVectors(from, hook.pos, s);
        b.z = Math.max(0.006, b.z - 4 * sag * s * (1 - s)); // the rest lies on the grass
        pieces[k].set(a, b);
        (pieces[k].object.material as MeshStandardMaterial).color.setHex(colour);
        (pieces[k].object.material as MeshStandardMaterial).emissive.setHex(colour);
      }
    };
    return {
      shot: () => shot,
      spot: () => zone.pos,
      step(dt) {
        for (let i = 0; i < 2; i++) {
          const want = (i === 0 ? controls.left : controls.right).value;
          paid[i] += Math.max(-PACE * dt, Math.min(PACE * dt, want - paid[i]));
          winches[i].ctrl = paid[i];
        }
        const slack = winches[0].force > -0.3 ? 'left' : winches[1].force > -0.3 ? 'right' : '';
        slackFor = slack ? slackFor + dt : 0;
        if (slackFor > 1.2) {
          tell(`The ${slack} rope is slack. A rope can only pull, never push.`);
          slackFor = -5;
        }
        const full = Math.min(winches[0].force, winches[1].force) < -0.97 * LIMIT;
        fullFor = full ? fullFor + dt : 0;
        if (fullFor > 1) {
          tell('Winch at its limit: nearly flat ropes pull sideways, hardly up.');
          fullFor = -5;
        }
        for (let i = 0; i < 3; i++) { // the one whose turn it is runs to its place, and jumps there
          const { pos } = players[i], mine = shot < GOAL && i === tries % 3, to = zone.pos.x, gap = mine ? to - pos.x : 0;
          players[i].place(spot.set(pos.x + Math.max(-1.2 * dt, Math.min(1.2 * dt, gap)), lane(i), mine && Math.abs(gap) < 0.01 ? 0.08 * Math.abs(Math.sin(5 * sim.time)) : 0));
        }
        if (shot === GOAL) return;
        const still = there(zone.contains(hook.pos) && cam.vel.length() < 0.06);
        zone.fill = still;
        left -= dt;
        if (left <= 0) {
          sfx('thud', 0.5);
          shot--;
          place();
          tell('Too late, and one shot is lost. First one arc through the ball, then the other.');
          return;
        }
        if (still < 1) return;
        viz.pop('Click!', cam.pos, 'goal');
        sfx('ding');
        const pull = Math.max(-winches[0].force, -winches[1].force);
        if (shot === HIGH) {
          high = pull;
          for (let i = 0; i < 2; i++) flat[i] = (Math.asin((TOP - hook.pos.z) / ropes[i].length) * 180) / Math.PI;
        } else low = Math.max(low, pull);
        shot++;
        if (shot === GOAL) return;
        place();
        tell(shot === 1 ? `From now on you have ${TIME} seconds for each trick.` : shot === HIGH ? 'Now up high. Watch how hard the ropes must pull.' : 'And low down once more.');
      },
      progress: () => shot / GOAL,
      live(n) {
        n.F1 = -winches[0].force;
        n.F2 = -winches[1].force;
        n.slack = Math.min(n.F1, n.F2) < 0.3 ? 1 : 0;
        n.low = low;
        n.high = high;
        n.a1 = flat[0];
        n.a2 = flat[1];
      },
      frame() {
        for (let i = 0; i < 2; i++) {
          drawRope(lines[i], ends[i], paid[i], ropes[i].length, winches[i]);
          gauges[i].set(-winches[i].force);
          arcs[i].scale.setScalar(paid[i]);
        }
        zone.visible = shot < GOAL;
        clock.visible = shot < GOAL && left < Infinity;
        clock.color = left < 3 ? 'danger' : 'goal';
        clock.number(Math.ceil(left), 's').at(zone.pos, 0.13);
        for (let i = 0; i < faces.length; i++) faces[i].mood = shot === GOAL || (i === tries % 3) ? 'happy' : 'calm';
        face.mood = slackFor > 0.3 || fullFor > 0.3 ? 'worried' : shot === GOAL ? 'happy' : 'calm';
      },
    };
  },
  *solution(s) {
    const says = ['Left rope: its arc goes through the ball. Then the right one.', 'Again: one arc, then the other.', 'High up both ropes are short and flat, so they pull hard.', 'And down again. Low ropes have an easy life.'];
    for (let i = 0; i < GOAL; i++) {
      s.say(says[i]);
      const { x, z } = s.run.spot(), up = TOP - z;
      yield s.set('left', Math.hypot(x + WIDE, up), 1);
      yield s.wait(0.3);
      yield s.set('right', Math.hypot(WIDE - x, up), 1);
      yield s.until(() => s.run.shot() > i);
    }
  },
});
