import { bench, defineChallenge } from '@kit';
import { elbow, GHOST, minus, pin, rod, v, ZERO } from './l3a-linkages-rods.ts';
import type { P2 } from './l3a-linkages-rods.ts';

const K = 2.5; // the big end moves this many times further than the small end
const BAR = 0.4; // m, the two long bars
const POST = { x: -0.42, z: 0.2 }; // the only fixed pin
const CENTRE = { x: 0.17, z: 0.38 }; // of the big star
const OUTER = 0.14, INNER = 0.062;
const NEAR = 0.028; // m, how close the pen must come to a point of the big star
const PACE = 0.55; // m/s, top speed of the big end

/** The same place, seen from the small end. */
const small = (p: P2): P2 => ({ x: POST.x + (p.x - POST.x) / K, z: POST.z + (p.z - POST.z) / K });
const STAR: readonly P2[] = Array.from({ length: 11 }, (_, i) => {
  const r = i % 2 ? INNER : OUTER, a = (i * Math.PI) / 5;
  return { x: CENTRE.x + r * Math.sin(a), z: CENTRE.z + r * Math.cos(a) };
});
const MINI = STAR.map(small);

const T = small(CENTRE), E = elbow(CENTRE, POST, BAR, BAR); // E: the top joint
const along = (a: P2, b: P2, k: number): P2 => ({ x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k });
const D = along(POST, E, 1 / K), F = along(E, CENTRE, 1 / K);
const BOX = 0.19; // how far the big end may go from the centre

