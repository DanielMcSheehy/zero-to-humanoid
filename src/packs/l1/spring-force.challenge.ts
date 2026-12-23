import { bench, defineChallenge, v } from '@kit';

/** One spring gives K newtons per metre. Each shot: how many springs, and where the robot waits. */
const K = 90;
const SHOTS = [
  { springs: 1, at: 0.02 },
  { springs: 1, at: 0.56 },
  { springs: 2, at: 0.56 },
  { springs: 2, at: 0.27 },
] as const;
const REST = -0.55, LONGEST = 0.42; // x of the relaxed cup, and how far it can be pulled back
const TABLE = 0.62, R = 0.05; // height of the track, radius of the ball
const RIM = 0.27; // height of the bucket's rim
const SCALE = 0.007; // m per N

/** One plank of the bucket. The far side is a backboard, higher than the rim. */
const wall = (angle: number) => {
  const a = (angle * Math.PI) / 180, r = 0.135, board = Math.cos(a) > 0.5 ? 0.025 : 0;
  return `<geom type="box" size=".006 .054 ${0.065 + board}" pos="${r * Math.cos(a)} ${r * Math.sin(a)} ${board - 0.065}" euler="0 0 ${angle}" mass=".01" material="mint" friction=".4" priority="1" solref=".025 2"/>`;
};

