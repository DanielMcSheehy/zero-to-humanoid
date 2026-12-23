import { Quaternion } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';
import type { Point } from '@kit';
import { openArm, sixAxisArm } from '../../kits/arm/index.ts';
import { pointing, tube } from './l8a-serial-parts.ts';

const DEEP = 0.055, BALL = 0.012;
/** Floor of each socket, and the tilt and turn of the probe that fits. */
const SOCKETS: { name: string; at: Point; tilt: number; turn: number }[] = [
  { name: 'low', at: [0.12, -0.08, 0.1], tilt: 30, turn: 90 },
  { name: 'side', at: [0.4, 0.06, 0.36], tilt: 90, turn: 30 },
  { name: 'top', at: [0.13, 0, 0.66], tilt: 150, turn: 0 },
];
const probe = {
  body: `<geom type="capsule" fromto="0 0 0 0 0 .03" size=".012" mass=".02" material="graphite"/>
    <geom type="capsule" fromto="0 0 .03 0 0 .11" size=".006" mass=".02" material="steel"/>
    <geom name="probe" type="sphere" pos="0 0 .11" size="${BALL}" mass=".01" material="brass"/>`,
  tip: [0, 0, 0.11] as const,
};
const model = sixAxisArm({ pos: [-0.25, 0, 0], tool: probe });
const opening = (tilt: number, turn: number) => pointing(tilt, turn, v(0, 0, 0)).negate();
const START = [0.05, 0, 0.29] as const;