export default defineChallenge({
  hook: 'Move a little, draw a lot. Or the other way round.',
  goal: 'Draw the big star with the small end. Then the small star with the big end.',
  why: 'Surgical robots shrink big hand moves into tiny exact ones. The same bars can also enlarge.',
  hints: ['The green dot is the next point for the pen. Your hand is on the yellow knob.', 'Both ends go the same way, but not equally far: 2.5 to 1.', 'Follow the dots clockwise. On the small star, big calm moves work best.'],
  simplified: 'The bars are balanced, so they do not sag. The pen does not rub on the board.',
  camera: { from: [-0.07, -1.1, 0.55], look: [-0.07, 0, 0.33] },
  mat: { size: [1.1, 0.5] },
  controls: {
    little: { type: 'handle', label: 'Small end', at: [T.x, -0.05, T.z], x: [T.x - BOX / K, T.x + BOX / K], z: [T.z - BOX / K, T.z + BOX / K] },
    large: { type: 'handle', label: 'Big end', at: [CENTRE.x, -0.05, CENTRE.z], x: [CENTRE.x - BOX, CENTRE.x + BOX], z: [CENTRE.z - BOX, CENTRE.z + BOX] },
  },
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
        <body name="fore" pos="${minus(E, POST).x} 0 ${minus(E, POST).z}" gravcomp="1">
          <joint axis="0 1 0" damping=".02" armature=".001"/>
          ${rod(ZERO, minus(CENTRE, E), -0.012, 'steel', 0.1)}${pin(ZERO, 0, 0.03)}${pin(minus(F, E), 0, 0.03)}
          ${pin(minus(CENTRE, E), 0.01, 0.035, 'graphite', 0.013)}
          <site name="big" pos="${minus(CENTRE, E).x} 0 ${minus(CENTRE, E).z}"/><site name="f" pos="${minus(F, E).x} 0 ${minus(F, E).z}"/>
        </body>
        <body name="link" pos="${minus(D, POST).x} 0 ${minus(D, POST).z}" gravcomp="1">
          <joint axis="0 1 0" damping=".02" armature=".001"/>
          ${rod(ZERO, minus(T, D), -0.012, 'brass', 0.04)}${pin(ZERO, 0, 0.03)}
          <body name="tracer" pos="${minus(T, D).x} 0 ${minus(T, D).z}" gravcomp="1">
            <joint axis="0 1 0" damping=".02" armature=".001"/>
            ${rod(ZERO, minus(F, T), 0.012, 'brass', 0.04)}${pin(ZERO, 0.01, 0.035, 'graphite', 0.013)}
            <site name="small"/><site name="f2" pos="${minus(F, T).x} 0 ${minus(F, T).z}"/>
          </body>
        </body>
      </body>
    </worldbody>
    <equality><connect site1="f" site2="f2" solref=".004 1"/></equality>`),

  start({ sim, controls, viz, tell, sfx }) {
    const bodies = [sim.body('tracer'), sim.body('fore')], tips = [sim.site('small'), sim.site('big')];
    const knobs = [controls.little, controls.large];
    const face = viz.face(sim.body('robot'), v(0, -0.037, -0.085), 0.038);
    const trails = [viz.trail('velocity', { beads: 40, every: 0.03, size: 0.004 }), viz.trail('velocity', { beads: 40, every: 0.03, size: 0.007 })];
    // Round 0: the hand is on the small end (0) and the pen on the big end (1). Round 1: the other way round.
    const stars = [STAR, MINI], wide = [0.0035, 0.002];
    const plan = stars.map((star, r) => star.slice(1).map((p, i) => {
      const line = viz.line('signal', { width: wide[r] / 2, shadow: false });
      line.set(v(star[i].x, 0.045, star[i].z), v(p.x, 0.045, p.z));
      return line;
    }));
    const done = stars.map((star, r) => star.slice(1).map((p, i) => {
      const line = viz.line('goal', { width: wide[r] * 1.6, shadow: false });
      line.set(v(star[i].x, 0.035, star[i].z), v(p.x, 0.035, p.z));
      line.visible = false;
      return line;
    }));
    const next = [viz.zone('ball', v(NEAR, 0, 0), v(STAR[0].x, 0, STAR[0].z)), viz.zone('ball', v(NEAR / K, 0, 0), v(MINI[0].x, 0, MINI[0].z))];
    const pull = [v(T.x, 0, T.z), v(CENTRE.x, 0, CENTRE.z)], force = v(0, 0, 0);
    // For the lesson: where both ends were at the last dot, and how far each has gone in each round.
    const from = [tips[0].pos.clone(), tips[1].pos.clone()], before = [tips[0].pos.clone(), tips[1].pos.clone()], ways = [[0, 0], [0, 0]];
    let round = 0, at = 0; // points already reached

    return {
      step(dt) {
        const hand = Math.min(round, 1), pen = 1 - hand;
        const knob = knobs[hand].value, tip = tips[hand], want = pull[hand];
        controls.little.enabled = hand === 0;
        controls.large.enabled = hand === 1;
        // The free end moves its own knob along, so that the knob is in place when its turn comes.
        const other = knobs[pen].value;
        other.x = tips[pen].pos.x;
        other.z = tips[pen].pos.z;
        // The hand is a spring that follows the knob, no faster than PACE.
        const dx = knob.x - want.x, dz = knob.z - want.z, far = Math.hypot(dx, dz), pace = hand ? PACE : PACE / K;
        const k = Math.min(1, (pace * dt) / (far || 1)), stiff = hand ? 250 : 1200, soft = hand ? 8 : 45;
        want.x += dx * k;
        want.z += dz * k;
        force.x = stiff * (want.x - tip.pos.x) - soft * tip.vel.x;
        force.z = stiff * (want.z - tip.pos.z) - soft * tip.vel.z;
        bodies[hand].push(force, tip.pos);
        trails[0].add(tips[0].pos, dt);
        trails[1].add(tips[1].pos, dt);

        for (let end = 0; end < 2; end++) {
          if (round < 2 && at > 0) ways[round][end] += before[end].distanceTo(tips[end].pos);
          before[end].copy(tips[end].pos);
        }

        if (round === 2 || !next[round].contains(tips[pen].pos)) return;
        if (at > 0) done[round][at - 1].visible = true;
        at++;
        for (let end = 0; end < 2; end++) from[end].copy(tips[end].pos);
        sfx('tap', 0.6);
        if (at === stars[round].length) {
          sfx('ding');
          viz.pop(round === 0 ? 'Big star!' : 'Tiny star!', tips[pen].pos, 'goal');
          at = 0;
          round++;
          if (round === 2) return;
          pull[1].copy(tips[1].pos).setY(0);
          tell('Swap ends. Your hand is on the big end, the pen on the small one.');
        }
        next[round].pos.x = stars[round][at].x;
        next[round].pos.z = stars[round][at].z;
      },
      progress: () => round === 2 ? 1 : (round + (0.98 * at) / STAR.length) / 2,
      live(n) {
        n.d = from[0].distanceTo(tips[0].pos);
        n.D = K * n.d;
        n.L = BAR;
        n.s = BAR / K;
        n.hand = round;
        [[n.d0, n.D0], [n.d1, n.D1]] = ways;
      },
      frame() {
        for (let r = 0; r < 2; r++) {
          next[r].visible = r === round;
          for (const line of plan[r]) line.visible = r === round;
          viz.knobs[r].object.visible = r === round; // the other end holds the pen: keep the view of it free
        }
        face.mood = round === 2 ? 'happy' : 'calm';
      },
    };
  },

  *solution(s) {
    s.say('My hand moves 1 cm, the pen moves 2.5 cm.');
    for (const p of MINI) yield s.set('little', [p.x, 0, p.z], 0.8);
    yield s.wait(0.6);
    s.say('Now the big end leads: big moves become small, exact ones.');
    for (const p of STAR) yield s.set('large', [p.x, 0, p.z], 0.8);
    yield s.wait(1);
  },
});
