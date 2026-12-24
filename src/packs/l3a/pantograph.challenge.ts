import { CylinderGeometry, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { bench, defineChallenge } from '@kit';
import { MATERIALS } from '../../viz/palette.ts';
import { elbow, GHOST, minus, pin, rod, v, ZERO } from './l3a-linkages-rods.ts';
import type { P2 } from './l3a-linkages-rods.ts';

const BAR = 0.4; // m, the two long bars
const POST = { x: -0.42, z: 0.2 }; // the only fixed pin
const CENTRE = { x: 0.17, z: 0.38 }; // of the big star
const SHORT = 0.22; // m, the short bars at the start
/** What the cards ask for: heights of the small and of the big star in cm. */
const SIZES = [[5, 10], [6, 12], [6, 15], [5, 15], [6, 18], [5, 20], [6, 24]] as const;
const STARS = 3, FITS = 0.065; // how many, and how far off a copy may be
const EDGE = 0.4, GO = 0.6, LOOK = 2; // seconds for an edge, to the first point, and to compare

/** A star that is 1 high, around the middle of its height. */
const STAR: readonly P2[] = Array.from({ length: 11 }, (_, i) => {
  const r = (i % 2 ? 0.44 : 1) / 1.809, a = (i * Math.PI) / 5;
  return { x: r * Math.sin(a), z: r * Math.cos(a) - 0.0528 };
});
const WIDE = 1.902 / 1.809; // its width
const CORNERS = [[-WIDE, 1], [WIDE, 1], [WIDE, -1], [-WIDE, -1]] as const; // of the frame around it, in half heights

const E = elbow(CENTRE, POST, BAR, BAR); // the top joint
const times = (a: P2, k: number): P2 => ({ x: a.x * k, z: a.z * k });
const UP = times(minus(E, POST), 1 / BAR), OUT = times(minus(CENTRE, E), 1 / BAR); // ways along the two long bars
const axis = (a: P2) => `${a.x} 0 ${a.z}`;

export default defineChallenge({
  hook: 'Four bars copy a star. Their lengths decide how big.',
  goal: 'Set the short bars so that the copy fits the green frame. Then draw. Fit three.',
  why: 'Engravers and sign makers scale drawings like this. Surgical robots shrink hand moves with computers.',
  hints: ['How many times as high as the small star is the big one?', 'That number is the scale. It is 40 cm divided by the short bar.', 'Shorter bars: bigger scale. Stop when the scale is the number you need.'],
  simplified: 'The bars are balanced, so they do not sag. The hand that leads one end around its star is an invisible spring.',
  camera: { from: [-0.07, -1.1, 0.55], look: [-0.07, 0, 0.33] },
  mat: { size: [1.1, 0.5] },
  controls: {
    short: { type: 'slider', label: 'Short bars', min: 9, max: 25, value: 100 * SHORT, step: 1, unit: 'cm', keys: ['ArrowLeft', 'ArrowRight'] },
    draw: { type: 'tap', label: 'Draw', key: 'Space' },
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
          <joint axis="0 1 0" damping=".02" armature=".001"/>
          ${rod(ZERO, minus(CENTRE, E), -0.012, 'steel', 0.1)}${pin(ZERO, 0, 0.03)}
          ${pin(minus(CENTRE, E), 0.01, 0.035, 'graphite', 0.013)}
          <site name="big" pos="${axis(minus(CENTRE, E))}"/>
        </body>
        <body name="link" pos="${axis(times(UP, SHORT))}" gravcomp="1">
          <joint name="on_arm" type="slide" axis="${axis(UP)}" armature=".05"/><joint axis="0 1 0" damping=".02" armature=".001"/>
          ${pin(ZERO, 0, 0.03)}
          <body name="tracer" pos="${axis(times(OUT, SHORT))}" gravcomp="1">
            <joint name="on_link" type="slide" axis="${axis(OUT)}" armature=".05"/><joint axis="0 1 0" damping=".02" armature=".001"/>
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

  start({ sim, controls, viz, rng, tell, sfx }) {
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
    const plan = STAR.slice(1).map(() => viz.line('signal', { width: 0.0018, shadow: false })), frame = CORNERS.map(() => viz.line('goal', { width: 0.004, shadow: false }));
    const starText = viz.label('', 'signal'), frameText = viz.label('', 'goal');
    const trails = [viz.trail('velocity', { beads: 130, every: 0.03, size: 0.0035 }), viz.trail('velocity', { beads: 130, every: 0.03, size: 0.006 })];
    const force = v(0, 0, 0), spot = v(0, 0, 0);
    let card = 0, lead = 0, fitted = 0, draws = 0, phase: 'set' | 'draw' | 'look' = 'set', t = 0, low = 0, high = 0, good = false, last = 0;

    const short = () => SHORT + onArm.pos, heightOf = (which: number) => SIZES[card][which] / 100;
    /** Middle of the star at one end: the big one stays, the small one lies on the line from the fixed pin to it. */
    const middle = (which: number, out: Vector3) => {
      const k = which ? 1 : short() / BAR;
      return out.set(POST.x + (CENTRE.x - POST.x) * k, 0, POST.z + (CENTRE.z - POST.z) * k);
    };
    /** Another card. Its scale is never the one that the bars have now. */
    const deal = () => {
      const now = BAR / (controls.short.value / 100), fresh = SIZES.map((_, i) => i).filter((i) => Math.abs(SIZES[i][1] / SIZES[i][0] / now - 1) > 0.12);
      card = rng.pick(fresh);
      lead = fitted === 0 ? 0 : rng.int(2);
      starText.text = `Star ${SIZES[card][lead]} cm`;
      frameText.text = `Frame ${SIZES[card][1 - lead]} cm`;
    };
    deal();

    return {
      need: () => (100 * BAR * SIZES[card][0]) / SIZES[card][1],
      fitted: () => fitted,
      ready: () => phase === 'set',
      step(dt) {
        controls.short.enabled = controls.draw.enabled = phase === 'set' && fitted < STARS;
        const goal = controls.short.value / 100 - SHORT, more = 0.2 * dt;
        servoArm.ctrl += Math.max(-more, Math.min(more, goal - servoArm.ctrl));
        servoLink.ctrl = servoArm.ctrl;
        // The fourth joint moves along both of its bars as the other two do, so the short bars stay parallel to the long ones.
        const s1 = SHORT + onArm.pos, s2 = SHORT + onLink.pos;
        eq_data[corner] = UP.x * (BAR - s1);
        eq_data[corner + 2] = UP.z * (BAR - s1);
        eq_data[corner + 3] = OUT.x * s2;
        eq_data[corner + 5] = OUT.z * s2;

        const pen = 1 - lead;
        t += dt;
        // Where the leading end should be. While the bars are set, the big end is held in the middle of its star.
        const hand = phase === 'set' ? 1 : lead, at = phase === 'look' ? 10 : (t - GO) / EDGE;
        middle(hand, spot);
        if (phase !== 'set') {
          const size = heightOf(lead), i = Math.min(9, Math.max(0, Math.floor(at))), soft = Math.min(1, Math.max(0, at - i)), k = soft * soft * (3 - 2 * soft);
          const go = at < 0 ? 1 + at * (EDGE / GO) : 1, reach = go * go * (3 - 2 * go);
          spot.x += size * reach * (STAR[i].x + (STAR[i + 1].x - STAR[i].x) * k);
          spot.z += size * reach * (STAR[i].z + (STAR[i + 1].z - STAR[i].z) * k);
        }
        const tip = tips[hand], stiff = hand ? 300 : 1200, soft = hand ? 11 : 46;
        force.x = stiff * (spot.x - tip.pos.x) - soft * tip.vel.x;
        force.z = stiff * (spot.z - tip.pos.z) - soft * tip.vel.z;
        bodies[hand].push(force, tip.pos);

        if (phase === 'set') {
          if (!controls.draw.value || fitted === STARS || Math.abs(goal - servoArm.ctrl) > 0.0005) return;
          phase = 'draw';
          t = 0;
          draws++;
          low = Infinity;
          high = -Infinity;
          last = controls.short.value;
          trails[0].clear();
          trails[1].clear();
          sfx('whoosh', 0.5);
        } else if (phase === 'draw') {
          if (at < 0) return;
          const { z } = tips[pen].pos;
          trails[pen].add(tips[pen].pos, dt);
          low = Math.min(low, z);
          high = Math.max(high, z);
          if (at < 10.4) return;
          phase = 'look';
          t = 0;
          const tall = high - low;
          good = Math.abs(tall / heightOf(pen) - 1) < FITS;
          if (good) {
            fitted++;
            sfx('ding');
            viz.pop('It fits!', tips[pen].pos, 'goal');
            return;
          }
          fitted = Math.max(0, fitted - 1);
          sfx('thud');
          viz.pop(tall > heightOf(pen) ? 'Too big' : 'Too small', tips[pen].pos, 'danger');
          tell(`Your copy is ${Math.round(100 * tall)} cm high, the frame ${SIZES[card][pen]} cm. Here comes another star.`);
        } else {
          if (fitted === STARS || t < LOOK) return;
          phase = 'set';
          trails[0].clear();
          trails[1].clear();
          deal();
        }
      },
      progress: () => fitted / STARS,
      live(n) {
        n.L = BAR;
        n.s = short();
        n.k = n.L / n.s;
        n.draws = draws;
        n.from = SIZES[card][lead];
        n.to = SIZES[card][1 - lead];
        n.set = last;
      },
      frame() {
        const size = heightOf(lead), box = heightOf(1 - lead);
        middle(lead, spot);
        for (let i = 0; i < plan.length; i++) {
          a.set(spot.x + size * STAR[i].x, 0.045, spot.z + size * STAR[i].z);
          plan[i].set(a, b.set(spot.x + size * STAR[i + 1].x, 0.045, spot.z + size * STAR[i + 1].z));
        }
        starText.at(a.set(spot.x, 0, spot.z - size / 2 - 0.02));
        middle(1 - lead, spot);
        for (let i = 0; i < 4; i++) {
          const [x, z] = CORNERS[i], [x2, z2] = CORNERS[(i + 1) % 4];
          a.set(spot.x + (x * box) / 2, 0.04, spot.z + (z * box) / 2);
          frame[i].set(a, b.set(spot.x + (x2 * box) / 2, 0.04, spot.z + (z2 * box) / 2));
        }
        frameText.at(a.set(spot.x, 0, spot.z - box / 2 - 0.02));
        // Short bars and the pin of the fourth joint, which the model only knows as a constraint.
        const small = tips[0].pos;
        end.set(OUT.x * short(), 0, OUT.z * short()).applyQuaternion(bodies[1].quat).add(bodies[1].pos);
        lay(bars[0], link.pos, small, -0.012);
        lay(bars[1], small, end, 0.012);
        cap.position.copy(end).y = 0;
        face.mood = phase === 'look' ? (good ? 'happy' : 'worried') : 'calm';
      },
    };
  },

  *solution(s) {
    const why = ['How many times does the small star go into the big one? That is the scale.', 'Scale = 40 cm divided by the short bar.', 'Bigger scale: shorter bars. It works both ways round.'];
    for (let i = 0; i < STARS; i++) {
      s.say(why[i]);
      yield s.wait(1);
      yield s.set('short', Math.round(s.run.need()), 1);
      yield s.wait(0.3);
      yield s.tap('draw');
      yield s.until(() => s.run.fitted() === i + 1);
      yield s.until(() => i === STARS - 1 || s.run.ready());
    }
  },
});
