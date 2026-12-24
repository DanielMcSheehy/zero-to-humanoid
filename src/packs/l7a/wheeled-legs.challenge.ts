import { bench, defineChallenge, v } from '@kit';

/** Pairs of legs, front to back. `bend`: the way the knees point. */
const PAIRS = [{ name: 'front', x: 0.26, bend: -1 }, { name: 'middle', x: 0, bend: -1 }, { name: 'rear', x: -0.26, bend: 1 }] as const;
const BONE = 0.14; // thigh and shank
const R = 0.05; // wheels
const STAND = 0.24; // hips above the ground
const CLEAR = 0.125; // a lifted wheel hangs this far above its last ground
const SHIFT = 0.09; // the body leans away from the lifted pair
const STEP = 0.1; // height of the platform: twice the radius of a wheel
const EDGE = [0.04, 0.2] as const; // x between which it begins: another place in every try
const GOAL = 0.56; // m from its edge to the middle of the robot at the end
const START = -0.82;
const END = 1.19; // x where the platform ends
const LIFT_COST = 18, METRE_COST = 3; // % of the battery
const SPEED = 0.35; // m/s

const pair = ({ name, x }: (typeof PAIRS)[number]) => {
  const both = (geom: (y: number, s: number) => string) => geom(0.1, 1) + geom(-0.1, -1);
  return `
  <body name="${name}_thigh" pos="${x} 0 0">
    <joint name="${name}_hip" axis="0 1 0" armature=".02" damping=".5"/>
    ${both((y, s) => `<geom type="cylinder" size=".034 .024" pos="0 ${y} 0" euler="90 0 0" mass=".12" material="graphite"/>
      <geom type="capsule" size=".019" fromto="0 ${y + s * 0.012} -.025 0 ${y + s * 0.012} ${0.025 - BONE}" mass=".08" material="shell"/>`)}
    <body name="${name}_shank" pos="0 0 ${-BONE}">
      <joint name="${name}_knee" axis="0 1 0" armature=".02" damping=".5"/>
      ${both((y, s) => `<geom type="cylinder" size=".024 .024" pos="0 ${y + s * 0.012} 0" euler="90 0 0" mass=".05" material="graphite"/>
        <geom type="capsule" size=".014" fromto="0 ${y + s * 0.012} -.02 0 ${y + s * 0.012} ${-BONE}" mass=".05" material="sky"/>`)}
      <body name="${name}" pos="0 0 ${-BONE}">
        <joint name="${name}_wheel" axis="0 1 0" armature=".002" damping=".01"/>
        ${both((y, s) => `<geom type="cylinder" size="${R} .016" pos="0 ${y + s * 0.045} 0" euler="90 0 0" mass=".1" material="rubber"/>
          <geom type="cylinder" size=".03 .018" pos="0 ${y + s * 0.045} 0" euler="90 0 0" mass=".02" material="steel"/>
          <geom type="box" size=".005 .019 .026" pos="0 ${y + s * 0.045} 0" mass=".01" material="graphite"/>
          <geom type="sphere" size="${R}" pos="0 ${y + s * 0.045} 0" mass=".01" group="4" conaffinity="1" friction=".6" priority="1"/>`)}
      </body>
    </body>
  </body>`;
};

