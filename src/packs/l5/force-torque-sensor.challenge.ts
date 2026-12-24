import { MathUtils } from 'three';
import { bench, defineChallenge, v } from '@kit';

/** The screws in turn. `tight`: the green range in N m. `crack`: the push in N that its plate cannot take. */
const SCREWS = [
  { x: -0.34, tight: [1, 1.4], crack: Infinity, top: 'wood' },
  { x: 0, tight: [2, 2.5], crack: Infinity, top: 'steel' },
  { x: 0.34, tight: [0.9, 1.25], crack: 34, top: 'glass' },
] as const;
const TOP = 0.12, OUT = 0.016; // m: top of the plates, and how far a loose screw stands out
const TURNS = 3, SEAT = TURNS * 2 * Math.PI; // turns until the head sits on the plate
const RUN = 0.35, RISE = 0.75; // N m to turn a loose screw, and N m more per radian once it is seated
const GRIP = 0.05; // m: twist the bit can pass on per newton of push, before it slips out
const FREE = 0.012, ARM = 2200; // m of air under the bit, and N/m: how stiff the arm is
const SPIN = 3.8; // rad/s
const HAND = TOP + OUT + 0.028 + FREE; // height of the tip of the bit

export default defineChallenge({
  hook: 'A light push, and the bit slips. A strong one, and the glass cracks.',
  goal: 'Tighten each screw until its twist is in the green range, then stop.',
  why: 'A sensor in the wrist feels push and twist, so a robot can screw, plug in and polish without breaking parts.',
  hints: [
    'The bit only passes on twist while you push. More twist needs more push.',
    'The screw sinks away from the hand, so the push fades. Keep lowering the hand.',
    'About 24 N on wood, 45 N on steel, 21 N on glass: there the bit slips in the green range.',
  ],
  simplified: 'The friction of each screw thread is a computed value. The push, the twist and the slipping are simulated.',
  camera: { from: [0, -1.5, 0.78], look: [0, 0, 0.22] },
  mat: { size: [1.3, 0.7] },
  controls: {
    lower: { type: 'slider', label: 'Lower the hand', min: 0, max: 60, value: 0, step: 0.5, unit: 'mm', keys: ['ArrowUp', 'ArrowDown'] },
    turn: { type: 'toggle', label: 'Turn', key: 'Space' },
  },
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      ${SCREWS.map(({ x, top }, i) => `
        <geom class="ghost" type="box" size=".13 .11 ${TOP / 2 - 0.01}" pos="${x} 0 ${TOP / 2 - 0.01}" material="stone"/>
        <geom name="plate${i}" class="ghost" type="box" size=".13 .11 .01" pos="${x} 0 ${TOP - 0.01}" material="${top}"/>
        <body name="screw${i}" pos="${x} 0 ${TOP + OUT}" gravcomp="1">
          <joint name="sink${i}" type="slide" axis="0 0 1" armature=".05"/>
          <joint name="screw${i}" axis="0 0 1" armature=".0015" damping=".002" frictionloss="${RUN}" solimpfriction=".99 .99 .001"/>
          <geom name="head${i}" type="cylinder" size=".045 .014" pos="0 0 .014" mass=".1" contype="2" conaffinity="2" solref=".004 1" material="brass"/>
          <geom name="slot${i}" class="ghost" type="box" size=".04 .006 .001" pos="0 0 .0284" mass=".001" material="graphite"/>
          <geom class="ghost" type="cylinder" size=".018 .02" pos="0 0 -.02" mass=".02" material="steel"/>
        </body>`).join('')}
      ${[-1, 1].map((s) => `<geom class="ghost" type="box" size=".015 .015 .3" pos="${s * 0.56} .16 .3" material="graphite"/>`).join('')}
      <geom class="ghost" type="capsule" size=".014" fromto="-.56 .16 .59 .56 .16 .59" material="steel"/>
      <body name="hand" pos="${SCREWS[0].x} 0 ${HAND}" gravcomp="1">
        <joint name="along" type="slide" axis="1 0 0" armature="1"/>
        <joint name="lower" type="slide" axis="0 0 1" armature="1"/>
        <geom class="ghost" type="box" size=".075 .06 .06" pos="0 0 .37" mass=".5" material="shell"/>
        <geom class="ghost" type="box" size=".03 .055 .03" pos="0 .11 .43" mass=".1" material="graphite"/>
        <geom class="ghost" type="cylinder" size=".04 .03" pos="0 0 .285" mass=".2" material="graphite"/>
        <body name="spindle" pos="0 0 .24" gravcomp="1">
          <joint name="spindle" axis="0 0 1" armature=".004"/>
          <geom class="ghost" type="cylinder" size=".03 .015" mass=".05" material="iron"/>
          <body name="driver" pos="0 0 -.03" gravcomp="1">
            <site name="wrist" pos="0 0 .01"/>
            <geom class="ghost" type="cylinder" size=".045 .012" mass=".05" material="sky"/>
            ${[0, 120, 240].map((a) => `<geom class="ghost" type="box" size=".012 .006 .013" pos="${0.042 * Math.cos(MathUtils.degToRad(a))} ${0.042 * Math.sin(MathUtils.degToRad(a))} 0" euler="0 0 ${a}" mass=".002" material="graphite"/>`).join('')}
            <geom class="ghost" type="cylinder" size=".014 .08" pos="0 0 -.095" mass=".08" material="steel"/>
            <geom class="ghost" type="box" size=".034 .005 .014" pos="0 0 -.194" mass=".02" material="steel"/>
            <geom name="bit" type="sphere" size=".014" pos="0 0 -.196" mass=".02" contype="2" conaffinity="2" condim="4" friction=".3 ${GRIP} .0001" priority="1" solref=".004 1" group="3"/>
          </body>
        </body>
      </body>
    </worldbody>
    <equality>${SCREWS.map((_, i) => `<joint joint1="sink${i}" joint2="screw${i}" polycoef="0 ${OUT / SEAT} 0 0 0" solref=".004 1" solimp=".99 .999 .001"/>`).join('')}</equality>
    <actuator>
      <position name="along" joint="along" kp="600" dampratio="1"/>
      <position name="lower" joint="lower" kp="${ARM}" dampratio="1.2"/>
      <velocity name="spindle" joint="spindle" kv="1.5" forcerange="-5 5"/>
    </actuator>
    <sensor><force name="force" site="wrist"/><torque name="torque" site="wrist"/></sensor>`),

  start({ sim, controls, viz, hud, ros, tell, sfx }) {
    const along = sim.actuator('along'), lower = sim.actuator('lower'), motor = sim.actuator('spindle');
    const spindle = sim.joint('spindle'), hand = sim.body('hand'), wrist = sim.site('wrist'), bit = sim.geom('bit');
    const force = sim.sensor('force'), torque = sim.sensor('torque');
    const screws = SCREWS.map((screw, i) => ({
      ...screw, joint: sim.joint(`screw${i}`), sink: sim.joint(`sink${i}`), head: sim.geom(`head${i}`), body: sim.body(`screw${i}`),
      dof: sim.model.jnt_dofadr[sim.joint(`screw${i}`).id],
      label: viz.label(`${screw.tight[0]} to ${screw.tight[1]} N·m`, 'goal').at(v(screw.x, -0.13, 0.02)),
    }));

    const tare = 9.81 * sim.body('driver').mass; // the tool's own weight, taken off as on a real sensor
    const node = ros.node('/force_torque_sensor_broadcaster');
    const wrench = node.publisher('/force_torque_sensor_broadcaster/wrench', 'geometry_msgs/msg/WrenchStamped');
    wrench.msg.header.frame_id = 'tool0';
    node.timer(0.01, () => {
      const { force: f, torque: t } = wrench.msg.wrench;
      f.x = force.at(0); f.y = force.at(1); f.z = force.at(2) - tare;
      t.x = torque.at(0); t.y = torque.at(1); t.z = torque.at(2);
      wrench.publish();
    });

    const twists = hud.plot({ label: 'Twist at the wrist', unit: 'N·m', min: 0, max: 3, seconds: 6, lines: [{ label: 'measured', color: 'torque' }, { label: 'from', color: 'goal' }, { label: 'too much', color: 'danger' }] });
    const pushes = hud.gauge({ label: 'Push at the wrist', unit: 'N', min: 0, max: 80, color: 'force' });
    const pushArrow = viz.arrow('force', { scale: 0.004, unit: 'N', width: 0.013, labelAt: 'tail' }), twistArrow = viz.twist('torque', { full: 2.5, radius: 0.09 });
    const face = viz.face(hand, v(0, -0.062, 0.37), 0.06);
    const from = v(0, 0, 0), down = v(0, 0, 0), axis = v(0, 0, 0), sparks = v(0, 0, 0.4);
    let turn = 0, push = 0, twist = 0, peak = 0, still = 0, slip = 0, slipTold = -9, sad = 0, waiting = 0, lift = false, idle = 0;
    const pushed = SCREWS.map(() => 0); // newtons on each screw at its strongest twist, for the lesson

    const spoil = (why: string) => {
      tell(why);
      sfx('fail', 0.6);
      sad = 1.5;
      waiting = 1.2;
      lift = true;
    };

    return {
      turn: () => turn, push: () => push, twist: () => twist, ready: () => !lift && Math.abs(hand.pos.x - (SCREWS[turn]?.x ?? 0)) < 0.004,
      step(dt) {
        sad = Math.max(0, sad - dt);
        push += (Math.max(0, tare - force.at(2)) - push) * Math.min(1, dt / 0.02);
        twist += (Math.abs(torque.at(2)) - twist) * Math.min(1, dt / 0.03);
        const now = turn < SCREWS.length ? screws[turn] : null;
        twists.push(twist, now ? now.tight[0] : 0, now ? now.tight[1] : 0);

        // After each screw the hand goes up by itself, and stays there until the slider is back at zero.
        const goal = lift ? 0.03 : -controls.lower.value / 1000;
        lower.ctrl += MathUtils.clamp(goal - lower.ctrl, -0.09 * dt, 0.09 * dt);
        const spin = controls.turn.value && !lift ? -SPIN : 0;
        motor.ctrl += MathUtils.clamp(spin - motor.ctrl, -40 * dt, 40 * dt);
        if (!now) return;
        if (waiting > 0 && (waiting -= dt) <= 0) { now.joint.pos = now.sink.pos = 0; peak = 0; }
        if (lift) {
          if (lower.ctrl >= 0.03) along.ctrl += MathUtils.clamp(now.x - SCREWS[0].x - along.ctrl, -0.4 * dt, 0.4 * dt);
          const back = controls.lower.value === 0 && !controls.turn.value;
          if (waiting <= 0 && back && Math.abs(hand.pos.x - now.x) < 0.003) lift = false;
          idle = back ? 0 : idle + dt;
          if (idle > 4 && idle - dt <= 4) tell('To go on, set the hand back to 0 mm and switch Turn off.');
          return;
        }

        // Once the head sits on the plate, every bit of turning presses it harder, and friction grows.
        const seated = Math.max(0, -now.joint.pos - SEAT);
        sim.model.dof_frictionloss[now.dof] = RUN + RISE * seated;
        if (sim.touching(bit, now.head) && twist > peak) {
          peak = twist;
          pushed[turn] = push;
        }

        const slipping = controls.turn.value && Math.abs(spindle.vel) > 2 && Math.abs(now.joint.vel) < 0.4 * Math.abs(spindle.vel) && push > 0.5;
        slip = slipping ? slip + dt : 0;
        if (slip > 0.25 && sim.time - slipTold > 5) {
          slipTold = sim.time;
          tell(peak < now.tight[0] ? `The bit slips: ${push.toFixed(0)} N of push cannot pass on more twist.` : 'The bit slips in the green range. Switch Turn off now.');
          sfx('tap');
          sad = 1;
        }
        if (push > now.crack) return spoil(`Crack! ${now.crack} N is all this glass can take.`);
        if (peak > now.tight[1]) return spoil('Too much twist: the screw broke. Push less, and the bit slips in time.');

        still = controls.turn.value ? 0 : still + dt;
        if (still < 0.25 || peak < now.tight[0]) return;
        sparks.x = now.x;
        viz.pop(`${peak.toFixed(1)} N·m`, sparks, 'goal');
        now.label.text = 'Tight';
        sfx('ding');
        peak = 0;
        lift = true;
        if (++turn < SCREWS.length) tell('Tight. Set the hand back to 0 mm for the next one.');
      },
      progress: () => turn / SCREWS.length,
      live(n) {
        n.c = GRIP;
        n.F = push;
        n.T_max = GRIP * push;
        [n.low, n.high] = SCREWS[turn]?.tight ?? [0, 0];
        [, n.steel, n.glass] = pushed;
      },
      frame() {
        pushes.set(push);
        down.z = push;
        from.x = hand.pos.x + 0.13; from.z = TOP + 0.03;
        pushArrow.set(from, down);
        axis.z = -twist;
        twistArrow.set(wrist.pos, axis);
        for (let i = 0; i < screws.length; i++) screws[i].label.visible = i <= turn;
        face.mood = sad > 0 ? 'worried' : turn === SCREWS.length ? 'happy' : 'calm';
      },
    };
  },

  *solution(s) {
    s.say('A light push: the bit just slips out.');
    yield s.set('lower', 14, 0.6);
    yield s.wait(0.5);
    yield s.set('turn', true);
    yield s.wait(1.6);
    for (const [i, [near, far, text]] of ([
      [24, 41.5, 'More push. The screw sinks, so follow it down.'],
      [30, 51, 'A stronger screw needs twice the twist, so twice the push.'],
      [22, 39, 'Glass: enough push to turn, but never above 34 N.'],
    ] as const).entries()) {
      s.say(text);
      yield s.set('lower', near, 0.6);
      yield s.set('turn', true);
      yield s.wait(0.3);
      yield s.set('lower', far, 4.2);
      yield s.until(() => s.run.twist() > SCREWS[i].tight[0] + 0.12);
      yield s.set('turn', false);
      yield s.until(() => s.run.turn() > i, 3);
      if (i === 2) return;
      yield s.set('lower', 0, 0.3);
      yield s.until(() => s.run.ready());
    }
  },
});
