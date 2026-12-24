import { bench, defineChallenge, v } from '@kit';
import { HAND_SETUP, parallelJaw } from './l8b-fingers-hands.ts';
import { lean, pieceBody, pieceMeshes, PIECES } from './l8b-jaw-pieces.ts';

const OPEN = 0.17, REACH = 0.15, PAD = 0.012; // metres: opening, length of the fingers, half the height of a pad
const WRIST = 0.036 + REACH - PAD; // from the middle of the pads up to the flange
const LOW = 0.022, HIGH = 0.12, START = 0.07; // heights of the pads
const HOLD = WRIST + 0.024; // the player holds the yellow wrist, this far above the pads
const LIFT = 0.12, BIN = 0.27, SPEED = 0.45; // metres, metres, m/s
const SQUEEZE = 20, FRICTION = 0.25; // newtons per pad
const TURNED = 10 * (Math.PI / 180), SLID = 0.014; // what still counts as a firm grip: radians, metres
const COUNT = 4, SLIPS = 3, DEG = 180 / Math.PI;

export default defineChallenge({
  hook: 'Two flat pads. They only hold where two flat faces match them.',
  goal: 'Lift four pieces: lay the pads flat on two parallel faces. Three slips cost one.',
  why: 'Before a robot closes its jaws, it searches the shape for two parallel faces. That is most of grasp planning.',
  hints: [
    'Leaning faces squeeze the piece out, like a wet pip between your fingers.',
    'Look for the stretch where the left and the right face run parallel. Go to that height.',
    'If both faces lean the same way, tilt the hand until the pads lie flat on them.',
  ],
  simplified: 'Hidden rails carry the hand, and it finds its way to the crate by itself.',
  camera: { from: [0.02, -0.68, 0.32], look: [0.02, 0, 0.15] },
  mat: { size: [0.75, 0.4] },
  controls: {
    hand: { type: 'handle', label: 'Hand', at: [0, -0.03, START + HOLD], z: [LOW + HOLD, HIGH + HOLD], knob: false, geoms: ['wrist', 'stem', 'finger_left', 'finger_right', 'pad_left', 'pad_right'] },
    tilt: { type: 'slider', label: 'Tilt', min: -40, max: 40, step: 1, value: 0, unit: '°', keys: ['ArrowLeft', 'ArrowRight'] },
    grab: { type: 'tap', label: 'Grab', key: 'Space' },
  },
  mjcf: () => {
    const jaw = parallelJaw({ width: OPEN, reach: REACH, pad: PAD });
    return bench(`${HAND_SETUP}<asset>${pieceMeshes}</asset>
      <worldbody>
        <body name="arm" pos="0 0 ${START}" gravcomp="1">
          <joint name="x" type="slide" axis="1 0 0" armature="2"/><joint name="z" type="slide" axis="0 0 1" armature="2"/><joint name="tilt" axis="0 1 0" armature=".05"/>
          <body name="hand" pos="0 0 ${WRIST}" gravcomp="1">
            <geom name="wrist" class="look" type="box" size=".034 .03 .024" pos="0 0 .024" mass=".3" material="player"/>
            <geom name="stem" class="look" type="capsule" size=".013" fromto="0 0 .05 0 0 .3" material="steel"/>
            ${jaw.body}
          </body>
        </body>
        ${PIECES.map((piece, i) => pieceBody(piece, i * 0.3, -6, FRICTION)).join('')}
        ${[-1, 1].map((s) => `<geom type="box" size=".005 .05 .035" pos="${BIN + s * 0.085} 0 .035" material="card"/><geom type="box" size=".09 .005 .035" pos="${BIN} ${s * 0.055} .035" material="card"/>`).join('')}
      </worldbody>${jaw.sections}
      <actuator><position name="x" joint="x" kp="12000" dampratio="1"/><position name="z" joint="z" kp="12000" dampratio="1"/><position name="tilt" joint="tilt" kp="150" dampratio="1"/></actuator>`);
  },
  start({ sim, controls, viz, hud, rng, tell, sfx }) {
    const servos = { x: sim.actuator('x'), z: sim.actuator('z'), tilt: sim.actuator('tilt'), grip: sim.actuator('grip') }, height = sim.joint('z');
    const pads = [sim.geom('pad_left'), sim.geom('pad_right')], hand = sim.body('hand'), bodies = PIECES.map((p) => sim.body(p.name));
    const face = viz.face(hand, v(0, -0.032, 0.026), 0.034), upright = hand.quat.clone().identity(), away = v(0, -6, 0), here = v(0, 0, 0), up = v(0, 0, 1);
    viz.contacts({ scale: 0.004, bodies: [sim.body('jaw_left'), sim.body('jaw_right')] });
    // Two upright pieces out of three, and both leaning ones. The first is always upright.
    const straight = [0, 1, 2].map((i) => ({ i, key: rng.next() })).sort((a, b) => a.key - b.key).map(({ i }) => i), leaning = rng.next() < 0.5 ? [3, 4] : [4, 3];
    const first = straight[0] === 2 ? 1 : 0; // the hand starts at the right height for number 2
    const order = [straight[first], leaning[0], straight[1 - first], leaning[1]];
    const slipped = hud.gauge({ label: 'Slips', min: 0, max: SLIPS, digits: 0, color: 'danger' });
    const flat = hud.gauge({ label: 'Pad against face', unit: '°', min: 0, max: 45, digits: 0, color: 'signal' });
    let turn = 0, slips = 0, thrown = 0, state: 'aim' | 'close' | 'lift' | 'carry' | 'drop' | 'slip' | 'done' = 'aim', t = 0, grip = -10, off = NaN, apart = NaN, from = 0, start = 0, squeeze = 0, askew = 0, firm = 0, worst = 0;
    const enter = (next: typeof state) => { state = next; t = 0; };
    const put = () => {
      bodies[order[turn]].place(here.set(0, 0, 0.0005), upright);
      askew = 0;
    };
    put();
    sim.forward();
    const toward = (servo: { ctrl: number }, goal: number, most: number) => { servo.ctrl += Math.max(-most, Math.min(most, goal - servo.ctrl)); };
    /** Radians that a piece has turned from upright. */
    const turnOf = (i: number) => Math.acos(Math.min(1, here.copy(up).applyQuaternion(bodies[i].quat).z));
    const slip = () => {
      slips++;
      sfx('thud');
      face.mood = 'dizzy';
      const why = apart > 8 / DEG ? 'The two faces are not parallel here, so the squeeze pushed the piece out.'
        : off > 8 / DEG ? 'The faces are parallel, but the pads did not lie flat on them, so the piece turned.'
          : 'The pads only caught the end of the parallel faces.';
      if (apart > 8 / DEG) thrown++;
      tell(slips === SLIPS && turn > 0 ? `${why} One piece comes back.` : why);
      enter('slip');
    };
    return {
      state: () => state, turn: () => turn, order,
      step(dt) {
        t += dt;
        const aiming = state === 'aim', piece = turn < COUNT ? bodies[order[turn]] : bodies[order[COUNT - 1]];
        controls.hand.value.setX(servos.x.ctrl + HOLD * Math.sin(servos.tilt.ctrl)); // its arrows stay at the wrist
        controls.hand.enabled = controls.tilt.enabled = controls.grab.enabled = aiming;
        squeeze += ((sim.contactForce(pads[0]) + sim.contactForce(pads[1])) / 2 - squeeze) * Math.min(1, dt / 0.05);
        if (aiming) {
          const tilt = controls.tilt.value / DEG;
          toward(servos.tilt, tilt, 2.5 * dt);
          toward(servos.x, 0, SPEED * dt);
          // A tilted hand stays high enough for its lower finger.
          toward(servos.z, Math.max(controls.hand.value.z - HOLD, (OPEN / 2) * Math.sin(Math.abs(servos.tilt.ctrl)) + PAD + 0.004) - START, SPEED * dt);
          // A piece that a finger has knocked over stands up again.
          askew = turnOf(order[turn]) > 0.15 || Math.abs(piece.pos.x) > 0.03 ? askew + dt : 0;
          if (askew > 0.8) put();
          if (!controls.grab.value) return;
          from = START + height.pos;
          start = piece.pos.z;
          const [left, right] = lean(PIECES[order[turn]], from), now = servos.tilt.ctrl;
          apart = Math.abs(left - right);
          off = Math.max(Math.abs(left - now), Math.abs(right - now));
          enter('close');
        } else if (state === 'close') {
          grip = Math.min(SQUEEZE, Math.max(0, grip) + 80 * dt);
          if (t > 0.6) enter('lift');
        } else if (state === 'lift') {
          toward(servos.z, from + LIFT - START, SPEED * dt);
          const rise = START + height.pos - from, lost = rise - (piece.pos.z - start);
          if (t > 0.15 && (lost > SLID || turnOf(order[turn]) > TURNED)) slip();
          else if (t > 0.7) {
            sfx('ding');
            viz.pop('Firm!', pads[0].pos, 'goal');
            face.mood = 'happy';
            firm = squeeze;
            worst = Math.max(worst, off);
            enter('carry');
          }
        } else if (state === 'carry') {
          toward(servos.x, BIN, 1.5 * SPEED * dt);
          if (servos.x.ctrl === BIN && t > 0.55) enter('drop');
        } else if (state === 'drop') {
          grip = -10;
          if (t > 0.35) toward(servos.x, 0, 1.5 * SPEED * dt);
          if (t < 0.7) return void (servos.grip.ctrl = grip);
          piece.place(away.setX(turn * 0.3 - 2), upright); // it leaves with the crate
          turn++;
          face.mood = 'calm';
          off = apart = NaN;
          if (turn === COUNT) enter('done');
          else {
            put();
            enter('aim');
          }
        } else if (state === 'slip') {
          if (t > 0.5) grip = -10;
          if (t > 1.3) {
            if (slips === SLIPS) {
              slips = 0;
              if (turn > 0) piece.place(away.setX(turn-- * 0.3 - 2), upright);
            }
            put();
            face.mood = 'calm';
            enter('aim');
          }
        }
        servos.grip.ctrl = grip;
      },
      progress: () => (turn === COUNT ? 1 : (turn + (state === 'carry' || state === 'drop' ? 0.9 : 0)) / COUNT),
      frame() {
        slipped.set(slips);
        flat.set(Number.isNaN(off) ? 0 : off * DEG);
      },
      live(n) {
        const piece = PIECES[order[Math.min(turn, COUNT - 1)]];
        n.F = squeeze;
        n.mu = FRICTION;
        n.limit = Math.atan(FRICTION); // a face that leans further against the pad slides
        n.off = Number.isNaN(off) ? 0 : off;
        n.hold = 2 * FRICTION * squeeze;
        n.need = piece.kg * 9.81;
        n.thrown = thrown; // pieces that leaning faces pushed out
        n.firm = firm; // the squeeze on the last piece that held, and the worst angle of all that did
        n.worst = worst;
      },
    };
  },
  *solution(s) {
    const { run } = s;
    /** Where the pads go on each piece: height in metres and tilt in degrees. */
    const grips = [[0.11, 0], [0.026, 0], [0.066, 0], [0.074, 25], [0.095, -27]] as const;
    const lines = ['Up here both faces lean. See what the squeeze does.', 'Both faces lean the same way: parallel. Tilt the hand to match.', 'Upright and parallel only over a short stretch.', 'This one leans to the other side.'];
    for (let i = 0; i < COUNT; i++) {
      s.say(lines[i]);
      const [z, tilt] = grips[run.order[i]];
      if (i === 0) {
        yield s.wait(0.5);
        yield s.tap('grab');
        yield s.until(() => run.state() === 'slip');
        yield s.wait(0.6);
        s.say('It shot out. Find the height where the two faces are parallel.');
        yield s.until(() => run.state() === 'aim');
      }
      yield s.set('hand', [0, 0, z + HOLD], 0.7);
      yield s.set('tilt', tilt, 0.5);
      yield s.wait(0.4);
      yield s.tap('grab');
      yield s.until(() => run.state() !== 'aim');
      yield s.until(() => run.turn() === i + 1 || run.state() === 'aim');
    }
    yield s.wait(0.5);
  },
});
