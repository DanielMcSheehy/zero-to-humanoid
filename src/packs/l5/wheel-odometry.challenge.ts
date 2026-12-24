import { Mesh, MeshStandardMaterial } from 'three';
import { bench, defineChallenge, QUANTITY, Quaternion, v } from '@kit';
import { Dots } from './l5-range-dots.ts';

/** Three robots with three wheels. `turn` is the road of one turn, `run` the way to the tunnel, `far` how many turns it may be from there to the hatch. */
const ROBOTS = [
  { turn: 0.15, run: 0.6, far: [3, 4, 5, 6] },
  { turn: 0.2, run: 0.6, far: [2.5, 3, 3.5, 4.5] },
  { turn: 0.25, run: 0.5, far: [2, 2.5, 3, 3.5] },
] as const;
const DOOR = -0.27, END = 0.86, STAND = -0.36; // metres along x: the tunnel, and where the robot waits in front of it
const ICE = 0.26, AWAY = -6; // metres of ice at the start of the third run; where the other robots wait
const ROOF = 0.19, WALL = 0.13, BALL = 0.016, BED = 0.052; // the ball lands in the bed when it falls this close to its middle
const PACE = 0.42, BRAKE = 0.8; // m/s, m/s²

export default defineChallenge({
  hook: 'Nobody sees the robot in the tunnel. It can only count wheel turns.',
  goal: 'Set the count that stops each robot right under the green hatch.',
  why: 'Counting wheel turns is cheap and smooth, but each slip stays in the sum. So robots also check with a laser, camera or IMU.',
  hints: ['The blue marks are one wheel turn apart. How many of them fit up to the hatch?', 'The count goes on from the number it shows at the tunnel.', 'Turns that spun on the ice are in the count, but not on the road. Add only what is ahead.'],
  camera: { from: [0, -1.7, 1.05], look: [-0.05, 0, 0.06] },
  mat: { size: [2.1, 0.8] },
  controls: {
    count: { type: 'slider', label: 'Stop at count', min: 0, max: 12, value: 0, step: 0.1, unit: 'turns', keys: ['ArrowLeft', 'ArrowRight'] },
    go: { type: 'tap', label: 'Go', key: 'Space' },
  },
  mjcf: bench(`
    <default><default class="show"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <body name="ice" mocap="true" pos="0 0 -.5"><geom name="ice" type="box" size="${ICE / 2} .1 .001" friction=".04 .005 .0001" priority="1" material="sky"/></body>
      ${[-1, 1].map((s) => `<geom name="wall${s}" class="show" type="box" size="${(END - DOOR) / 2} .004 ${ROOF / 2}" pos="${(DOOR + END) / 2} ${s * WALL} ${ROOF / 2}" material="card"/>`).join('')}
      <geom name="roof" class="show" type="box" size="${(END - DOOR) / 2} ${WALL} .004" pos="${(DOOR + END) / 2} 0 ${ROOF}" material="card"/>
      <body name="hatch" mocap="true" pos="0 0 ${ROOF}">
        ${[-1, 1].map((s) => `<geom name="chute${s}" type="box" size=".004 .034 .045" pos="${s * 0.03} 0 .05" material="goal"/>`).join('')}
        <geom name="chute" type="box" size=".034 .004 .045" pos="0 .034 .05" material="goal"/>
        <geom class="show" type="box" size=".045 .045 .003" pos="0 0 .004" material="graphite"/>
      </body>
      <body name="ball" pos="0 0 ${ROOF + 0.09}"><freejoint/><geom name="ball" type="sphere" size="${BALL}" mass=".01" solref=".01 1" material="brass"/></body>
      ${ROBOTS.map(({ turn }, i) => {
        const r = turn / (2 * Math.PI), z = 0.048 - r; // all three carry the bed at the same height
        return `<body name="robot${i}" pos="0 0 ${r}">
          <joint name="x${i}" type="slide" axis="1 0 0"/><joint name="z${i}" type="slide" axis="0 0 1"/><joint name="pitch${i}" axis="0 1 0"/>
          <geom name="hull${i}" type="box" size=".08 .045 .012" pos="0 0 ${z}" mass=".8" material="shell"/>
          ${[-1, 1].map((s) => `<geom type="box" size=".003 .04 .02" pos="${s * (BED + BALL)} 0 ${z + 0.032}" mass=".01" material="mint"/><geom type="box" size="${BED + BALL} .003 .02" pos="0 ${s * 0.04} ${z + 0.032}" mass=".01" material="mint"/>`).join('')}
          ${[['rear', -1], ['front', 1]].map(([name, s]) => `<body name="${name}${i}" pos="${Number(s) * 0.055} 0 0"><joint name="${name}${i}" axis="0 1 0" armature=".00005"/>
            ${[-1, 1].map((y) => `<geom type="cylinder" size="${r} .006" pos="0 ${y * 0.054} 0" euler="90 0 0" mass=".03" friction="1 .005 .0001" material="rubber"/>
            <geom class="show" type="box" size="${r * 0.75} .007 .004" pos="0 ${y * 0.054} 0" mass=".001" material="steel"/>`).join('')}
            <geom name="paint${name}${i}" class="show" type="sphere" size=".008" pos="0 -.06 ${-r + 0.007}" mass=".001"/></body>`).join('')}
        </body>`;
      }).join('')}
    </worldbody>
    <actuator>${ROBOTS.map((_, i) => ['rear', 'front'].map((name) => `<velocity name="${name}${i}" joint="${name}${i}" kv=".12" forcerange="-.06 .06"/>`).join('')).join('')}</actuator>`),

  start({ sim, controls, viz, hud, ros, rng, sfx, tell, fail }) {
    const fleet = ROBOTS.map((spec, i) => ({
      ...spec, body: sim.body(`robot${i}`), hull: sim.geom(`hull${i}`), slide: sim.joint(`x${i}`),
      axles: [sim.joint(`rear${i}`), sim.joint(`front${i}`)], motors: [sim.actuator(`rear${i}`), sim.actuator(`front${i}`)],
      face: viz.face(sim.body(`robot${i}`), v(0, -0.047, 0.055 - spec.turn / (2 * Math.PI)), 0.034), ghost: viz.ghost(sim.body(`robot${i}`)),
    }));
    for (const { ghost } of fleet) ghost.traverse((part) => {
      if (!(part instanceof Mesh)) return;
      const look = part.material as MeshStandardMaterial;
      look.color.setHex(QUANTITY.velocity);
      look.opacity = 0.28;
      look.depthTest = false;
      part.renderOrder = 5;
    });
    for (let i = 0; i < ROBOTS.length; i++) for (const name of ['rear', 'front']) viz.tint(`paint${name}${i}`, QUANTITY.velocity);

    // Another robot and another hatch every round. No two rounds may have nearly the same answer, not even without the ice.
    const plan: { robot: number; far: number }[] = [];
    while (plan.length < 3) {
      plan.length = 0;
      const order = [0, 1, 2];
      for (let i = 2; i > 0; i--) order.push(...order.splice(Math.floor(rng.range(0, i + 1)), 1));
      for (const robot of order) {
        const { run, turn, far } = ROBOTS[robot], pick = rng.pick(far), sum = run / turn + pick;
        if (plan.every((p) => Math.abs(ROBOTS[p.robot].run / ROBOTS[p.robot].turn + p.far - sum) > 0.9)) plan.push({ robot, far: pick });
      }
      if (ROBOTS[order[2]].turn === 0.25) plan.length = 0; // after the ice there must be room for a clean turn
    }

    const base = ros.node('/base'), joints = base.publisher('/joint_states', 'sensor_msgs/msg/JointState'), odom = base.publisher('/odom', 'nav_msgs/msg/Odometry');
    joints.msg.name = ['rear_wheels', 'front_wheels'];
    joints.msg.position = [0, 0];
    joints.msg.velocity = [0, 0];
    odom.msg.header.frame_id = 'odom';
    odom.msg.child_frame_id = 'base_link';
    const moved = base.transform('odom', 'base_link'), place = v(0, 0, 0), level = new Quaternion();

    const hatch = sim.body('hatch'), ice = sim.body('ice'), ball = sim.body('ball'), home = v(0, 0, ROOF + 0.075), spot = v(0, 0, 0);
    const counter = hud.gauge({ label: 'Wheel turns', min: 0, max: 12, digits: 1, color: 'velocity' });
    const label = viz.label('', 'velocity'), ahead = viz.line('goal', { width: 0.005, measure: true, shadow: false }), one = viz.line('velocity', { width: 0.005, shadow: false });
    const oneTurn = viz.label('one turn', 'velocity'), icy = viz.label('Ice', 'signal'), a = v(0, 0, 0), b = v(0, 0, 0);
    const marks = new Dots(12, 0.011, 0.9), printed: number[] = [];
    viz.add(marks.mesh);
    const frost = sim.geom('ice').id, cover = ['wall-1', 'roof'].map((name) => sim.geom(name).id);

    let round = -1, state: 'come' | 'choose' | 'ride' | 'drop' | 'leave' | 'over' = 'leave', me = fleet[plan[0].robot];
    let start = 0, target = 0, turns = 0, speed = 0, wait = 0, goal = 0, slipped = 0, asked = 0;

    const enter = () => {
      if (round >= 0) me.slide.pos = AWAY - round;
      round++;
      me = fleet[plan[round].robot];
      start = STAND - me.run;
      goal = STAND + plan[round].far * me.turn;
      me.slide.pos = start;
      for (const axle of me.axles) axle.pos = axle.vel = 0;
      hatch.place(spot.set(goal, 0, ROOF));
      ice.place(spot.set(start + ICE / 2 - 0.08, 0, round === 2 ? 0 : -0.5));
      home.x = goal;
      turns = speed = slipped = 0;
      printed.length = 0;
      state = 'come';
      wait = 0.5;
      if (round === 2) tell('This one starts on ice. Watch its blue marks.');
    };
    base.timer(0.02, () => {
      for (let i = 0; i < 2; i++) {
        joints.msg.position[i] = me.axles[i].pos;
        joints.msg.velocity[i] = me.axles[i].vel;
      }
      joints.publish();
      odom.msg.pose.pose.position.x = turns * me.turn;
      odom.msg.twist.twist.linear.x = speed;
      odom.publish();
      moved.send(place.set(turns * me.turn, 0, 0), level);
    });
    for (let i = 0; i < fleet.length; i++) fleet[i].slide.pos = AWAY - i;

    return {
      choosing: () => state === 'choose',
      round: () => round,
      turns: () => turns,
      /** Metres from the robot to the hatch, and the road of one turn. */
      ahead: () => goal - me.body.pos.x,
      turn: () => me.turn,
      step(dt) {
        wait -= dt;
        if (state === 'leave' && wait < 0) enter();
        const x = me.body.pos.x;
        controls.count.enabled = controls.go.enabled = state === 'choose';
        turns = (me.axles[0].pos + me.axles[1].pos) / (4 * Math.PI);
        let want = 0;
        if (state === 'come' && wait < 0) {
          // It starts with a jerk, so on ice the wheels spin.
          want = Math.min(PACE, Math.sqrt(2 * BRAKE * Math.max(0, STAND - x)));
          if (printed.length <= turns && printed.length < 12) printed.push(x);
          if (STAND - x < 0.0015) {
            state = 'choose';
            slipped = turns - me.run / me.turn;
            sfx('tap', 0.5);
          }
        } else if (state === 'choose' && controls.go.value) {
          state = 'ride';
          target = asked = controls.count.value;
          sfx('whoosh', 0.4);
        } else if (state === 'ride') {
          want = Math.min(PACE, speed + 1.2 * dt, Math.sqrt(2 * BRAKE * Math.max(0, target - turns) * me.turn));
          if (target - turns < 0.006) {
            state = 'drop';
            wait = 0.35;
          }
        } else if (state === 'leave') want = Math.min(PACE + 0.1, speed + 1.2 * dt, Math.sqrt(2 * BRAKE * Math.max(0, END + 0.11 - x)));
        speed = want;
        for (const { motors } of fleet) motors[0].ctrl = motors[1].ctrl = motors === me.motors ? (want / me.turn) * 2 * Math.PI : 0;
        if (state !== 'drop' || wait > 0) {
          if (state !== 'leave' && state !== 'over') ball.place(home);
          return;
        }
        if (sim.touching(ball, me.hull) && Math.abs(ball.pos.x - x) < BED) {
          viz.pop('In!', home, 'goal');
          sfx('ding');
          state = 'leave';
          wait = round === 2 ? Infinity : 2.2;
        } else if (wait < -0.8) {
          state = 'over';
          sfx('thud');
          const off = Math.round((x - goal) * 100), spun = round === 2 && Math.abs(Math.abs(off) / 100 - slipped * me.turn) < 0.06;
          fail(spun ? 'Too short! The turns that spun on the ice moved the count, but not the robot.' : `${Math.abs(off)} cm too ${off > 0 ? 'far' : 'short'}. One turn is the way from one blue mark to the next.`);
        }
      },
      progress: () => (Math.max(0, round) + (state === 'leave' && round >= 0 ? 1 : 0)) / 3,
      live(n) {
        n.r = me.turn / (2 * Math.PI);
        n.n = turns;
        n.d = turns * me.turn;
        n.asked = asked;
        n.slipped = slipped;
        n.far = plan[Math.max(0, round)].far;
        n.choosing = Number(state === 'choose');
      },
      frame() {
        const { x } = me.body.pos, inside = state === 'ride' || state === 'drop' || state === 'over', choose = state === 'choose';
        for (const { ghost, face, body } of fleet) {
          ghost.visible = body === me.body && inside;
          face.visible = body === me.body && !inside;
          face.mood = state === 'leave' ? 'happy' : state === 'come' && Math.abs(turns * me.turn - (x - start)) > 0.05 ? 'dizzy' : 'calm';
        }
        if (state === 'over') me.face.visible = true;
        me.ghost.position.set(start + turns * me.turn, 0, me.body.pos.z);
        label.number(turns, 'turns', 1).at(inside ? me.ghost.position : me.body.pos, 0.12);
        label.visible = state !== 'leave';
        counter.set(turns);
        for (let i = 0; i < 12; i++) marks.set(i, printed[i] ?? 0, -0.075, 0.003, i < printed.length ? 1 : 0, QUANTITY.velocity, 1);
        const n = printed.length;
        ahead.visible = choose || inside;
        if (ahead.visible) ahead.set(a.set(STAND, -WALL - 0.03, 0.004), b.set(goal, -WALL - 0.03, 0.004));
        one.visible = oneTurn.visible = choose && n > 1;
        if (one.visible) {
          one.set(a.set(printed[n - 2], -0.1, 0.004), b.set(printed[n - 1], -0.1, 0.004));
          oneTurn.at(a.lerp(b, 0.5).setY(-0.2));
        }
        viz.scene.meshes[frost]!.visible = icy.visible = round === 2;
        icy.at(a.set(start + 0.05, 0.13, 0.01));
        // At a miss the tunnel opens, and everybody sees where the robot really is.
        for (const id of cover) viz.scene.meshes[id]!.visible = state !== 'over';
      },
    };
  },

  *solution(s) {
    const { run } = s;
    for (let round = 0; round < 3; round++) {
      yield s.until(() => run.round() === round && run.choosing());
      const now = run.turns(), more = run.ahead() / run.turn();
      s.say(round < 2 ? `The hatch is ${more.toFixed(1)} marks ahead, and the count says ${now.toFixed(1)}. Add them.` : 'The wheels spun on the ice. The count is wrong, but the marks ahead still fit.');
      yield s.set('count', now + more, 1.4);
      yield s.wait(0.6);
      yield s.tap('go');
      yield s.until(() => !run.choosing());
    }
    yield s.wait(7);
  },
});
