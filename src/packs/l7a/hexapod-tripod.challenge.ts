import { bench, defineChallenge, v } from '@kit';

/** Hips on the body, feet on the floor. x is forward, y is left. The home place of a foot is seen from the middle. */
const LEGS = [
  { name: 'left_1', label: 'Left front', hip: 0.15, home: 0.24, side: 1 },
  { name: 'left_2', label: 'Left mid', hip: 0, home: 0, side: 1 },
  { name: 'left_3', label: 'Left rear', hip: -0.15, home: -0.24, side: 1 },
  { name: 'right_1', label: 'Right front', hip: 0.15, home: 0.24, side: -1 },
  { name: 'right_2', label: 'Right mid', hip: 0, home: 0, side: -1 },
  { name: 'right_3', label: 'Right rear', hip: -0.15, home: -0.24, side: -1 },
] as const;
const HIP_Y = 0.075, HOME_Y = 0.25;
const COXA = 0.045, FEMUR = 0.11, TIBIA = 0.17, FOOT = 0.016;
const HEIGHT = 0.12; // hips above the floor
const LIFT = 0.07;
const STRIDE = 0.14; // how far a foot can travel below the body
const START = -0.5;
const DISCS = [-0.14, 0.37] as const; // x of the places to reach
const NEAR = 0.05; // m: this close counts
const BUDGET = 5; // moves for the second part
const SWING = 0.7, LAND = 0.35, RISE = 0.3; // seconds

const servo = (joint: string, kp: number) => `<position name="${joint}" joint="${joint}" kp="${kp}" dampratio="1" forcerange="-14 14"/>`;
const leg = ({ name, hip, side }: (typeof LEGS)[number]) => `
  <body name="${name}_coxa" pos="${hip} ${side * HIP_Y} 0" euler="0 0 ${side * 90}">
    <joint name="${name}_yaw" axis="0 0 1"/>
    <geom type="cylinder" size=".028 .022" mass=".08" material="graphite"/>
    <body name="${name}_femur" pos="${COXA} 0 0">
      <joint name="${name}_lift" axis="0 1 0"/>
      <geom type="cylinder" size=".022 .02" euler="90 0 0" mass=".06" material="graphite"/>
      <geom type="capsule" size=".014" fromto=".02 0 0 ${FEMUR - 0.015} 0 0" mass=".03" material="shell"/>
      <body name="${name}" pos="${FEMUR} 0 0">
        <joint name="${name}_knee" axis="0 1 0"/>
        <geom type="cylinder" size=".02 .02" euler="90 0 0" mass=".03" material="player"/>
        <geom type="capsule" size=".013" fromto=".012 0 0 ${TIBIA - 0.02} 0 0" mass=".02" material="player"/>
        <geom name="${name}_foot" type="sphere" size="${FOOT}" pos="${TIBIA} 0 0" mass=".01" friction="1.5" priority="1" contype="0" conaffinity="1" material="rubber"/>
      </body>
    </body>
  </body>`;

