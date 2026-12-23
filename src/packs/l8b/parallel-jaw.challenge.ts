import { bench, defineChallenge, v } from '@kit';
import { hoist, Hoist, HAND_SETUP, parallelJaw, roundBox, swingJaw } from './l8b-fingers-hands.ts';

/** Polished boxes, all as high as each other: half width, start x, mass. */
const BOXES = [
  { name: 'wide', half: 0.05, x: -0.33, kg: 0.5, material: 'sky' },
  { name: 'middle', half: 0.034, x: -0.12, kg: 0.35, material: 'rose' },
  { name: 'narrow', half: 0.02, x: 0.05, kg: 0.25, material: 'mint' },
] as const;
const HIGH = 0.06, STACK = 0.28; // m
const HOME = [-0.12, 0.3] as const, X = [-0.36, 0.34] as const;
const TILT = 180 / Math.PI;

export default defineChallenge({
  hook: 'Three boxes, three widths, one gripper.',
  goal: 'Stack all three boxes on the green spot, then let go.',
  why: 'Most robot hands are parallel jaws: flat pads stay flat on a box, whatever its width.',
  hints: ['Watch the pads: do they lie flat on the wide box?', 'Swinging fingers fit one width only. Try the sliding ones.', 'Start with the widest box. Let go just above the box below.'],
  camera: { from: [0, -1.12, 0.46], look: [0, 0, 0.19] },
  mat: { size: [0.98, 0.4] },
  controls: {
    hand: { type: 'handle', label: 'Hand', at: [HOME[0], -0.05, HOME[1]], x: X, z: [0.151, 0.37], knob: false, geoms: ['wrist', 'stem'] },
    grip: { type: 'toggle', label: 'Close', key: 'Space' },
    jaws: { type: 'choice', label: 'Fingers', options: { swing: 'Swinging', slide: 'Sliding' }, value: 'swing', rebuild: true },
  },
  mjcf: ({ jaws }) => {
    const crane = hoist(jaws.value === 'slide' ? parallelJaw({ width: 0.13 }) : swingJaw({ fit: 0.03, pad: 0.04 }), { x: X, z: [0.151, 0.37], at: HOME });
    return bench(`${HAND_SETUP}
      <worldbody>${crane.body}
        ${BOXES.map(({ name, half, x, kg, material }) => `<body name="${name}" pos="${x} 0 ${HIGH / 2}"><freejoint/>
${roundBox(half, 0.035, HIGH / 2, kg, `friction=".3 .005 .0001" priority="2" solref=".004 1" material="${material}"`)}</body>`).join('')}
      </worldbody>${crane.sections}`);
  },
  start({ sim, controls, viz, hud, tell, sfx, hold }) {
    const crane = new Hoist(sim, HOME), motor = sim.actuator('grip'), hand = sim.body('hand');
    const pads = [sim.geom('pad_left'), sim.geom('pad_right')], swing = controls.jaws.value === 'swing', jaw = sim.joint('jaw_left');
    const boxes = BOXES.map((box) => sim.body(box.name));
    const spot = viz.zone('box', v(0.056, 0.05, HIGH * 1.5), v(STACK, 0, HIGH * 1.5));
    const face = viz.face(hand, v(0, -0.032, 0.026), 0.032);
    const tilt = hud.gauge({ label: 'Pad tilt', unit: '°', min: 0, max: 45, color: 'signal', goal: [0, 3] });
    const force = hud.gauge({ label: 'Grip on the box', unit: 'N', min: 0, max: 30, color: 'force' });
    viz.contacts({ scale: 0.004, bodies: [sim.body('jaw_left'), sim.body('jaw_right')] });
    const done = hold(1);
    const seat = v(0, 0, 0), upright = hand.quat.clone().identity(), axis = v(0, 0, 0), away = [0, 0, 0];
    let levels = 0, seen = 0, calm = 0, share = 0, squeeze = 0, lost = 0, low = false;
    const holds = () => { // a box between both pads
      for (let i = 0; i < boxes.length; i++) if (sim.touching(boxes[i], pads[0]) && sim.touching(boxes[i], pads[1])) return true;
      return false;
    };
    return {
      step(dt) {
        const goal = controls.hand.value;
        crane.to(goal.x, goal.z, dt);
        const wanted = controls.grip.value ? 18 : -10;
        motor.ctrl += Math.max(-60 * dt, Math.min(60 * dt, wanted - motor.ctrl));
        squeeze = sim.contactForce(pads[0]);
        // Boxes that rest on the green spot, counted from the floor up.
        let count = 0, still = true;
        for (let level = 0; level < 3 && count === level; level++) {
          for (let i = 0; i < 3; i++) {
            const { pos, vel } = boxes[i];
            if (Math.abs(pos.x - STACK) > 0.045 || Math.abs(pos.z - (level + 0.5) * HIGH) > 0.006) continue;
            if (sim.touching(boxes[i], pads[0]) || sim.touching(boxes[i], pads[1])) continue;
            count++;
            still &&= vel.length() < 0.02;
            break;
          }
        }
        // Pads that open brush the box for a moment: count only what stays.
        calm = count === seen ? calm + dt : 0;
        seen = count;
        if (calm > 0.2) {
          if (count > levels) { sfx('ding'); viz.pop(`${count} high`, spot.pos, 'goal'); }
          levels = count;
        }
        const complete = done(count === 3 && still);
        share = (Math.min(levels, 2) + (levels === 3 ? 0.5 + complete / 2 : 0)) / 3;
        spot.fill = share;
        // Closed around a box down there, and now there is nothing between the pads: it was squeezed out.
        if (!controls.grip.value) low = false;
        else if (crane.z < 0.24) low = true;
        lost = swing && low && motor.ctrl > 17 && !holds() ? lost + dt : Math.min(0, lost + dt);
        if (lost > 0.3) { lost = -5; low = false; tell('The tilted pads push the box down and out.'); }
        // A box that fell over, or was pushed where the hand cannot reach, goes back to its place.
        for (let i = 0; i < boxes.length; i++) {
          const { pos, quat, vel } = boxes[i];
          const gone = pos.x < X[0] - 0.03 || pos.x > X[1] + 0.03 || Math.abs(pos.y) > 0.03 || axis.set(0, 0, 1).applyQuaternion(quat).z < 0.9;
          away[i] = gone && vel.length() < 0.05 && !sim.touching(boxes[i], hand) ? away[i] + dt : 0;
          if (away[i] < 1) continue;
          away[i] = 0;
          let z = HIGH / 2 + 0.002;
          for (const other of boxes) if (other !== boxes[i] && Math.abs(other.pos.x - BOXES[i].x) < 0.11) z = Math.max(z, other.pos.z + HIGH + 0.002);
          boxes[i].place(seat.set(BOXES[i].x, 0, z), upright);
          viz.puff(seat, undefined, { count: 6 });
          tell('That box was out of reach. Here it is again.');
        }
      },
      progress: () => share,
      frame() {
        tilt.set(swing ? Math.abs(Math.PI / 2 - jaw.pos) * TILT : 0);
        force.set(squeeze);
        face.mood = levels === 3 ? 'happy' : lost !== 0 ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    const pick = (i: number) => s.sim.body(BOXES[i].name);
    s.say('Swinging pads meet the wide box at an angle.');
    yield s.set('hand', [BOXES[0].x, 0, 0.28], 0.8);
    yield s.set('hand', [BOXES[0].x, 0, 0.16], 0.8);
    yield s.wait(0.3);
    yield s.set('grip', true, 1.2);
    yield s.set('hand', [BOXES[0].x, 0, 0.28], 0.8);
    yield s.wait(0.8);
    s.say('Sliding pads stay flat at every width.');
    yield s.set('grip', false);
    yield s.set('jaws', 'slide', 0.5);
    for (let i = 0; i < 3; i++) {
      yield s.set('hand', [pick(i).pos.x, 0, 0.29], 0.9);
      yield s.wait(0.2);
      yield s.set('hand', [pick(i).pos.x, 0, 0.156], 0.7);
      yield s.wait(0.3);
      yield s.set('grip', true, 0.8);
      const up = 0.16 + HIGH * i;
      yield s.set('hand', [pick(i).pos.x, 0, 0.29 + 0.03 * i], 0.8);
      yield s.set('hand', [STACK, 0, 0.29 + 0.03 * i], 1.4);
      yield s.wait(0.4);
      if (i === 1) s.say('Narrower box, same flat grip.');
      yield s.set('hand', [STACK, 0, up], 0.7);
      yield s.wait(0.3);
      yield s.set('grip', false, 0.6);
      yield s.set('hand', [STACK, 0, 0.36], 0.6);
    }
    yield s.wait(1.6);
  },
});
