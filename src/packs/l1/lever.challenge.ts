import { bench, defineChallenge, v } from '@kit';

/** Steel balls in the order they come, each with the height (m) of the robot's tray for it. With the lift: 31, 75 and 144 N. */
const BALLS = [
  { name: 'light', kg: 1.5, r: 0.036, tray: 0.46 },
  { name: 'medium', kg: 6, r: 0.057, tray: 0.36 },
  { name: 'heavy', kg: 13, r: 0.073, tray: 0.326 },
] as const;
const HAND = 60; // N, the most the player can pull
const SCALE = 0.005; // m per N, the same for both force arrows
const LOAD = -0.5; // x of the lift
const SPAN = 1.5; // from the lift to the grip
const PIVOT = 0.2; // height of the pivot
const START = 0.7; // from the lift to the pivot at the start: easy to pull, but too low for the first ball
const TRAY = LOAD - 0.305; // x of the robot

export default defineChallenge({
  hook: 'You pull with 60 newtons (N), enough for 6 kg. The last load is 144 N.',
  goal: 'Pull the plank down to lift each ball into the green tray.',
  why: 'A robot arm is a lever too: a longer one reaches further and moves faster, but its motors must work harder.',
  hints: ['Drag the yellow pivot, then pull again.', 'Too low? Move the pivot away from the ball. Too heavy? Move it closer.', 'Pivot to ball: about 0.9 m, then 0.6 m, then 0.35 m.'],
  camera: { from: [0, -2.35, 1.1], look: [0, 0, 0.32] },
  mat: { size: [2.3, 1.2] },
  controls: {
    hand: { type: 'grab', label: 'Pull', bodies: { plank: 'Plank' }, maxForce: HAND, arrowScale: SCALE },
    pivot: { type: 'handle', label: 'Pivot', at: [LOAD + START, -0.2, 0.03], x: [LOAD + 0.28, LOAD + 1.1], geoms: ['wedge', 'axle'] },
  },
  // The plank turns on the pivot and slides through it, so that it stays under the lift when the pivot moves.
  // Force times arm must be true for the numbers on the screen. So the plank weighs next to nothing (armature, inertia
  // without weight, keeps it calm), and its round tip pushes a flat plate, which sends the force straight down.
  mjcf: bench(`
    <default>
      <default class="ghost"><geom contype="0" conaffinity="0"/></default>
      <default class="slick">
        <geom condim="1" priority="1"/>
        <default class="push"><geom contype="2" conaffinity="2" solref=".004 1"/></default>
      </default>
    </default>
    <worldbody>
      <body name="pivot" pos="${LOAD + START} 0 0">
        <joint name="pivot" type="slide" axis="1 0 0"/>
        <geom name="wedge" class="ghost" type="box" size=".07 .09 .02" pos="0 0 .02" mass="2" material="player"/>
        <geom class="ghost" type="box" size=".02 .012 .09" pos="0 -.065 .11" material="player"/>
        <geom class="ghost" type="box" size=".02 .012 .09" pos="0 .065 .11" material="player"/>
        <geom name="axle" class="ghost" type="cylinder" size=".022 .085" pos="0 0 ${PIVOT}" euler="90 0 0" material="graphite"/>
        <body name="plank" pos="${SPAN - START} 0 ${PIVOT}">
          <joint name="tilt" axis="0 1 0" pos="${START - SPAN} 0 0" armature="2" damping="1"/>
          <joint name="along" type="slide" axis="1 0 0" armature="10"/>
          <geom class="slick" type="box" size="${SPAN / 2 + 0.02} .045 .012" pos="${0.02 - SPAN / 2} 0 0" mass=".05" material="wood"/>
          <geom name="tip" class="push" type="sphere" size=".03" pos="${-SPAN} 0 0" mass=".005" material="steel"/>
          <geom name="foot" type="cylinder" size=".03 .02" pos="0 0 -.03" mass=".005" material="rubber"/>
          <geom class="ghost" type="sphere" size=".035" pos="0 0 .04" mass=".005" material="player"/>
        </body>
      </body>
      <body name="lift" pos="${LOAD} 0 .11">
        <joint name="lift" type="slide" axis="0 0 1" range="0 .5" damping="40"/>
        <geom class="push" type="box" size=".045 .04 .005" pos=".015 0 -.007" mass=".35" material="steel"/>
        <geom type="box" size=".092 .085 .008" pos="0 0 .044" euler="0 -5 0" mass="1" material="sky"/>
        <geom type="box" size=".092 .005 .014" pos="0 -.085 .056" mass=".1" material="sky"/>
        <geom type="box" size=".092 .005 .014" pos="0 .085 .056" mass=".1" material="sky"/>
        <geom class="ghost" type="cylinder" size=".016 .02" pos="0 0 .025" mass=".05" material="iron"/>
        <geom class="ghost" type="box" size=".03 .022 .03" pos="0 .11 .044" mass=".05" material="iron"/>
      </body>
      <geom class="ghost" type="box" size=".014 .01 .31" pos="${LOAD} .11 .31" material="steel"/>
      <geom class="push" type="box" size=".04 .05 .019" pos="${LOAD} 0 .019" material="stone"/>
      <body name="robot" mocap="true" pos="${TRAY} 0 ${BALLS[0].tray}">
        <geom class="slick" type="box" size=".2 .12 .14" pos="0 0 -.16" material="shell"/>
        <geom class="slick" type="box" size=".005 .12 .15" pos=".2 0 -.15" material="mint"/>
        <geom type="box" size=".195 .12 .004" pos="0 0 -.014" euler="0 -2 0" material="mint"/>
        <geom type="box" size=".005 .12 .03" pos="-.2 0 0" material="mint"/>
        <geom type="box" size=".2 .005 .03" pos="0 -.12 0" material="mint"/>
        <geom type="box" size=".2 .005 .03" pos="0 .12 0" material="mint"/>
      </body>
      <geom class="slick" type="box" size=".206 .13 .075" pos="${TRAY} 0 .075" material="graphite"/>
      <geom type="box" size=".28 .05 .03" pos=".5 .42 .03" material="stone"/>
      <geom type="capsule" size=".008" fromto=".24 .39 .066 .76 .39 .066" material="steel"/>
      <geom type="capsule" size=".008" fromto=".24 .45 .066 .76 .45 .066" material="steel"/>
      ${BALLS.map(({ name, kg, r }, i) => `<body name="${name}" pos="${0.3 + 0.19 * i} .42 ${0.066 + Math.sqrt((r + 0.008) ** 2 - 0.03 ** 2)}">
        <freejoint/><geom type="sphere" size="${r}" mass="${kg}" material="steel"/>
      </body>`).join('')}
    </worldbody>
    <equality><joint joint1="along" joint2="pivot" polycoef="0 -1 0 0 0" solref=".004 1"/></equality>
    <actuator><position name="pivot" joint="pivot" kp="20000" dampratio="1"/></actuator>`),

  start({ sim, controls, viz, tell, sfx }) {
    const hand = controls.hand.value, knob = controls.pivot.value;
    const pivot = sim.body('pivot'), servo = sim.actuator('pivot'), plank = sim.body('plank'), foot = sim.geom('foot'), tip = sim.geom('tip');
    const lift = sim.joint('lift'), carriage = sim.body('lift'), robot = sim.body('robot'), floor = sim.geom('floor');
    const balls = BALLS.map((ball) => ({ ...ball, body: sim.body(ball.name) }));

    const face = viz.face(robot, v(0, -0.122, -0.1), 0.07);
    const zone = viz.zone('box', v(0.18, 0.11, 0.055), v(TRAY, 0, 0));
    const weight = viz.arrow('force', { scale: SCALE, unit: 'N with lift', labelAt: 'tail' });
    const height = viz.line('goal', { width: 0.005 });
    const loadArm = viz.line('signal', { measure: true }), handArm = viz.line('signal', { measure: true });

    sim.joint('tilt').pos = -Math.asin((PIVOT - 0.068) / START); // starts with the lift on its tip
    const seat = v(LOAD, 0, 0), tray = v(TRAY, 0, BALLS[0].tray), down = v(0, 0, 0), top = v(0, 0, 0);
    const a = v(0, -0.2, 0.012), p = v(0, -0.2, 0.012), b = v(0, -0.2, 0.012);
    const near = v(LOAD - 0.1, -0.1, 0), far = v(LOAD + 0.1, -0.1, 0);
    let turn = 0, loaded = false, stuck = 0;
    const last = { a: 0, b: 0, W: 0 }; // the lever when the last ball reached its tray

    return {
      step(dt) {
        controls.pivot.enabled = hand.body === null; // first build, then pull
        // The grip swings in an arc. The hand stays straight below it, so that all its force turns the plank.
        hand.target.setX(hand.point.x).setY(hand.point.y);
        const goal = knob.x - (LOAD + START);
        servo.ctrl += Math.max(-dt, Math.min(dt, goal - servo.ctrl)); // at most 1 m/s
        if (turn === balls.length) return;

        const { body, r, kg, tray: goalZ } = balls[turn];
        const drop = goalZ - tray.z;
        tray.z += Math.max(-0.12 * dt, Math.min(0.12 * dt, drop));
        robot.place(tray);
        zone.pos.z = tray.z + 0.04;

        // The next ball comes when the lift is down, and comes back if it was thrown off.
        if (loaded ? sim.touching(body, floor) : drop === 0 && lift.pos < 0.01) {
          seat.z = lift.pos + 0.175 + r;
          body.place(seat);
          viz.puff(seat, undefined, { count: 8 });
          sfx('pop');
          loaded = true;
        }

        const stalled = hand.force.length() > 0.97 * HAND && plank.vel.length() < 0.005;
        const trouble = !loaded ? drop === 0 && 'Let go: the next ball is waiting.'
          : sim.touching(foot, floor) ? 'All the way down, but the ball is still too low.'
          : stalled && `Stuck: ${HAND} N is not enough here.`;
        stuck = hand.body && trouble ? stuck + dt : 0;
        if (trouble && stuck > 1) {
          tell(trouble);
          stuck = -4;
        }

        if (loaded && zone.contains(body.pos)) {
          viz.pop(`${kg} kg!`, body.pos, 'goal');
          sfx('ding');
          loaded = false;
          last.a = pivot.pos.x - tip.pos.x;
          last.b = (hand.body ? hand.point.x : plank.pos.x) - pivot.pos.x;
          last.W = 9.81 * (body.mass + carriage.mass);
          turn++;
        }
      },
      progress: () => turn / balls.length,
      live(n) {
        n.a = pivot.pos.x - tip.pos.x;
        n.b = (hand.body ? hand.point.x : plank.pos.x) - pivot.pos.x;
        n.W = 9.81 * (balls[Math.min(turn, balls.length - 1)].body.mass + carriage.mass);
        n.ratio = n.a / n.b;
        n.F = n.W * n.ratio; // the pull that it needs, straight down
        n.last_a = last.a;
        n.last_b = last.b;
        n.last_W = last.W;
      },
      frame() {
        face.mood = !loaded ? 'happy' : stuck !== 0 ? 'worried' : 'calm';
        a.x = tip.pos.x;
        p.x = pivot.pos.x;
        b.x = hand.body ? hand.point.x : plank.pos.x;
        loadArm.set(a, p);
        handArm.set(p, b);
        near.z = far.z = tray.z + 0.018; // the rim of the lift must reach this line
        height.set(near, far);
        weight.visible = loaded;
        if (!loaded) return;
        const { body, r } = balls[turn];
        down.z = -9.81 * (body.mass + carriage.mass);
        weight.set(top.copy(body.pos).setZ(body.pos.z + r - down.z * SCALE), down);
      },
    };
  },

  *solution(s) {
    const lift = s.sim.joint('lift');
    s.say('Easy to pull, but the ball stays too low.');
    yield s.wait(1.5);
    yield s.drag('hand', 'plank', [0.9, 0, 0], 1.5);
    yield s.wait(1.5);
    yield s.drop('hand');
    for (const [arm, text] of [
      [0.9, 'Longer arm on the ball side: more height, more force.'],
      [0.6, 'A heavier ball: shorten its arm.'],
      [0.36, 'Very heavy: a very short arm. Little force, a long pull.'],
    ] as const) {
      s.say(text);
      yield s.set('pivot', [LOAD + arm, 0, 0], 1.5);
      yield s.until(() => lift.pos < 0.01);
      yield s.wait(1.5);
      yield s.drag('hand', 'plank', [0.9, 0, 0], 2);
      yield s.wait(2.5);
      yield s.drop('hand');
    }
  },
});
