import { Quaternion } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { add, bar, DEG, GHOST, text } from './l8a-parallel-parts.ts';
import type { Triple } from './l8a-parallel-parts.ts';

const TOP = 0.86; // m, height of the three motors
const UPPER = 0.26, LOWER = 0.56, BASE_R = 0.12, HAND_R = 0.05; // m
const SIDES = [90, 210, 330].map((deg) => ({ c: Math.cos(deg * DEG), s: Math.sin(deg * DEG) }));
const BELT = 0.12, SWEET = { r: 0.022, h: 0.012 }; // height of the belt; radius and half height of a sweet
const CUP = 0.03; // from the platform down to the rim of the suction cup
const LOW = BELT + 2 * SWEET.h + 0.002 + CUP, HOME = 0.34; // platform heights: touching a sweet, and at the start
const PACE = 1.7; // m/s, top speed of the hand
const LANES = [-0.09, 0, 0.09], BIN = { x: 0.29, half: 0.072, wall: 0.115 };
const POOL = 10, GOAL = 8, GAP = 0.19; // sweets in the scene, sweets to sort, metres between them on the belt
const SLOW = 0.09, QUICK = 0.13; // m/s of the belt, first half and second half
const PITCH = 0.09; // of the stripes on the belt

/** Angle of one motor, down from level, for a hand at x, y, z. */
function motor(i: number, x: number, y: number, z: number): number {
  const { c, s } = SIDES[i], out = x * c + y * s + HAND_R - BASE_R, side = y * c - x * s, down = TOP - z;
  const k = (out * out + side * side + down * down + UPPER * UPPER - LOWER * LOWER) / (2 * UPPER);
  return Math.atan2(down, out) - Math.acos(Math.min(1, k / Math.hypot(out, down)));
}
const START = motor(0, 0, 0, HOME);
const COLOURS = ['rose', 'mint'] as const;
const parked = (i: number): Triple => [i % 2 ? 0.06 : -0.06, 0.02 + 0.08 * Math.floor(i / 2), SWEET.h + 0.001];

const arm = ({ c, s }: { c: number; s: number }, i: number) => {
  const along = (r: number, z: number, t = 0): Triple => [r * c - t * s, r * s + t * c, z];
  const tip = along(UPPER * Math.cos(START), -UPPER * Math.sin(START)), foot = add([0, 0, HOME], along(HAND_R, 0)), knee = add(add([0, 0, TOP], along(BASE_R, 0)), tip);
  return `<geom class="ghost" type="cylinder" size=".04 .045" pos="${text(add([0, 0, TOP], along(BASE_R, 0)))}" zaxis="${-s} ${c} 0" material="graphite"/>
    <body name="arm${i}" pos="${text(add([0, 0, TOP], along(BASE_R, 0)))}">
      <joint name="motor${i}" axis="${-s} ${c} 0" armature=".006"/>
      ${bar([0, 0, 0], tip, 0.015, 'sky', 0.08)}${bar(add(tip, along(0, 0, -0.045)), add(tip, along(0, 0, 0.045)), 0.008, 'graphite', 0.01)}
      ${[-0.04, 0.04].map((t, k) => `<body pos="${text(add(tip, along(0, 0, t)))}"><joint type="ball" armature=".0003" damping=".0006"/>
        ${bar([0, 0, 0], add(foot, knee, -1), 0.0055, 'steel', 0.012)}<site name="rod${i}${k}" pos="${text(add(foot, knee, -1))}"/></body>`).join('')}
    </body>`;
};