export default defineChallenge({
  hook: 'The further you pull a spring, the harder it pulls back.',
  goal: 'Shoot four balls into the bucket. Halfway, the spring is doubled.',
  why: 'Many robot joints hide a spring: its stretch tells the robot how hard it is pushing.',
  hints: ['Drag the yellow knob to the left, then let go of the ball.', 'Twice the stretch gives twice the force, and twice the distance.', 'With two springs, pull back only about 0.7 times as far.'],
  camera: { from: [0, -2.6, 1.0], look: [-0.06, 0, 0.42] },
  mat: { size: [2.3, 1] },
  controls: {
    cup: { type: 'handle', label: 'Pull back', at: [REST - 0.06, -0.14, TABLE], x: [REST - LONGEST, REST - 0.02] },
    fire: { type: 'tap', label: 'Let go', key: 'Space' },
  },
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <geom name="track" type="box" size=".255 .09 .012" pos="${REST - 0.215} 0 ${TABLE - R - 0.012}" material="shell" friction="0.001" priority="1"/>
      ${[-0.42, -0.02].map((x) => `<geom class="ghost" type="box" size=".018 .06 ${(TABLE - R - 0.024) / 2}" pos="${REST + x} 0 ${(TABLE - R - 0.024) / 2}" material="graphite"/>`).join('')}
      ${[-1, 1].map((s) => `<geom class="ghost" type="cylinder" size=".013 .045" pos="${REST + 0.03} ${s * 0.1} ${TABLE - 0.02}" material="iron"/>`).join('')}
      ${[1, 2, 3, 4].map((i) => `<geom class="ghost" type="box" size=".002 .091 .0125" pos="${REST - i * 0.1} 0 ${TABLE - R - 0.012}" material="graphite"/>`).join('')}
      <body name="cup" pos="${REST} 0 ${TABLE}">
        <joint name="cup" type="slide" axis="1 0 0" range="${-LONGEST - 0.05} 0" stiffness="${K}" solreflimit=".006 1"/>
        <geom type="box" size=".008 .05 .035" pos="${-R - 0.008} 0 0" mass=".06" material="player"/>
        <geom class="ghost" type="box" size=".03 .006 .012" pos="${-R + 0.02} -.056 0" mass=".01" material="player"/>
        <geom class="ghost" type="box" size=".03 .006 .012" pos="${-R + 0.02} .056 0" mass=".01" material="player"/>
      </body>
      <body name="ball" pos="${REST} 0 ${TABLE}"><freejoint/><geom type="sphere" size="${R}" mass=".5" material="steel" friction=".001" solref=".01 1"/></body>
      <body name="robot" mocap="true" pos="${SHOTS[0].at} 0 ${RIM}">
        ${[0, 45, 90, 135, 180, 225, 270, 315].map(wall).join('')}
        <geom type="cylinder" size=".13 .006" pos="0 0 -.125" material="mint" friction="1" priority="1" solref=".03 2"/>
        <geom class="ghost" type="box" size=".08 .06 .05" pos="0 0 -.185" material="shell"/>
        <geom class="ghost" type="cylinder" size=".05 .016" pos="0 0 -.25" material="graphite"/>
      </body>
    </worldbody>
    <actuator><position name="hand" joint="cup" kp="6000" dampratio="1.2"/></actuator>`),
  start({ sim, controls, viz, hud, tell, sfx }) {
    const cup = sim.joint('cup'), hand = sim.actuator('hand'), cupBody = sim.body('cup'), ball = sim.body('ball'), robot = sim.body('robot');
    const { cup: knob, fire } = controls;
    const face = viz.face(robot, v(0, -0.062, -0.185), 0.066);
    const bucket = viz.zone('disc', v(0.12, 0, 0.055), v(SHOTS[0].at, 0, RIM - 0.062));
    const springs = [-1, 1].map((s) => [viz.spring('steel', { radius: 0.014, turns: 12 }), viz.spring('steel', { radius: 0.014, turns: 12 }), s] as const);
    const force = viz.arrow('force', { scale: SCALE, unit: 'N', width: 0.014 });
    const stretch = viz.line('signal');
    const trail = viz.trail('velocity', { every: 0.03, beads: 40, size: 0.01 });
    const gauge = hud.gauge({ label: 'Spring force', unit: 'N', min: 0, max: 80, color: 'force' });
    const kg = hud.gauge({ label: 'Stretch', unit: 'm', min: 0, max: LONGEST, digits: 2, color: 'signal' });
    const a = v(0, 0, 0), b = v(0, 0, 0), f = v(0, 0, 0), seat = v(0, 0, 0), magnet = v(0, 0, 0), stand = v(SHOTS[0].at, 0, RIM);
    const kp = 6000, gain = 10 * hand.id;
    const pulls = [0, 0, 0, 0]; // m, the stretch that hit the bucket
    let shot = 0, t = 0, rested = 0, pulled = 0;
    let phase: 'pull' | 'fly' = 'pull';

    /** The hand holds the cup, or lets the spring have it. */
    const grip = (on: boolean) => {
      const { actuator_gainprm: g, actuator_biasprm: bias } = sim.model;
      g[gain] = on ? kp : 0;
      bias[gain + 1] = on ? -kp : 0;
      bias[gain + 2] = on ? -120 : 0;
    };
    const load = () => {
      phase = 'pull';
      t = 0;
      sim.model.jnt_stiffness[cup.id] = K * SHOTS[shot].springs;
      cup.pos = cup.vel = 0;
      hand.ctrl = 0;
      grip(true);
      ball.place(seat);
      face.mood = 'calm';
    };
    seat.x = REST;
    seat.z = TABLE + 0.001;
    load();

    return {
      shot: () => shot,
      ready: () => phase === 'pull' && t > 0.3,
      stretch: () => -cup.pos,
      step(dt) {
        t += dt;
        if (shot === SHOTS.length) return;
        const { springs: n, at } = SHOTS[shot];
        stand.x += Math.max(-0.9 * dt, Math.min(0.9 * dt, at - stand.x));
        robot.place(stand);
        bucket.pos.x = stand.x;
        const goal = knob.value.x - REST;
        fire.enabled = phase === 'pull' && t > 0.3 && stand.x === at && Math.abs(goal - cup.pos) < 0.02;
        if (phase === 'pull') {
          hand.ctrl += Math.max(-0.7 * dt, Math.min(0.7 * dt, goal - hand.ctrl));
          // A weak magnet keeps the ball in the cup until the cup is let go.
          magnet.x = -4;
          ball.push(magnet);
          magnet.x = 4;
          cupBody.push(magnet);
          if (!fire.value) return;
          phase = 'fly';
          t = rested = 0;
          pulled = -cup.pos;
          grip(false);
          trail.clear();
          sfx('whoosh');
          return;
        }
        const { pos } = ball;
        if (pos.x > REST + 0.02) trail.add(pos, dt);
        rested = bucket.contains(pos) ? rested + dt : 0;
        if (rested > 0.25) {
          viz.pop('In!', stand, 'goal');
          sfx('ding');
          face.mood = 'happy';
          pulls[shot] = pulled;
          if (++shot === SHOTS.length) return;
          if (SHOTS[shot].springs > n) tell('A second spring beside the first: double force at the same stretch.');
          return load();
        }
        if (t > 0.3 && pos.z < R + 0.02 && t < 5) {
          const short = pos.x < at;
          viz.pop(short ? 'Too short' : 'Too far', pos, 'danger');
          sfx('thud', 0.6);
          face.mood = 'worried';
          t = 5;
        }
        if (t > 5.7 || (t > 2.5 && t < 5)) load();
      },
      progress: () => shot / SHOTS.length,
      live(n) {
        const { springs: count, at } = SHOTS[Math.min(shot, SHOTS.length - 1)];
        n.k = K * count;
        n.x = Math.max(0, -cup.pos);
        n.F = n.k * n.x;
        n.springs = count;
        n.away = at - REST;
        n.left = SHOTS.length - shot;
        n.one = pulls[1];
        n.two = pulls[2];
      },
      frame() {
        const n = SHOTS[Math.min(shot, SHOTS.length - 1)].springs, x = cupBody.pos.x;
        a.z = b.z = TABLE - 0.005;
        for (const [one, two, side] of springs) {
          a.x = REST + 0.03;
          b.x = x - 0.045;
          a.y = side * 0.1;
          b.y = side * 0.062;
          one.set(a, b);
          two.visible = n > 1;
          if (n < 2) continue;
          a.z = b.z = TABLE + 0.03;
          two.set(a, b);
          a.z = b.z = TABLE - 0.005;
        }
        const newtons = -K * n * cup.pos;
        f.x = newtons;
        a.x = x;
        a.y = 0;
        a.z = TABLE + 0.13;
        force.set(a, f);
        gauge.set(newtons);
        kg.set(-cup.pos);
        a.x = REST;
        b.x = x;
        a.y = b.y = -0.16;
        a.z = b.z = TABLE - 0.1;
        stretch.visible = -cup.pos > 0.01;
        if (stretch.visible) stretch.set(a, b);
      },
    };
  },
  *solution(s) {
    s.say('A small stretch, a small force: too short.');
    yield s.set('cup', [REST - 0.1, 0, 0], 0.8);
    yield s.wait(0.4);
    yield s.tap('fire');
    yield s.wait(0.6);
    yield s.until(() => s.run.ready());
    for (const [back, text] of [
      [0.16, 'Stretch the spring further.'],
      [0.33, 'Twice as far away: twice the stretch.'],
      [0.24, 'Two springs pull twice as hard, so stretch them less.'],
      [0.175, 'Closer: less stretch, less force.'],
    ] as const) {
      const before = s.run.shot();
      s.say(text);
      yield s.set('cup', [REST - back, 0, 0], 1.2);
      yield s.wait(1);
      yield s.tap('fire');
      yield s.until(() => s.run.shot() > before);
    }
  },
});