export default defineChallenge({
  hook: 'The hand can touch this spot. But at the right angle?',
  goal: 'Push the probe down into all three sockets.',
  why: 'A spot is 3 numbers and an angle is 3 more. Six joints give a welder or a screwdriver both.',
  hints: [
    'With 3 joints the hand reaches the spot, but its angle is left to chance. Use 6.',
    'Line the probe up with the green line first, then slide it in along the line.',
    'Low socket: tilt 30, turn 90. Side: tilt 90, turn 30. Top: tilt 150, turn 0.',
  ],
  camera: { from: [0.1, -1.75, 0.72], look: [0.07, 0, 0.35] },
  mat: { size: [1.2, 0.8] },
  controls: {
    hand: { type: 'handle', label: 'Probe tip', at: START, x: [-0.2, 0.5], y: [-0.3, 0.3], z: [0.05, 0.75] },
    joints: { type: 'choice', label: 'Joints', options: { three: '3: wrist locked', six: 'All 6' }, value: 'three' },
    tilt: { type: 'slider', label: 'Probe tilt', min: 0, max: 180, value: 0, step: 5, unit: '°', keys: ['KeyQ', 'KeyE'] },
    turn: { type: 'slider', label: 'Probe turn', min: -90, max: 90, value: 0, step: 5, unit: '°', keys: ['KeyZ', 'KeyC'] },
  },
  mjcf: bench(`${model.xml}<worldbody>
    ${SOCKETS.map((s) => tube(s.name, s.at, opening(s.tilt, s.turn), 0.02, DEEP, 'mint')).join('')}
    <geom type="box" size=".035 .035 .036" pos=".12 -.055 .036" material="shell"/>
    <geom type="box" size=".014 .05 .2" pos=".445 .085 .2" material="shell"/><geom type="box" size=".05 .07 .01" pos=".445 .085 .01" material="graphite"/>
    <geom type="box" size=".014 .02 .36" pos=".2 .26 .36" material="shell"/><geom type="box" size=".05 .05 .01" pos=".2 .26 .01" material="graphite"/>
    <geom type="box" size=".014 .14 .014" pos=".16 .14 .71" material="shell"/><geom type="box" size=".03 .014 .014" pos=".18 .26 .71" material="shell"/>
  </worldbody>`),
  start({ sim, viz, hud, controls, tell, sfx, hold }) {
    const short = openArm({ sim, viz }, { joints: model.joints.slice(0, 3), tip: model.tip, home: model.home.slice(0, 3) });
    const arm = openArm({ sim, viz }, model);
    arm.show.axes(0.07);
    const face = viz.face(sim.body('arm_base'), v(...model.face), 0.04);
    const off = hud.gauge({ label: 'Angle off', unit: '°', min: 0, max: 180, color: 'signal', goal: [0, 12] });
    const spot = hud.gauge({ label: 'Distance to socket', unit: 'cm', min: 0, max: 40, color: 'signal', digits: 1 });
    const goals = SOCKETS.map((s) => {
      const open = opening(s.tilt, s.turn), floor = v(...s.at);
      const line = viz.line('goal', { width: 0.005, shadow: false });
      line.set(floor.clone().addScaledVector(open, DEEP), floor.clone().addScaledVector(open, 0.19));
      return { ...s, open, line, seat: floor.addScaledVector(open, BALL), done: false };
    });
    const need = viz.line('danger', { width: 0.003 }), along = v(0, 0, 0), way = v(0, 0, 0), quat = new Quaternion(), swing = new Quaternion(), Z = v(0, 0, 1), wrist = [0, 0, 0];
    const settled = hold(0.4);
    let six = false, plugged = 0, share = 0, angle = 0, far = 0, wrong = 0, near = goals[0], reach = 0;
    return {
      plugged: () => plugged,
      step(dt) {
        const wants = controls.joints.value === 'six';
        controls.tilt.enabled = controls.turn.enabled = wants;
        if (wants !== six) {
          six = wants;
          if (six) {
            arm.float(); // forget where the arm stood when it last had the wrist
            quat.copy(arm.tip.quat);
          }
          else {
            short.float();
            for (let i = 0; i < 3; i++) wrist[i] = arm.joints[i + 3].pos;
          }
          tell(six ? 'The wrist aims the probe now.' : 'Wrist locked: the angle follows the arm.');
        } else if (!six && sim.time < dt * 1.5) for (let i = 0; i < 3; i++) wrist[i] = arm.joints[i + 3].pos;
        if (six) {
          // The probe is round: only its direction counts, so let joint 6 unwind instead of running into its limit.
          pointing(controls.tilt.value, controls.turn.value, along);
          quat.premultiply(swing.setFromUnitVectors(way.copy(Z).applyQuaternion(quat), along));
          quat.multiply(swing.setFromAxisAngle(Z, -3 * dt * arm.joints[5].pos)).normalize();
          arm.toHand(controls.hand.value, quat);
          arm.step();
        } else {
          short.toHand(controls.hand.value);
          short.step();
          for (let i = 0; i < 3; i++) arm.motors[i + 3].ctrl = wrist[i];
        }
        const { pos } = arm.tip;
        along.copy(Z).applyQuaternion(arm.tip.quat);
        far = Infinity;
        for (let i = 0; i < goals.length; i++) {
          const d = goals[i].seat.distanceTo(pos);
          if (goals[i].done || d > far) continue;
          far = d;
          near = goals[i];
        }
        angle = (Math.acos(Math.max(-1, Math.min(1, -along.dot(near.open)))) * 180) / Math.PI;
        share = settled(!near.done && far < 0.008 && angle < 25);
        if (share === 1) {
          near.done = true;
          plugged++;
          share = 0;
          sfx('ding');
          viz.pop('Plugged in!', near.seat, 'goal');
          viz.tint(`${near.name}_lamp`, QUANTITY.goal, 0.6);
          near.line.hide();
        }
        // At the mouth but crooked: say why it does not go in.
        const stuck = far < 0.09 && far > 0.02 && angle > 25 && arm.tip.vel.length() < 0.02;
        wrong = stuck ? wrong + dt : 0;
        if (wrong > 1.2) {
          wrong = -6;
          tell(six ? 'Right spot, wrong angle. Tilt and turn the probe.' : 'Wrong angle, and 3 joints cannot choose it.');
        }
        const miss = six ? Math.max(arm.miss, arm.turnMiss * 0.1) : short.miss;
        reach = miss > 0.02 ? reach + dt : 0;
        if (reach > 1) {
          reach = -6;
          tell('No joint angles can put the probe there.');
        }
      },
      progress: () => (plugged + share) / 3,
      frame() {
        arm.frame();
        off.set(angle);
        spot.set(far === Infinity ? 0 : far * 100);
        way.copy(controls.hand.value);
        if (way.distanceTo(arm.tip.pos) > 0.03) need.set(arm.tip.pos, way);
        else need.hide();
        face.mood = plugged === 3 || share > 0 ? 'happy' : reach !== 0 || wrong < 0 ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    const tip = s.sim.site(model.tip);
    s.say('Three joints find the spot, but the probe arrives crooked.');
    yield s.set('hand', [0.12, -0.15, 0.2], 1.2);
    yield s.wait(1.5);
    s.say('Six joints: now the angle is free to choose as well.');
    yield s.set('joints', 'six');
    for (const [i, { at, tilt, turn }] of SOCKETS.entries()) {
      const open = opening(tilt, turn), out = v(...at).addScaledVector(open, 0.13), inside = v(...at).addScaledVector(open, BALL - 0.004);
      if (i === 1) s.say('Same hand, new angle. All six joints change.');
      if (i === 2) s.say('Even from below.');
      yield s.all(s.set('hand', out, 1.6), s.set('tilt', tilt, 1.6), s.set('turn', turn, 1.6));
      yield s.until(() => tip.pos.distanceTo(out) < 0.004 && tip.vel.length() < 0.02); // it may swing over to another pose first
      yield s.set('hand', inside, 1.2);
      yield s.until(() => s.run.plugged() > i, 5);
      if (i < 2) yield s.set('hand', out, 0.8);
    }
  },
});
