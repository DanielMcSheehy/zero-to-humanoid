import { CylinderGeometry, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { bench, defineChallenge } from '@kit';
import { MATERIALS } from '../../viz/palette.ts';
import { elbow, GHOST, minus, pin, rod, v, ZERO } from './l3a-linkages-rods.ts';
import type { P2 } from './l3a-linkages-rods.ts';

const BAR = 0.4; // m, the two long bars
const POST = { x: -0.42, z: 0.2 }; // the only fixed pin
const CENTRE = { x: 0.17, z: 0.38 }; // of the big star
const SHORT = 0.22; // m, the short bars at the start
const PAD = 0.041; // m, how far the hand can go from the middle of its pad
const TREMBLE = 0.0058; // m at the end of the hand's spring: about SHAKE is left at the yellow end
const SHAKE = 0.004, PACE = 0.25; // m that the hand trembles, and its top speed in m/s
/** Outer points, and how close the pen has to stay to each point of the star, in m. The big star needs reach, the tiny one a calm pen. */
const STARS = [{ name: 'Big', r: 0.138, near: 0.026 }, { name: 'Tiny', r: 0.056, near: 0.009 }, { name: 'Middle', r: 0.092, near: 0.0135 }] as const;
const STAY = 0.35; // seconds at a point

const POINTS = STARS.map(({ r }) => Array.from({ length: 11 }, (_, i): P2 => {
  const a = (i * Math.PI) / 5, far = i % 2 ? 0.44 * r : r;
  return { x: CENTRE.x + far * Math.sin(a), z: CENTRE.z + far * Math.cos(a) };
}));
/** The middle of the hand's pad: on the line from the fixed pin to the star, nearer when the short bars are short. */
function along(short: number): P2 { return { x: POST.x + ((CENTRE.x - POST.x) * short) / BAR, z: POST.z + ((CENTRE.z - POST.z) * short) / BAR }; }

const E = elbow(CENTRE, POST, BAR, BAR); // the top joint
const times = (a: P2, k: number): P2 => ({ x: a.x * k, z: a.z * k });
const UP = times(minus(E, POST), 1 / BAR), OUT = times(minus(CENTRE, E), 1 / BAR); // ways along the two long bars
const HAND = along(SHORT); // the middle of the pad
/** No joint opens or closes further than this: from one straight line, the bars could snap to the wrong side. */
const LIMIT = 'range="-68 68" solreflimit=".004 1"';
const CORNERS = [[-1, 1], [1, 1], [1, -1], [-1, -1]] as const;
const axis = (a: P2) => `${a.x} 0 ${a.z}`;

export default defineChallenge({
  hook: 'Move a little, draw a lot. But your shaking hand is copied too.',
  goal: 'Lead the yellow end to draw each star. The short bars set the scale.',
  why: 'Engravers and sign makers scale drawings like this. Surgical robots shrink hand moves with computers.',
  hints: ['The green dot is the next point for the pen. Your hand is on the yellow knob.', 'Hand at the edge of its pad? Shorter bars make the pen go further.', 'Pen shakes too much? Longer bars make every move smaller, the shaking too.'],
  simplified: 'The bars are balanced, so they do not sag. The hand is a spring that trembles by 4 mm.',
  camera: { from: [-0.07, -1.1, 0.55], look: [-0.07, 0, 0.33] },
  mat: { size: [1.1, 0.5] },
  controls: {
    little: { type: 'handle', label: 'Small end', at: [HAND.x, -0.05, HAND.z], x: [-0.34, 0.02], z: [0.18, 0.37] },
    short: { type: 'slider', label: 'Short bars', min: 10, max: 24, value: 100 * SHORT, step: 1, unit: 'cm', keys: ['KeyA', 'KeyD'] },
  },
  // The joints of the short bars slide along the other bars while they are set, like pins that go into other holes.
  mjcf: bench(`${GHOST}
    <worldbody>
      <geom type="box" size=".45 .01 .2" pos="-.09 .06 .37" material="shell"/>
      <geom type="box" size=".46 .06 .012" pos="-.09 .08 .012" material="iron"/>
      <geom type="box" size=".02 .015 .09" pos="-.42 .085 .1" material="iron"/><geom type="box" size=".02 .015 .09" pos=".24 .085 .1" material="iron"/>
      <body name="robot" pos="${POST.x} .02 ${POST.z}">
        <geom type="cylinder" size=".03 .04" euler="90 0 0" material="graphite"/>
        <geom type="box" size=".055 .035 .045" pos="0 0 -.085" material="sky"/>
      </body>
      <body name="arm" pos="${POST.x} 0 ${POST.z}" gravcomp="1">
        <joint axis="0 1 0" damping=".02" armature=".002"/>
        ${rod(ZERO, minus(E, POST), 0.012, 'steel', 0.1)}${pin(ZERO, 0, 0.04, 'graphite', 0.018)}
        <body name="fore" pos="${axis(minus(E, POST))}" gravcomp="1">
          <joint axis="0 1 0" ${LIMIT} damping=".02" armature=".001"/>
          ${rod(ZERO, minus(CENTRE, E), -0.012, 'steel', 0.1)}${pin(ZERO, 0, 0.03)}
          ${pin(minus(CENTRE, E), 0.01, 0.035, 'graphite', 0.013)}
          <site name="big" pos="${axis(minus(CENTRE, E))}"/>
        </body>
        <body name="link" pos="${axis(times(UP, SHORT))}" gravcomp="1">
          <joint name="on_arm" type="slide" axis="${axis(UP)}" armature=".05"/><joint axis="0 1 0" ${LIMIT} damping=".02" armature=".001"/>
          ${pin(ZERO, 0, 0.03)}
          <body name="tracer" pos="${axis(times(OUT, SHORT))}" gravcomp="1">
            <joint name="on_link" type="slide" axis="${axis(OUT)}" armature=".05"/><joint axis="0 1 0" ${LIMIT} damping=".02" armature=".001"/>
            ${pin(ZERO, 0.01, 0.035, 'graphite', 0.013)}
            <geom type="sphere" size=".012" mass=".08" group="3"/><site name="small"/>
          </body>
        </body>
      </body>
    </worldbody>
    <equality><connect name="corner" body1="tracer" body2="fore" anchor="${axis(times(UP, BAR - SHORT))}" solref=".004 1"/></equality>
    <actuator>
      <position name="on_arm" joint="on_arm" kp="3000" dampratio="1"/>
      <position name="on_link" joint="on_link" kp="3000" dampratio="1"/>
    </actuator>`),

  start({ sim, controls, viz, tell, sfx }) {
    const bodies = [sim.body('tracer'), sim.body('fore')], tips = [sim.site('small'), sim.site('big')], link = sim.body('link');
    const onArm = sim.joint('on_arm'), onLink = sim.joint('on_link'), servoArm = sim.actuator('on_arm'), servoLink = sim.actuator('on_link');
    const { eq_data } = sim.model, corner = sim.equality('corner').address;
    const face = viz.face(sim.body('robot'), v(0, -0.037, -0.085), 0.038);
    // The short bars get longer and shorter, so they are drawn here and not by the model.
    const brass = new MeshStandardMaterial(MATERIALS.brass), graphite = new MeshStandardMaterial(MATERIALS.graphite);
    const bar = () => Object.assign(viz.add(new Mesh(new CylinderGeometry(0.011, 0.011, 1, 16), brass)), { castShadow: true });
    const bars = [bar(), bar()], cap = viz.add(new Mesh(new CylinderGeometry(0.015, 0.015, 0.06, 20), graphite));
    const UPRIGHT = new Vector3(0, 1, 0), way = v(0, 0, 0), end = v(0, 0, 0), a = v(0, 0, 0), b = v(0, 0, 0);
    const lay = (mesh: Mesh, from: Vector3, to: Vector3, y: number) => {
      way.copy(to).sub(from);
      mesh.scale.y = way.length();
      mesh.quaternion.setFromUnitVectors(UPRIGHT, way.normalize());
      mesh.position.copy(from).add(to).multiplyScalar(0.5).y = y;
    };
    const plan = POINTS[0].slice(1).map(() => viz.line('signal', { width: 0.0022, shadow: false })), done = POINTS[0].slice(1).map(() => viz.line('goal', { width: 0.0045, shadow: false }));
    const edge = [0, 1, 2, 3].map(() => viz.line('player', { width: 0.0025, shadow: false }));
    const rings = STARS.map(({ near }) => viz.zone('ball', v(near, 0, 0), v(0, 0, 0)));
    const trails = [viz.trail('velocity', { beads: 30, every: 0.03, size: 0.003 }), viz.trail('velocity', { beads: 60, every: 0.02, size: 0.0045 })];
    const force = v(0, 0, 0), pull = v(HAND.x, 0, HAND.z), pad = v(HAND.x, 0, HAND.z), knob = controls.little.value;
    const from = [tips[0].pos.clone(), tips[1].pos.clone()], used = [SHORT, SHORT, SHORT]; // both ends at the last point; short bars at the end of each star
    let star = 0, at = 0, stay = 0, late = 0, quiet = 0;

    const short = () => SHORT + onArm.pos;
    /** Shows the star, the lines already drawn and the next point. */
    const show = () => {
      const points = POINTS[Math.min(star, STARS.length - 1)];
      for (let i = 0; i < plan.length; i++) {
        const p = points[i], q = points[i + 1];
        plan[i].set(a.set(p.x, 0.045, p.z), b.set(q.x, 0.045, q.z));
        done[i].set(a.setY(0.035), b.setY(0.035));
        done[i].visible = star === STARS.length || i < at - 1;
      }
      rings.forEach((ring, i) => {
        ring.visible = i === star;
        if (i === star) ring.pos.set(points[at].x, 0, points[at].z);
      });
    };
    show();

    return {
      star: () => star,
      /** Where the hand has to be to bring the pen to the next point, with these bars. */
      hand: () => {
        const p = POINTS[Math.min(star, STARS.length - 1)][at], k = short() / BAR;
        return { x: POST.x + (p.x - POST.x) * k, z: POST.z + (p.z - POST.z) * k };
      },
      at: () => at,
      step(dt) {
        const goal = controls.short.value / 100 - SHORT, more = 0.12 * dt;
        servoArm.ctrl += Math.max(-more, Math.min(more, goal - servoArm.ctrl));
        servoLink.ctrl = servoArm.ctrl;
        // The fourth joint moves along both of its bars as the other two do, so the short bars stay parallel to the long ones.
        const s1 = SHORT + onArm.pos, s2 = SHORT + onLink.pos;
        eq_data[corner] = UP.x * (BAR - s1);
        eq_data[corner + 2] = UP.z * (BAR - s1);
        eq_data[corner + 3] = OUT.x * s2;
        eq_data[corner + 5] = OUT.z * s2;

        // The pad moves with the bars, and takes the hand along. The hand cannot leave it.
        const k = short() / BAR, x = POST.x + (CENTRE.x - POST.x) * k, z = POST.z + (CENTRE.z - POST.z) * k;
        pull.x += x - pad.x;
        pull.z += z - pad.z;
        knob.x = x + Math.max(-PAD, Math.min(PAD, knob.x - pad.x));
        knob.z = z + Math.max(-PAD, Math.min(PAD, knob.z - pad.z));
        pad.set(x, 0, z);

        // The hand is a trembling spring that follows the knob, no faster than PACE.
        const dx = knob.x - pull.x, dz = knob.z - pull.z, part = Math.min(1, (PACE * dt) / (Math.hypot(dx, dz) || 1)), t = sim.time;
        pull.x += dx * part;
        pull.z += dz * part;
        const tip = tips[0];
        force.x = 1200 * (pull.x + TREMBLE * (0.6 * Math.sin(33 * t) + 0.4 * Math.sin(47 * t + 1)) - tip.pos.x) - 46 * tip.vel.x;
        force.z = 1200 * (pull.z + TREMBLE * (0.6 * Math.cos(33 * t) + 0.4 * Math.sin(53 * t + 2)) - tip.pos.z) - 46 * tip.vel.z;
        bodies[0].push(force, tip.pos);
        trails[0].add(tips[0].pos, dt);
        trails[1].add(tips[1].pos, dt);
        if (star === STARS.length) return;

        const next = POINTS[star][at], off = Math.hypot(tips[1].pos.x - next.x, tips[1].pos.z - next.z), { near } = STARS[star];
        stay = off < near ? stay + dt : 0;
        late += dt;
        quiet -= dt;
        // Say what is seen after a while without a point: no reach, or a pen that jumps around the point.
        if (late > 3 && quiet <= 0) {
          const edgy = Math.abs(knob.x - x) > PAD - 0.002 || Math.abs(knob.z - z) > PAD - 0.002;
          if (edgy && off > near) {
            quiet = 7;
            tell('Your hand is at the edge of its pad, and the pen is not there yet.');
          } else if (off < 2.5 * near && SHAKE / k > 0.75 * near) {
            quiet = 7;
            tell(`Your hand shakes ${(1000 * SHAKE).toFixed(0)} mm, the pen ${Math.round((1000 * SHAKE) / k)} mm. Too much for this star.`);
          }
        }
        if (stay < STAY) return;
        stay = late = 0;
        at++;
        for (let end = 0; end < 2; end++) from[end].copy(tips[end].pos);
        sfx('tap', 0.6);
        if (at === POINTS[star].length) {
          used[star] = short();
          sfx('ding');
          viz.pop(`${STARS[star].name} star!`, tips[1].pos, 'goal');
          at = 0;
          star++;
          if (star < STARS.length) tell(star === 1 ? 'Now a tiny star. The pen must hardly shake.' : 'Now one between them.');
        }
        show();
      },
      progress: () => star === STARS.length ? 1 : (star + (0.98 * at) / 11) / STARS.length,
      live(n) {
        n.L = BAR;
        n.s = short();
        n.d = from[0].distanceTo(tips[0].pos);
        n.D = (n.L / n.s) * n.d;
        n.shake = SHAKE;
        n.big = used[0];
        n.tiny = used[1];
      },
      frame() {
        for (let i = 0; i < 4; i++) {
          const [x, z] = CORNERS[i], [x2, z2] = CORNERS[(i + 1) % 4];
          edge[i].set(a.set(pad.x + x * PAD, 0.045, pad.z + z * PAD), b.set(pad.x + x2 * PAD, 0.045, pad.z + z2 * PAD));
        }
        // Short bars and the pin of the fourth joint, which the model only knows as a constraint.
        const small = tips[0].pos;
        end.set(OUT.x * short(), 0, OUT.z * short()).applyQuaternion(bodies[1].quat).add(bodies[1].pos);
        lay(bars[0], link.pos, small, -0.012);
        lay(bars[1], small, end, 0.012);
        cap.position.copy(end).y = 0;
        face.mood = star === STARS.length ? 'happy' : late > 3 ? 'worried' : 'calm';
      },
    };
  },

  *solution(s) {
    const plan = [[11, 'The star is far wider than my pad. Short bars: the pen goes further.'], [22, 'Now the shaking is too big. Long bars shrink every move.'], [15, 'Enough reach, and still calm enough.']] as const;
    for (const [i, [bars, why]] of plan.entries()) {
      s.say(why);
      yield s.set('short', bars, 1);
      yield s.wait(0.6);
      for (let n = 0; n < 11; n++) {
        const { x, z } = s.run.hand();
        yield s.set('little', [x, 0, z], 0.4);
        yield s.until(() => s.run.star() > i || s.run.at() > n);
      }
      yield s.wait(0.6);
    }
  },
});