export default defineChallenge({
  hook: 'Three motors on the ceiling share one very light hand.',
  goal: 'Sort 8 sweets into the bin of their colour. Each one you miss costs one.',
  why: 'The heavy motors never travel, only thin rods do. So real delta robots can make over 100 picks a minute.',
  hints: ['Drag the hand down onto a sweet. The suction works by itself.', 'Wait low in the right lane: the sweet comes to you.', 'Pink goes left, mint goes right. You need not lift much.'],
  simplified: 'The suction is simply on when the cup meets a sweet, and off above the right bin.',
  camera: { from: [0, -1.76, 0.88], look: [0, 0, 0.45] },
  mat: { size: [0.9, 0.7] },
  controls: {
    hand: { type: 'handle', label: 'Hand', at: [0, -0.06, HOME], x: [-0.31, 0.31], z: [LOW, 0.46], geoms: ['plate', 'cup'] },
  },
  mjcf: bench(`${GHOST}
    <worldbody>
      <body name="robot" pos="0 0 ${TOP}">
        <geom class="ghost" type="cylinder" size=".15 .012" pos="0 0 .05" material="iron"/>
        <geom class="ghost" type="box" size=".09 .07 .05" pos="0 0 .1" material="shell"/>
        <geom class="ghost" type="box" size=".43 .02 .015" pos="0 .1 .075" material="iron"/>
        ${[-0.42, 0.42].map((x) => `<geom class="ghost" type="box" size=".015 .02 ${(TOP + 0.08) / 2}" pos="${x} .1 ${(TOP + 0.08) / 2 - TOP}" material="iron"/>`).join('')}
      </body>
      ${SIDES.map(arm).join('')}
      <body name="hand" pos="0 0 ${HOME}"><freejoint/>
        <geom name="plate" class="ghost" type="cylinder" size=".045 .007" mass=".04" material="player"/>
        <geom name="cup" type="cylinder" size=".016 .012" pos="0 0 ${0.012 - CUP}" mass=".01" material="player"/>
        <geom class="ghost" type="cylinder" size=".007 .008" pos="0 0 -.01" mass=".002" material="graphite"/>
        ${SIDES.map(({ c, s }, i) => `${bar([HAND_R * c + 0.045 * s, HAND_R * s - 0.045 * c, 0], [HAND_R * c - 0.045 * s, HAND_R * s + 0.045 * c, 0], 0.006, 'graphite', 0.004)}
          ${[-0.04, 0.04].map((t, k) => `<site name="foot${i}${k}" pos="${text([HAND_R * c - t * s, HAND_R * s + t * c, 0])}"/>`).join('')}`).join('')}
      </body>

      <body name="belt" pos="0 .17 ${BELT - 0.012}"><joint name="belt" type="slide" axis="0 -1 0"/>
        <geom type="box" size=".14 .34 .012" mass="50" material="graphite" friction="1.2" solref=".006 1"/>
        ${Array.from({ length: 7 }, (_, i) => `<geom class="ghost" type="box" size=".14 .004 .0005" pos="0 ${-0.27 + i * PITCH} .0125" mass=".01" material="iron"/>`).join('')}
      </body>
      ${[-0.148, 0.148].map((x) => `<geom class="ghost" type="box" size=".008 .36 .016" pos="${x} .17 ${BELT - 0.018}" material="steel"/>`).join('')}
      ${[-0.1, 0.4].map((y) => `<geom class="ghost" type="box" size=".13 .015 .045" pos="0 ${y} .045" material="iron"/>`).join('')}
      ${COLOURS.map((colour, k) => {
        const s = k ? 1 : -1, tall = 0.21;
        return `<body pos="${s * BIN.x} 0 0">
          <geom type="box" size=".005 ${BIN.half} ${tall / 2}" pos="${s * BIN.half} 0 ${tall / 2}" material="${colour}"/>
          <geom type="box" size=".005 ${BIN.half} ${BIN.wall / 2}" pos="${-s * BIN.half} 0 ${BIN.wall / 2}" material="${colour}"/>
          <geom type="box" size="${BIN.half} .005 ${tall / 2}" pos="0 ${BIN.half} ${tall / 2}" material="${colour}"/>
          <geom type="box" size="${BIN.half} .005 ${BIN.wall / 2}" pos="0 ${-BIN.half} ${BIN.wall / 2}" material="${colour}"/></body>`;
      }).join('')}
      ${Array.from({ length: POOL }, (_, i) => `<body name="sweet${i}" pos="${text(parked(i))}"><freejoint/>
        <geom name="sweet${i}" type="cylinder" size="${SWEET.r} ${SWEET.h}" mass=".02" friction="1" material="${COLOURS[i % 2]}"/></body>`).join('')}
    </worldbody>
    <equality>
      ${SIDES.flatMap((_, i) => [0, 1].map((k) => `<connect site1="rod${i}${k}" site2="foot${i}${k}" solref=".004 1"/>`)).join('')}
      ${Array.from({ length: POOL }, (_, i) => `<weld name="hold${i}" body1="hand" body2="sweet${i}" active="false" solref=".004 1"/>`).join('')}
    </equality>
    <actuator>${SIDES.map((_, i) => `<position name="motor${i}" joint="motor${i}" kp="120" dampratio="1" forcerange="-25 25"/>`).join('')}</actuator>`),

  start({ sim, controls, viz, hud, rng, tell, sfx }) {
    const motors = SIDES.map((_, i) => sim.actuator(`motor${i}`)), joints = SIDES.map((_, i) => sim.joint(`motor${i}`));
    const hand = sim.body('hand'), belt = sim.joint('belt');
    const sweets = Array.from({ length: POOL }, (_, i) => ({ body: sim.body(`sweet${i}`), weld: sim.equality(`hold${i}`), side: i % 2 ? 1 : -1, state: 'parked' as 'parked' | 'belt' | 'held' | 'falling' | 'done', since: 0 }));
    const face = viz.face(sim.body('robot'), v(0, -0.072, 0.1), 0.06);
    const trail = viz.trail('velocity', { beads: 36, every: 0.014, size: 0.006 });
    const zones = [-1, 1].map((s) => viz.zone('box', v(0.055, 0.06, 0.05), v(s * BIN.x, 0, 0.19)));
    const rate = hud.gauge({ label: 'Your picks per minute', min: 0, max: 100, color: 'velocity' });
    const labels = SIDES.map(() => viz.label('', 'signal')), places = SIDES.map(({ c, s }) => v(1.6 * BASE_R * c, 1.6 * BASE_R * s, TOP + (s > 0 ? 0.17 : -0.03)));
    const want = v(0, 0, HOME), at = v(0, 0, 0), upright = new Quaternion(); // from a bin they come on their rim, and would roll off the belt
    let score = 0, held = -1, travelled = 0, last = -1, pace = 0, mood = 0, missed = 0, warned = -10;
    let way = 0, top = 0; // metres that the hand flew, and its best speed
    const moving = hand.mass + SIDES.reduce((sum, _, i) => sum + sim.body(`arm${i}`).mass, 0);

    const spawn = (y: number) => {
      const side = rng.next() < 0.5 ? -1 : 1;
      let best = -1;
      for (let i = 0; i < POOL; i++) {
        const s = sweets[i];
        if (s.side === side && (s.state === 'parked' || s.state === 'done') && (best < 0 || s.since < sweets[best].since)) best = i;
      }
      if (best < 0) return;
      let lane = rng.int(LANES.length);
      if (lane === last) lane = (lane + 1) % LANES.length;
      last = lane;
      sweets[best].state = 'belt';
      sweets[best].since = sim.time;
      sweets[best].body.place(at.set(LANES[lane], y, BELT + SWEET.h + 0.001), upright);
    };
    const miss = (i: number) => {
      sweets[i].state = 'parked';
      sweets[i].since = sim.time;
      sweets[i].body.place(at.set(...parked(i)), upright);
      mood = -1;
      if (score === GOAL) return;
      if (score === 0) {
        if (missed++ % 3 === 0) tell('Missed one. Wait low in its lane: the sweet comes to you.');
        return;
      }
      score--;
      sfx('pop', 0.6);
      tell('Missed one: minus 1.');
    };
    spawn(0.33);
    return {
      score: () => score,
      held: () => held,
      /** The sweet that is next to arrive under the hand. */
      next: () => sweets.reduce((best, s, i) => s.state === 'belt' && s.body.pos.y > 0.03 && (best < 0 || s.body.pos.y < sweets[best].body.pos.y) ? i : best, -1),
      sweet: (i: number) => sweets[i],
      step(dt) {
        const goal = controls.hand.value, dx = goal.x - want.x, dz = goal.z - want.z, far = Math.hypot(dx, dz), k = Math.min(1, (PACE * dt) / (far || 1));
        want.x += dx * k;
        want.z += dz * k;
        for (let i = 0; i < 3; i++) motors[i].ctrl = motor(i, want.x, 0, want.z) - START;
        trail.add(hand.pos, dt);
        if (score < GOAL) {
          const speed = hand.vel.length();
          way += speed * dt;
          top = Math.max(top, speed);
        }

        // The belt really moves; every stripe it jumps back by one stripe, which nobody can see.
        const speed = score < GOAL / 2 ? SLOW : QUICK;
        belt.vel = speed;
        if (belt.pos > PITCH) belt.pos -= PITCH;
        travelled += speed * dt;
        if (travelled > GAP) {
          travelled -= GAP;
          spawn(0.37); // the belt ends here when it is about to jump back
        }

        const { pos } = hand;
        for (let i = 0; i < POOL; i++) {
          const s = sweets[i], p = s.body.pos;
          if (s.state === 'belt') {
            if (held < 0 && Math.hypot(p.x - pos.x, p.y - pos.y) < 0.02 && pos.z - CUP - p.z - SWEET.h < 0.007 && pos.z > p.z) {
              held = i;
              s.state = 'held';
              s.weld.active = true;
              sfx('tap');
            } else if (sim.time - s.since > 0.1 && (p.z < BELT - 0.01 || Math.abs(p.x) > 0.2)) miss(i); // positions are one step old after place()
          } else if (s.state === 'held') {
            if (zones[s.side > 0 ? 1 : 0].contains(p)) {
              s.weld.active = false;
              s.state = 'falling';
              s.since = sim.time;
              held = -1;
            } else if (zones[s.side > 0 ? 0 : 1].contains(p) && sim.time - warned > 5) {
              warned = sim.time;
              mood = -1;
              tell('Wrong colour for this bin.');
            }
          } else if (s.state === 'falling') {
            if (p.z < BIN.wall - 0.02 && Math.abs(p.x - s.side * BIN.x) < BIN.half && Math.abs(p.y) < BIN.half) {
              s.state = 'done';
              const seconds = sim.time - pace;
              rate.set(Math.min(100, 60 / seconds));
              pace = sim.time;
              s.since = sim.time;
              mood = 1;
              if (score < GOAL) {
                score++;
                sfx('ding', 0.7);
                viz.pop(`${score} of ${GOAL}`, zones[s.side > 0 ? 1 : 0].pos, 'goal');
                if (score === GOAL / 2) tell('Now the belt runs faster.');
              }
            } else if (sim.time - s.since > 1.5) miss(i);
          }
        }
      },
      progress: () => score / GOAL,
      live(n) {
        n.a_1 = joints[1].pos + START;
        n.a_2 = joints[2].pos + START;
        n.x = hand.pos.x;
        n.way = way;
        n.top = top;
        n.m = moving;
      },
      frame() {
        for (let i = 0; i < 3; i++) labels[i].number((joints[i].pos + START) / DEG, '°').at(places[i]);
        const side = held < 0 ? 0 : sweets[held].side;
        zones[0].visible = side < 0;
        zones[1].visible = side > 0;
        face.mood = score === GOAL || mood > 0 ? 'happy' : mood < 0 ? 'worried' : 'calm';
      },
    };
  },

  *solution(s) {
    s.say('One straight move of the hand, and three motors turn differently.');
    yield s.set('hand', [0.2, 0, 0.3], 0.6);
    yield s.set('hand', [0, 0, 0.3], 0.5);
    while (s.run.score() < GOAL) {
      const i = s.run.next();
      if (i < 0) {
        yield s.wait(0.05);
        continue;
      }
      const { body, side } = s.run.sweet(i);
      yield s.set('hand', [body.pos.x, 0, LOW + 0.04], 0.25);
      yield s.until(() => body.pos.y < 0.075);
      yield s.set('hand', [body.pos.x, 0, LOW], 0.12);
      yield s.until(() => s.run.held() === i || body.pos.y < -0.05);
      if (s.run.held() !== i) continue;
      if (s.run.score() === 4) s.say('Only thin rods move, so the hand can hurry.');
      yield s.set('hand', [side * 0.16, 0, 0.27], 0.18);
      yield s.set('hand', [side * BIN.x, 0, 0.21], 0.2);
      yield s.until(() => s.run.held() < 0);
      yield s.wait(0.1);
    }
    yield s.wait(1);
  },
});
