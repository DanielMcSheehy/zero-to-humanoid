import { bench, defineChallenge, v } from '@kit';
import { levels } from '../../curriculum/index.ts';
import { LEVEL_COLOR } from '../../viz/palette.ts';
import { Humanoid, RobotFace, humanoid } from '../../kits/legged/index.ts';

/** One gate for each level: where its middle is, and which motors and parts take the colour of the level there. */
const GATES = [
  { y: 0, parts: ['left_foot', 'right_foot'] },
  { y: 0.2, parts: ['left_ankle_pitch', 'right_ankle_pitch'] },
  { y: 0.3, parts: ['left_knee', 'right_knee'] },
  { y: 0.15, parts: ['left_hip_pitch', 'right_hip_pitch'] },
  { y: -0.15, parts: ['neck_yaw'] },
  { y: -0.3, parts: ['waist'] },
  { y: -0.2, parts: ['left_hip_roll', 'right_hip_roll'] },
  { y: 0.05, parts: ['left_hand', 'right_hand', 'left_elbow', 'right_elbow'] },
  { y: 0, parts: ['left_shoulder_pitch', 'right_shoulder_pitch'] },
] as const;
const gateX = (i: number) => -4 + i;
const START = -4.9, STAGE = 5.35, HALF = 0.5; // half the width of a gate
const HIGH = 1.52;
/** A gate this far behind the robot sinks away, or it would stand in the view. */
const BEHIND = 0.8, SINK = 2.4;
/** The robot turns to the viewer at the end. */
const TO_VIEWER = -2.75;
/** The crowd: along both sides, and behind the stage. `turn` in degrees. */
const FANS = [
  ...Array.from({ length: 18 }, (_, i) => ({ x: -3.5 + Math.floor(i / 2) * 1.06, y: i % 2 ? -1.18 : 1.18, turn: i % 2 ? -120 : -50 })),
  ...[-0.9, -0.45, 0, 0.45, 0.9].map((y) => ({ x: 6.1, y, turn: -90 - 20 * y })),
];
const COATS = ['mint', 'sky', 'rose', 'shell', 'wood'];