/** Wheels do the driving. Legs only help where a wheel cannot roll. */
export default defineChallenge({
  hook: 'Wheels are cheap, legs go anywhere. This robot has both.',
  goal: 'Stop in the green place on the platform before the battery is empty.',
  why: 'Robots with wheeled legs roll wherever they can, because rolling needs far less energy than stepping.',
  hints: ['Small bumps are no trouble for a wheel. A step higher than its hub is.', 'At the platform: lift the front pair, drive until it is above, then choose None.', 'Then the same for the middle pair, and for the rear pair. Three lifts are enough.'],
  simplified: 'Each lift takes a fixed share of the battery, and rails keep the robot driving straight ahead.',
  camera: { from: [0.05, -2.6, 1.0], look: [0, 0, 0.12] },
  mat: { size: [2.4, 1] },
  controls: {
    drive: { type: 'slider', label: 'Drive', min: -1, max: 1, value: 0, spring: true, keys: ['ArrowLeft', 'ArrowRight'] },
    lift: { type: 'choice', label: 'Legs up', options: { none: 'None', front: 'Front', middle: 'Middle', rear: 'Rear' }, value: 'none' },
  },
  mjcf: (_, rng) => {
    const edge = rng.range(...EDGE);
    return bench(`
    <default><default class="bot"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      ${[-0.5, -0.42, -0.34].map((x) => `<geom type="cylinder" size=".03 .3" pos="${x} 0 -.02" euler="90 0 0" material="stone"/>`).join('')}
      <geom name="platform" type="box" size="${(END - edge) / 2} .34 ${STEP / 2}" pos="${(END + edge) / 2} 0 ${STEP / 2}" material="stone"/>
      <body name="robot" pos="${START} 0 ${STAND}" childclass="bot">
        <joint name="x" type="slide" axis="1 0 0"/>
        <joint name="z" type="slide" axis="0 0 1"/>
        <joint name="pitch" axis="0 1 0"/>
        <geom type="box" size=".3 .07 .045" pos="0 0 .02" mass="5" material="shell"/>
        <geom type="box" size=".12 .05 .015" pos="-.08 0 .08" mass=".3" material="sky"/>
        <geom name="lamp" type="box" size=".05 .004 .012" pos="-.08 -.071 .03" mass=".01" material="graphite"/>
        ${PAIRS.map(pair).join('')}
        <body name="head" pos=".3 0 .1" euler="0 0 55"><geom type="box" size=".07 .05 .048" mass=".4" material="shell"/></body>
      </body>
    </worldbody>
    <actuator>${PAIRS.map(({ name }) => `
      <position name="${name}_hip" joint="${name}_hip" kp="500" dampratio="1" forcerange="-60 60"/>
      <position name="${name}_knee" joint="${name}_knee" kp="500" dampratio="1" forcerange="-60 60"/>
      <velocity name="${name}_wheel" joint="${name}_wheel" kv="1.5" forcerange="-3 3"/>`).join('')}
    </actuator>`);
  },
  start({ sim, controls, viz, hud, fail, tell, sfx, hold }) {
    const robot = sim.body('robot'), { drive, lift } = controls, platform = sim.geom('platform'), edge = platform.pos.x - sim.model.geom_size[3 * platform.id], end = edge + GOAL;
    const legs = PAIRS.map((p) => ({
      ...p, wheel: sim.body(p.name), hip: sim.actuator(`${p.name}_hip`), knee: sim.actuator(`${p.name}_knee`), motor: sim.actuator(`${p.name}_wheel`),
      hipJoint: sim.joint(`${p.name}_hip`), kneeJoint: sim.joint(`${p.name}_knee`), ground: 0, up: 0,
    }));
    const face = viz.face(sim.body('head'), v(0, -0.052, 0), 0.056);
    const zone = viz.zone('box', v(0.3, 0.2, 0.015), v(end, 0, STEP + 0.015));
    const loads = PAIRS.map(() => viz.arrow('force', { scale: 0.0035 }));
    const gauge = hud.gauge({ label: 'Battery', unit: '%', min: 0, max: 100, color: 'electric' });
    const push = hud.plot({ label: 'Weight on each pair', unit: 'N', min: 0, max: 80, lines: [{ label: 'Front', color: 'force' }, { label: 'Middle', color: 'signal' }, { label: 'Rear', color: 'velocity' }], seconds: 5 });
    const a = v(0, 0, 0), f = v(0, 0, 0), arrived = hold(0.6), weights = [0, 0, 0], shown = [0, 0, 0];
    let height = STAND, shift = 0, battery = 100, pace = 0, blocked = 0, lifted: string = 'none', done = 0, best = START, over = false, told = false, rolled = 0, lifts = 0;

    const reach = (l: (typeof legs)[number], teleport: boolean) => {
      const down = Math.max(0.05, height - R - l.ground - l.up), d = Math.min(1.98 * BONE, Math.hypot(shift, down));
      const angle = Math.atan2(shift, down), half = l.bend * Math.acos(d / (2 * BONE));
      l.hip.ctrl = -(angle + half);
      l.knee.ctrl = 2 * half;
      if (!teleport) return;
      l.hipJoint.pos = l.hip.ctrl;
      l.kneeJoint.pos = l.knee.ctrl;
    };
    for (const l of legs) reach(l, true);

    return {
      robot, edge, end,
      x: (i: number) => legs[i].wheel.pos.x,
      settled: () => legs.every((l) => (l.name === lifted ? l.up === CLEAR : l.up === 0 && sim.touching(l.wheel))) && Math.abs(robot.vel.z) < 0.02,
      battery: () => battery,
      step(dt) {
        const pick = over || done >= 1 ? 'none' : lift.value;
        if (pick !== lifted) {
          lifted = pick;
          if (pick !== 'none') {
            battery -= LIFT_COST;
            lifts++;
            sfx('whoosh', 0.5);
            viz.pop(`-${LIFT_COST} %`, robot.pos, 'electric');
          }
        }
        // First the body leans over the wheels that stay down, then the pair goes up.
        const lean = lifted === 'front' ? SHIFT : lifted === 'rear' ? -SHIFT : 0;
        const goal = legs.some((l) => l.up > 0 && l.name !== lifted) ? shift : lean;
        shift += Math.max(-0.3 * dt, Math.min(0.3 * dt, goal - shift));
        let sum = 0, n = 0;
        for (let i = 0; i < 3; i++) {
          const l = legs[i], up = l.name === lifted;
          weights[i] = sim.contactForce(l.wheel);
          shown[i] += 8 * dt * (weights[i] - shown[i]); // the picture leaves out the rattling of the wheels
          if (up) {
            if (Math.abs(shift - lean) < 0.01) l.up = Math.min(CLEAR, l.up + 0.4 * dt);
            continue;
          }
          // A leg that comes down feels for the ground, wherever that is now.
          const bottom = l.wheel.pos.z - R;
          if (weights[i] > 2) {
            if (l.up > 0) sfx('tap');
            l.up = 0;
            l.ground += Math.min(1, 25 * dt) * (bottom - l.ground);
          } else if (l.up > 0) {
            l.ground += l.up;
            l.up = 0;
          } else l.ground = Math.max(-0.02, l.ground - 0.25 * dt);
          sum += l.ground;
          n++;
        }
        height += Math.max(-0.15 * dt, Math.min(0.15 * dt, sum / n + STAND - height));
        const speed = over || battery <= 0 ? 0 : drive.value * SPEED;
        for (const l of legs) {
          reach(l, false);
          l.motor.ctrl = speed / R;
        }
        push.push(shown[0], shown[1], shown[2]);
        const { x } = robot.pos;
        pace += (robot.vel.x - pace) * Math.min(1, dt / 0.25); // wheels that push against the step shake the robot
        rolled += Math.abs(robot.vel.x) * dt;
        battery -= METRE_COST * Math.abs(robot.vel.x) * dt;
        best = Math.max(best, x);
        if (over || done >= 1) return;
        blocked = speed > 0.1 && pace < 0.02 ? blocked + dt : 0;
        if (blocked > 0.7) {
          tell('Blocked: this step is as high as the whole wheel.');
          blocked = -5;
        }
        if (x < -0.5 && lifted !== 'none' && !told) {
          told = true;
          tell('Would the wheels just roll over these bumps?');
        }
        if (battery <= 0) {
          over = true;
          battery = 0;
          fail('Battery empty. Lift legs only where the wheels cannot roll.');
          return;
        }
        if (Math.abs(x) > END - 0.24) {
          over = true;
          fail(x > 0 ? 'It rolled past the green place and off the platform.' : 'It rolled off the mat.');
          return;
        }
        done = arrived(lifted === 'none' && Math.abs(pace) < 0.04 && Math.abs(x - end) < 0.14 && legs.every((l) => l.ground > STEP - 0.02 && l.up === 0));
        zone.fill = done;
        if (done >= 1) {
          sfx('ding');
          viz.pop('Up!', robot.pos, 'goal');
        }
      },
      progress: () => (done >= 1 ? 1 : Math.max(0, Math.min(0.9, (0.9 * (best - START)) / (end - START)))),
      live(n) {
        n.s = rolled;
        n.n = lifts;
        n.U = METRE_COST * rolled + LIFT_COST * lifts;
        n.spare = Math.max(0, Math.floor((100 - n.U) / LIFT_COST));
      },
      frame() {
        gauge.set(battery);
        face.mood = done >= 1 ? 'happy' : blocked > 0.2 || battery < 20 ? 'worried' : 'calm';
        for (let i = 0; i < 3; i++) {
          a.copy(legs[i].wheel.pos);
          a.y = -0.2;
          a.z -= R;
          loads[i].set(a, f.set(0, 0, shown[i]));
        }
      },
    };
  },
  *solution(s) {
    const { run } = s, { edge, end } = run;
    s.say('Small bumps: just roll. It costs almost nothing.');
    yield s.set('drive', 1, 0.4);
    yield s.until(() => run.x(0) > edge - R - 0.03);
    yield s.set('drive', 0, 0.1);
    const texts = ['Too high to roll: lift the front pair over the edge.', 'The middle pair. The other two carry the robot.', 'And the rear pair.'];
    for (const [i, name] of (['front', 'middle', 'rear'] as const).entries()) {
      s.say(texts[i]);
      yield s.set('drive', 0.6, 0.2);
      yield s.until(() => run.x(i) > edge - R - 0.02);
      yield s.set('drive', 0, 0.1);
      yield s.set('lift', name);
      yield s.wait(0.2);
      yield s.until(() => run.settled());
      yield s.set('drive', 0.6, 0.2);
      yield s.until(() => run.x(i) > edge + 0.07);
      yield s.set('drive', 0, 0.1);
      yield s.set('lift', 'none');
      yield s.wait(0.2);
      yield s.until(() => run.settled());
    }
    s.say('On top, it rolls again.');
    yield s.set('drive', 0.8, 0.2);
    yield s.until(() => run.robot.pos.x > end - 0.06);
    yield s.set('drive', 0, 0.2);
    yield s.wait(2);
  },
});