/** The player lifts legs by hand and then lets the standing ones push. Nothing else limits the choice but balance. */
export default defineChallenge({
  hook: 'Six legs. How many can be in the air at once?',
  goal: 'Tap its yellow legs to lift them. Move to disc one, then to disc two in 5 moves.',
  why: 'With three feet around its weight at all times, a hexapod can stop in the middle of any step and never fall.',
  hints: ['Tap a yellow leg to lift it. The checkered ball must stay above the green area.', 'Three legs at once is the most. Three on one side is wrong.', 'Lift left front, left rear and right mid. Move. Then the other three, and so on.'],
  camera: { from: [0.1, -1.55, 1.25], look: [0, 0, 0.02] },
  mat: { size: [1.55, 0.9] },
  controls: {
    legs: { type: 'grab', label: 'Tap', bodies: Object.fromEntries(LEGS.map((l) => [l.name, l.label])), tap: true, maxForce: 0.05, arrowScale: 0.001 },
    move: { type: 'tap', label: 'Move', key: 'Space' },
  },
  mjcf: bench(`
    <default><default class="bug"><geom contype="0" conaffinity="0"/><joint armature=".004" damping=".05"/></default></default>
    <worldbody><body name="robot" pos="${START} 0 ${HEIGHT + FOOT}" childclass="bug">
      <freejoint/>
      <geom type="box" size=".19 .06 .03" mass="1.4" material="shell" conaffinity="1"/>
      <geom type="box" size=".09 .035 .012" pos="-.05 0 .04" mass=".1" material="sky"/>
      ${LEGS.map(leg).join('')}
      <body name="head" pos=".235 0 .03" euler="0 0 60"><geom type="box" size=".055 .045 .035" mass=".15" material="shell"/></body>
    </body></worldbody>
    <actuator>${LEGS.map(({ name }) => servo(`${name}_yaw`, 50) + servo(`${name}_lift`, 70) + servo(`${name}_knee`, 50)).join('')}</actuator>`),
  start({ sim, controls, viz, hud, fail, tell, sfx }) {
    const robot = sim.body('robot'), floor = sim.geom('floor'), { legs: hand, move } = controls;
    const legs = LEGS.map((l) => ({
      ...l, body: sim.body(l.name), foot: sim.geom(`${l.name}_foot`),
      joints: [sim.joint(`${l.name}_yaw`), sim.joint(`${l.name}_lift`), sim.joint(`${l.name}_knee`)],
      servos: [sim.actuator(`${l.name}_yaw`), sim.actuator(`${l.name}_lift`), sim.actuator(`${l.name}_knee`)],
      lifted: false, up: 0, u: 0, from: 0, to: 0, hit: 0,
    }));
    const soles = legs.map((l) => l.body);
    const face = viz.face(sim.body('head'), v(0, -0.047, 0), 0.045), marker = viz.com(0.028), patch = viz.support();
    const discs = DISCS.map((x) => viz.zone('disc', v(0.09, 0, 0.02), v(x, 0, 0.02)));
    const down = hud.gauge({ label: 'Feet down', min: 0, max: 6, color: 'signal', goal: [3, 6] });
    const moves = hud.gauge({ label: 'Moves to disc two', min: 0, max: BUDGET, color: 'signal' });
    const saved = sim.data.qpos.slice(), places = legs.map(() => 0);
    let held: string | null = null, turn = 0, state: 'pick' | 'swing' | 'land' = 'pick', t = 0, used = 0, from = START, best = 0, safe = true, over = false, least = 1, longest = 0, push: number = STRIDE;

    /** Joint angles that put a foot `u` ahead of its home and `up` above the floor. */
    const reach = (l: (typeof legs)[number], teleport: boolean) => {
      const x = l.home + l.u - l.hip, out = HOME_Y - HIP_Y;
      const flat = Math.hypot(x, out) - COXA, z = HEIGHT - l.up, d = Math.hypot(flat, z);
      const yaw = Math.atan2(-l.side * x, out);
      const lift = Math.atan2(z, flat) - Math.acos((FEMUR ** 2 + d * d - TIBIA ** 2) / (2 * FEMUR * d));
      const knee = Math.PI - Math.acos((FEMUR ** 2 + TIBIA ** 2 - d * d) / (2 * FEMUR * TIBIA));
      l.servos[0].ctrl = yaw;
      l.servos[1].ctrl = lift;
      l.servos[2].ctrl = knee;
      if (!teleport) return;
      l.joints[0].pos = yaw;
      l.joints[1].pos = lift;
      l.joints[2].pos = knee;
    };
    for (const l of legs) reach(l, true);

    /** How far the standing legs can push the body: until the first one is stretched back. */
    const reachBack = () => {
      push = STRIDE;
      for (const l of legs) if (!l.lifted) push = Math.min(push, l.u + STRIDE / 2);
    };
    const begin = () => {
      reachBack();
      longest = Math.max(longest, push);
      if (push < 0.02) tell('A standing leg is stretched back as far as it goes. Lift that one.');
      for (const l of legs) {
        l.from = l.u;
        l.to = l.lifted ? STRIDE / 2 : l.u - push;
      }
      state = 'swing';
      t = 0;
      if (turn === 1) used++;
      sfx('whoosh', 0.4);
    };
    /** After a slip in the second part, the robot stands on disc one again. */
    const again = (reason: string) => {
      sfx('thud');
      if (turn === 0) {
        over = true;
        fail(reason);
        return;
      }
      tell(reason);
      sim.data.qpos.set(saved);
      sim.data.qvel.fill(0);
      for (let i = 0; i < legs.length; i++) {
        legs[i].u = places[i];
        legs[i].up = legs[i].hit = 0;
        legs[i].lifted = false;
        reach(legs[i], false);
      }
      state = 'pick';
      used = 0;
      least = 1;
      longest = 0;
    };

    const standing = () => {
      let n = 0;
      for (const l of legs) if (!l.lifted && l.up < 0.01) n++;
      return n;
    };
    return {
      ready: () => state === 'pick' && !over && legs.every((l) => l.up === (l.lifted ? LIFT : 0)),
      turn: () => turn,
      lifted: () => legs.filter((l) => l.lifted).length,
      step(dt) {
        safe = patch.update(sim, soles, robot.com);
        t += dt;
        const { body } = hand.value;
        if (body !== held) {
          held = body;
          const l = legs.find((one) => one.name === body);
          if (l && state === 'pick' && !over) {
            l.lifted = !l.lifted;
            sfx('tap');
          }
        }
        if (move.value && state === 'pick' && !over && turn < 2) begin();
        move.enabled = hand.enabled = state === 'pick';
        if (state === 'pick') reachBack();
        else if (Number.isFinite(patch.margin)) least = Math.min(least, patch.margin);
        if (state === 'swing') {
          const k = Math.min(1, t / SWING), ease = k * k * (3 - 2 * k);
          for (const l of legs) l.u = l.from + (l.to - l.from) * ease;
          if (k === 1) {
            state = 'land';
            t = 0;
            for (const l of legs) l.lifted = false;
          }
        }
        let count = 0, tipped = false;
        for (const l of legs) {
          const goal = l.lifted ? LIFT : 0;
          l.up += Math.max(-dt * LIFT / RISE, Math.min(dt * LIFT / RISE, goal - l.up));
          if (Math.abs(goal - l.up) < 1e-6) l.up = goal;
          reach(l, false);
          if (!l.lifted) count++;
          l.hit = l.lifted && l.up > 0.8 * LIFT && sim.touching(l.foot, floor) ? l.hit + dt : 0;
          tipped ||= l.hit > 0.12;
        }
        if (over || turn === 2) return;
        const { x } = robot.com;
        best = Math.max(best, Math.min(1, (x - from) / (DISCS[turn] - from)));
        if (tipped || robot.pos.z < 0.6 * HEIGHT) {
          return again(count < 3 ? 'Fewer than three feet make no area to stand on: it tipped.' : 'The weight is not above the area between the standing feet: it tipped.');
        }
        if (state !== 'land' || t < LAND) return;
        state = 'pick';
        if (x > DISCS[turn] - NEAR) {
          discs[turn].fill = 1;
          sfx('ding');
          viz.pop(turn ? 'Three by three!' : 'Disc one!', robot.pos, 'goal');
          from = x;
          best = 0;
          turn++;
          saved.set(sim.data.qpos);
          for (let i = 0; i < legs.length; i++) places[i] = legs[i].u;
          if (turn === 1) tell(`Disc two: ${BUDGET} moves at most.`);
        } else if (used === BUDGET) again('Out of moves. Lift as many legs at once as can be lifted.');
      },
      progress: () => (turn + (turn < 2 ? Math.max(0, best) * 0.95 : 0)) / 2,
      live(n) {
        n.down = standing();
        n.inside = 100 * (Number.isFinite(patch.margin) ? patch.margin : 0);
        n.push = 100 * push;
        n.least = 100 * least;
        n.longest = 100 * longest;
      },
      frame() {
        down.set(standing());
        moves.set(used);
        marker.set(robot.com, 0, safe);
        face.mood = turn === 2 ? 'happy' : safe ? 'calm' : 'worried';
      },
    };
  },
  *solution(s) {
    const sets = [['left_1', 'left_3', 'right_2'], ['right_1', 'right_3', 'left_2']];
    s.say('Lift every second leg. The other three stand around the weight.');
    for (let i = 0; s.run.turn() < 2 && i < 12; i++) {
      yield s.until(() => s.run.ready());
      if (s.run.turn() === 2) return;
      if (i === 1) s.say('Now the other three. There are always three feet down.');
      for (const name of sets[i % 2]) {
        yield s.drag('legs', name, s.sim.body(name).pos.clone(), 0.12);
        yield s.drop('legs');
        yield s.wait(0.08);
      }
      yield s.until(() => s.run.ready());
      yield s.tap('move');
      yield s.wait(0.1);
    }
  },
});