const rgb = (color: number) => [16, 8, 0].map((shift) => (((color >> shift) & 255) / 255).toFixed(3)).join(' ');
const between = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** The end of the game, after all levels: see `main.ts`. The robot is the one that level 9 is about. */
export default defineChallenge({
  hook: '179 challenges ago, this was a wrench and three bolts.',
  goal: 'Walk your humanoid through all nine gates, and up to the green stage.',
  why: 'Balance, joints, motors, power, senses, control, steps and hands: a real humanoid is all of it at once, just like yours.',
  hints: ['Push the stick up to walk ahead. Left and right bend the way.', 'Missed a gate? Pull the stick back and go through it again.', 'Aim for the middle of the next gate, then stop on the green stage.'],
  simplified: 'The robot knows its own position and speed exactly, and the gates are only drawn.',
  camera: { from: [START - 3.1, -1.5, 2.15], look: [START + 1.1, 0, 0.62], follow: 'torso' },
  mat: { size: [12.8, 3.1], grid: 0.25 },
  controls: { walk: { type: 'pad', label: 'Walk', keys: 'arrows' } },

  mjcf: bench(`${humanoid({ x: START })}
<worldbody>
  ${GATES.map(({ y }, i) => `<body name="gate_${i}" mocap="true" pos="${gateX(i)} ${y} 0">${[
    `name="left_${i}" size=".03 .03 ${HIGH / 2}" pos="0 ${HALF} ${HIGH / 2}"`,
    `name="right_${i}" size=".03 .03 ${HIGH / 2}" pos="0 ${-HALF} ${HIGH / 2}"`,
    `name="top_${i}" size=".035 ${HALF + 0.03} .05" pos="0 0 ${HIGH}"`,
  ].map((geom) => `<geom type="box" ${geom} contype="0" conaffinity="0" material="shell"/>`).join('')}</body>`).join('')}
  ${FANS.map(({ x, y, turn }, i) => `<body name="fan_${i}" pos="${x} ${y} .1" euler="0 0 ${turn}">
    <joint name="hop_${i}" type="slide" axis="0 0 1"/>
    <geom type="box" size=".08 .07 .075" mass=".5" material="${COATS[(i + (i >> 1)) % COATS.length]}"/>
    <geom type="cylinder" size=".008 .03" pos="0 0 .1" mass=".01" material="steel"/>
    <geom type="sphere" size=".018" pos="0 0 .135" mass=".01" rgba="${rgb(LEVEL_COLOR[i % 9])} 1"/>
    <geom type="cylinder" size=".03 .012" pos="0 0 -.085" mass=".05" material="graphite"/>
  </body>`).join('')}
</worldbody>`),

  start({ sim, controls, viz, tell, fail, sfx, hold }) {
    const robot = new Humanoid(sim), face = new RobotFace(viz, robot);
    const stage = viz.zone('disc', v(0.42, 0, 0.02), v(STAGE, 0, 0.02));
    const fans = FANS.map((fan, i) => ({ ...fan, hop: sim.joint(`hop_${i}`), face: viz.face(sim.body(`fan_${i}`), v(0, -0.071, 0.01), 0.05) }));
    const gates = GATES.map(({ y }, i) => ({ body: sim.body(`gate_${i}`), at: v(gateX(i), y, 0) }));
    const signs = GATES.map(({ y }, i) => viz.label(levels[i].name, 'signal').at(v(gateX(i), y, HIGH + 0.02)));
    const arms = (['left', 'right'] as const).map((side) => ({ raise: robot.motor(`${side}_shoulder_pitch`), out: robot.motor(`${side}_shoulder_roll`), elbow: robot.motor(`${side}_elbow`) }));
    const up = hold(1), above = v(0, 0, 0);
    let passed = 0, before = START, missed = false, arrived = false, cheer = 0, progress = 0;

    const steer = (heading: number, speed: number) => {
      const off = between(heading - robot.yaw);
      robot.command.turn = Math.max(-0.8, Math.min(0.8, 3 * off));
      robot.command.forward = speed * Math.max(0, Math.cos(off)) ** 2;
    };
    const party = () => {
      steer(TO_VIEWER, 0);
      if (Math.abs(between(TO_VIEWER - robot.yaw)) > 0.5) return;
      cheer += sim.dt;
      const k = Math.min(1, cheer / 0.8), wave = 0.35 * Math.sin(7 * cheer);
      for (const { raise, out, elbow } of arms) {
        raise.target = -2.7 * k;
        out.target = 0.35 * k;
        elbow.target = -(0.5 + wave) * k;
      }
    };
    return {
      robot,
      passed: () => passed,
      step() {
        const { x, y } = controls.walk.value, { com } = robot, push = Math.min(1, Math.hypot(x, y));
        if (arrived) party();
        else if (push > 0.05) steer(Math.atan2(-x, y), 0.9 * push);
        else robot.command.turn = robot.command.forward = 0;
        robot.step();
        if (robot.fallen) return fail('It fell. Even the best robots do. Up again!');
        if (Math.abs(com.x) > 6.3 || Math.abs(com.y) > 1.5) return fail('It walked off the mat, and out into the world.');

        const gate = GATES[passed];
        if (gate) {
          const gx = gateX(passed);
          if (before < gx && com.x >= gx) {
            if (Math.abs(com.y - gate.y) < HALF - 0.05) {
              const color = LEVEL_COLOR[passed];
              for (const part of ['left', 'right', 'top']) viz.tint(`${part}_${passed}`, color, 0.35);
              for (const part of gate.parts) viz.tint(part, color, 0.25);
              signs[passed].text = `${levels[passed].name} ✓`;
              sfx('ding');
              passed++;
              if (passed === GATES.length) tell('All nine. Now up to the green stage.');
            } else missed = true;
          }
          if (missed && com.x > gx + 0.4) {
            missed = false;
            tell(`Past the ${levels[passed].name.toLowerCase()} gate. Pull back, then go through it.`);
          }
        } else if (!arrived && stage.contains(above.copy(com).setZ(0.02))) {
          arrived = true;
          controls.walk.enabled = false;
          sfx('whoosh');
        }
        before = com.x;
        for (let i = 0; i < passed; i++) {
          const { body, at } = gates[i];
          if (at.z > -HIGH - 0.1 && com.x > at.x + BEHIND) {
            at.z -= SINK * sim.dt;
            body.place(at);
          }
        }
        for (const { x: at, hop } of fans) {
          if ((arrived || Math.abs(at - com.x) < 0.8) && hop.pos < 0.001 && hop.vel < 0.05) hop.vel = 0.9 + (0.5 * ((at * 7.3 + sim.time * 5) % 1 + 1)) / 2;
        }
        progress = (passed + up(cheer > 0.8)) / (GATES.length + 1);
      },
      progress: () => progress,
      frame() {
        face.update();
        if (passed > 0) face.face.mood = 'happy';
        stage.fill = arrived ? 1 : 0;
        for (const fan of fans) fan.face.mood = arrived || fan.x < robot.com.x ? 'happy' : 'calm';
        signs.forEach((sign, i) => {
          const ahead = gateX(i) - robot.com.x;
          sign.visible = ahead > -0.2 && ahead < 2.2 && !arrived;
        });
      },
    };
  },

  *solution(s) {
    const { robot } = s.run;
    s.say('Every step catches a fall. Nobody holds this robot.');
    for (let i = 0; i <= GATES.length; i++) {
      const x = i < GATES.length ? gateX(i) : STAGE, y = i < GATES.length ? GATES[i].y : 0;
      const dx = x + 0.1 - robot.com.x, dy = y - robot.com.y, far = Math.hypot(dx, dy);
      yield s.set('walk', { x: -dy / far, y: dx / far }, 0.2);
      if (i === 3) s.say('Joints, motors, power: every part comes from one of your levels.');
      if (i === 6) s.say('Its senses feel each step, and its reflexes correct the next.');
      yield s.until(() => robot.com.x > x - (i === GATES.length ? 0.2 : -0.02));
    }
    s.say('From three bolts to this. Take a bow!');
    yield s.wait(6);
  },
});
