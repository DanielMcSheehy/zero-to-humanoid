import { Curve, Mesh, MeshStandardMaterial, TubeGeometry, Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';

/** Millimetres the nut moves per turn, which is the way from one ridge of the thread to the next. */
const LEADS = [24, 32, 40, 48, 64, 80] as const;
/** Turns to choose from, by holes done so far: whole ones first, halves at the end. */
const TURNS = [[3, 4, 5, 6], [4, 5, 6, 7, 8, 9], [2.5, 3.5, 4.5, 5.5, 6.5, 7.5, 8.5]] as const;
const NEAR = 110, FAR = 600; // mm: the closest and the farthest place for a hole
const SPEED = 18, BACK = 60; // rad/s of the motor, to work and to come back
const START = -0.33, END = 0.34, HALF = 0.44; // reach of the nut, half the length of the rod
const PIN = 0.01, HOLE = 0.013, TOP = 0.13, ROD = 0.33, UP = TOP + 0.035; // sizes and heights in metres
const BLOCK = 0.055, TAU = 2 * Math.PI; // half the length of the block with the hole

class Helix extends Curve<Vector3> {
  private readonly lead: number;
  constructor(lead: number) { super(); this.lead = lead; }
  override getPoint(t: number, out = new Vector3()): Vector3 {
    const x = (2 * t - 1) * HALF, a = ((x - START) / this.lead) * TAU;
    return out.set(x, 0.017 * Math.cos(a), 0.017 * Math.sin(a));
  }
}

export default defineChallenge({
  hook: 'This motor cannot see the hole. All it can do is count its turns.',
  goal: 'Choose the turns that bring the pin over the hole. Fill three.',
  why: 'Printers and robot rails move blind like this: the motor counts turns, the screw makes exact millimetres.',
  hints: ['One turn always moves the nut from one ridge of the thread to the next.', 'How many ridges are there between the pin and the hole?', 'Divide the way to the hole by the way of one turn.'],
  camera: { from: [0, -1.4, 0.66], look: [0, 0, 0.21] },
  mat: { size: [1.2, 0.6] },
  controls: {
    turns: { type: 'slider', label: 'Turns', min: 1, max: 12, value: 1, step: 0.5, keys: ['ArrowLeft', 'ArrowRight'] },
    go: { type: 'tap', label: 'Start the motor', key: 'Space' },
  },

  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <body name="block" mocap="true" pos="0 0 ${TOP - 0.035}">
        ${[-1, 1].map((side) => `<geom type="box" size="${(BLOCK - HOLE) / 2} .05 .035" pos="${(side * (BLOCK + HOLE)) / 2} 0 0" material="wood" friction=".1"/>`).join('')}
        <geom class="ghost" type="box" size="${HOLE} .002 .035" pos="0 .048 0" material="wood"/>
      </body>
      <geom class="ghost" type="box" size=".4 .05 .03" pos="0 0 .03" material="graphite"/>
      <geom class="ghost" type="box" size=".05 .05 .19" pos="-.5 0 .19" material="shell"/>
      <geom class="ghost" type="box" size=".02 .05 .19" pos=".46 0 .19" material="shell"/>
      <geom class="ghost" type="capsule" size=".008" fromto="-.46 .05 ${ROD} .45 .05 ${ROD}" material="steel"/>
      <body name="screw" pos="0 0 ${ROD}">
        <joint name="screw" axis="-1 0 0" armature=".002"/>
        <geom class="ghost" type="cylinder" size=".015 ${HALF}" euler="0 90 0" mass=".5" material="steel"/>
        <geom class="ghost" type="cylinder" size=".045 .012" pos="-.565 0 0" euler="0 90 0" mass=".1" material="graphite"/>
        <geom class="ghost" type="capsule" size=".009" fromto="-.58 0 0 -.58 0 .035" mass=".01" material="brass"/>
      </body>
      <body name="nut" pos="${START} 0 ${ROD}">
        <joint name="nut" type="slide" axis="1 0 0"/>
        <geom class="ghost" type="box" size=".045 .03 .03" mass=".5" material="brass"/>
        <geom class="ghost" type="box" size=".04 .035 .035" pos="0 0 .065" mass=".3" material="shell"/>
        <geom class="ghost" type="cylinder" size=".018 .025" pos="0 -.045 -.03" mass=".1" material="graphite"/>
        <body name="pin" pos="0 -.045 0">
          <joint name="pin" type="slide" axis="0 0 1" damping="2"/>
          <geom type="capsule" size="${PIN}" fromto="0 0 0 0 0 ${UP + PIN - ROD}" mass=".1" material="player" condim="1" priority="1" solref=".004 1"/>
        </body>
      </body>
    </worldbody>
    <equality><joint name="thread" joint1="nut" joint2="screw" polycoef="0 1 0 0 0" solref=".004 1" solimp=".99 .999 .001"/></equality>
    <actuator>
      <position name="motor" joint="screw" kp="40" dampratio="1"/>
      <position name="pin" joint="pin" kp="400" dampratio="1" forcerange="-12 12"/>
    </actuator>`),

  start({ sim, controls, rng, viz, tell, sfx }) {
    const nut = sim.body('nut'), slide = sim.joint('nut'), turned = sim.joint('screw'), grip = sim.equality('thread'), pin = sim.joint('pin'), screw = sim.body('screw'), motor = sim.actuator('motor'), push = sim.actuator('pin'), block = sim.body('block');
    const steel = new MeshStandardMaterial({ color: 0x8f9bad, metalness: 0.7, roughness: 0.3 });
    const threads = LEADS.map((mm) => {
      const mesh = viz.add(new Mesh(new TubeGeometry(new Helix(mm / 1000), Math.ceil(((2000 * HALF) / mm) * 14), 0.0035, 5), steel));
      mesh.position.set(0, 0, ROD);
      mesh.castShadow = true;
      return { mm, mesh };
    });
    const face = viz.face(nut, v(0, -0.036, 0.067), 0.032), zone = viz.zone('box', v(HOLE, 0.05, 0.034), v(0, 0, TOP - 0.034));
    const way = viz.line('signal', { width: 0.003 }), far = viz.label('', 'signal'), step = viz.label('', 'signal');
    const a = v(START, -0.056, TOP + 0.012), b = v(0, -0.056, TOP + 0.012), over = v(0, 0, TOP + 0.1), at = v(0, 0, TOP - 0.035);
    let done = 0, lead = 0, right = 0, chosen = 0, clock = 0, hit = false;
    let phase: 'choose' | 'turn' | 'poke' | 'back' = 'choose';
    /** Another thread and another hole. The turns of the last round, or those that are set now, never fit. */
    const next = () => {
      const last = right;
      let mm = lead;
      do {
        mm = rng.pick(LEADS);
        right = rng.pick(TURNS[done]);
      } while (mm === lead || right === last || right === controls.turns.value || mm * right < NEAR || mm * right > FAR);
      lead = mm;
      sim.model.eq_data[grip.address + 1] = lead / 1000 / TAU;
      for (const thread of threads) thread.mesh.visible = thread.mm === lead;
      at.x = b.x = over.x = zone.pos.x = START + (lead * right) / 1000;
      block.place(at);
      zone.fill = 0;
      step.text = `1 turn = ${lead} mm`;
      far.text = `${lead * right} mm`;
      sfx('pop');
    };
    next();
    return {
      ready: () => phase === 'choose', done: () => done, lead: () => lead, far: () => lead * right,
      step(dt) {
        controls.turns.enabled = controls.go.enabled = phase === 'choose' && done < 3;
        clock += dt;
        if (phase === 'choose') {
          if (!controls.go.value || done === 3) return;
          chosen = controls.turns.value;
          phase = 'turn';
          return;
        }
        if (phase === 'turn') {
          const aim = Math.min(chosen * TAU, ((END - START) * 1000 * TAU) / lead), before = Math.floor(motor.ctrl / TAU);
          motor.ctrl = Math.min(aim, motor.ctrl + SPEED * dt);
          if (Math.floor(motor.ctrl / TAU) !== before) sfx('tap', 0.4);
          if (motor.ctrl < aim) clock = 0;
          if (clock < 0.25) return;
          phase = 'poke';
          clock = 0;
        } else if (phase === 'poke') {
          push.ctrl = clock < 0.8 ? -0.09 : 0;
          if (clock < 0.6 || hit) {
            if (clock < 1.4 || done === 3) return;
            phase = 'back';
            hit = false;
            return;
          }
          hit = true;
          if (pin.pos < -0.07 && Math.abs(nut.pos.x - b.x) < 0.005) {
            viz.pop('In!', over, 'goal');
            zone.fill = 1;
            done++;
            sfx('ding');
          } else {
            tell(`${chosen} turns of ${lead} mm: ${chosen * lead} mm. The hole was ${lead * right} mm away.${done > 0 ? ' One step back.' : ''}`);
            done = Math.max(0, done - 1);
            sfx('thud');
          }
        } else {
          motor.ctrl = Math.max(0, motor.ctrl - BACK * dt);
          if (motor.ctrl > 0 || Math.abs(slide.pos) > 0.002) return;
          phase = 'choose';
          next();
        }
      },
      progress: () => done / 3,
      live(n) {
        n.L = lead / 1000;
        n.n = Math.max(0, turned.pos / TAU);
        n.x = n.L * n.n;
        n.far = lead * right;
        n.right = right;
      },
      frame() {
        for (const { mesh } of threads) mesh.quaternion.copy(screw.quat);
        way.set(a, b);
        far.at(at, 0.09);
        step.at(nut.pos, 0.15);
        face.mood = zone.fill > 0 ? 'happy' : hit ? 'dizzy' : 'calm';
      },
    };
  },

  *solution(s) {
    for (const text of ['One turn, one ridge. Divide the way by it.', 'Another thread: count again.', 'Half a turn makes half the way of one.']) {
      const before = s.run.done();
      yield s.until(() => s.run.ready());
      s.say(text);
      yield s.wait(1);
      yield s.set('turns', s.run.far() / s.run.lead(), 0.8);
      yield s.wait(0.6);
      yield s.tap('go');
      yield s.until(() => s.run.done() > before);
    }
    yield s.wait(0.5);
  },
});
