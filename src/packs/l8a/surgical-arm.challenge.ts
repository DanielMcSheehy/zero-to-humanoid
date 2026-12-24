import type { MeshStandardMaterial } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { aim, openArm, sixAxisArm } from '../../kits/arm/index.ts';

const CUT = 0.14; // x of the cut in the skin
const SKIN = [0.27, 0.35]; // m: height of the skin, first flat, then lifted by gas
const REACH = 0.36; // length of the thin tool
const LIMIT = 7; // mm: the skin may be pulled this far
const HOLE = 0.017, ROSE = 0xe8b4b8;
/** Spots to touch: x, z, and how high the skin is by then. Four of them are one job, done in one go. */
const SPOTS = [
  { x: CUT - 0.11, z: 0.09, gas: 0 }, { x: CUT + 0.12, z: 0.08, gas: 0 }, { x: CUT - 0.12, z: 0.11, gas: 0 }, { x: CUT + 0.11, z: 0.12, gas: 0 },
  { x: CUT - 0.13, z: 0.13, gas: 1 }, { x: CUT + 0.13, z: 0.1, gas: 1 }, { x: CUT - 0.12, z: 0.08, gas: 1 }, { x: CUT + 0.12, z: 0.12, gas: 1 },
] as const;
const JOB = 4;

const tool = {
  body: `<geom name="shaft" type="capsule" fromto="0 0 0 0 0 ${REACH - 0.012}" size=".006" mass=".04" material="steel"/>
    <geom type="cylinder" size=".016 .03" pos="0 0 .02" mass=".03" material="graphite"/><geom type="sphere" size=".011" pos="0 0 ${REACH - 0.006}" mass=".005" material="brass"/>`,
  tip: [0, 0, REACH] as const,
};
const model = sixAxisArm({ pos: [-0.28, 0, 0], links: [0.28, 0.34, 0.31, 0.09], tool });
const ring = Array.from({ length: 10 }, (_, i) => {
  const at = (k: number) => `${(HOLE * Math.cos((k * Math.PI) / 5)).toFixed(4)} ${(HOLE * Math.sin((k * Math.PI) / 5)).toFixed(4)} 0`;
  return `<geom type="capsule" size=".006" fromto="${at(i)} ${at(i + 1)}" mass=".003" friction=".05" priority="1" solref=".01 1" material="rose"/>`;
}).join('');
const EDGE = 0.045; // where the stiff skin ends, from the cut

export default defineChallenge({
  hook: 'The cut is tiny. The tool inside must move, the cut must not.',
  goal: 'Two jobs of 4 green spots. Never pull the skin more than 7 mm during a job.',
  why: 'A surgical arm turns every tool about one fixed point in the cut, so the wound stays small and heals fast.',
  hints: ['When the hand goes right, the tip goes left. What stays still in between?', 'The tool turns about the yellow pivot. Drag it up or down.', 'Put the pivot at the skin, then go left and right. When gas lifts the skin, move it again.'],
  simplified: 'The belly is a box cut open, with a ring on springs for the skin around the cut.',
  camera: { from: [0.08, -1.55, 0.62], look: [0.08, 0, 0.32] },
  mat: { size: [1.1, 0.5], grid: 0.1 },
  controls: {
    tip: { type: 'handle', label: 'Tool tip', at: [CUT, 0, 0.13], x: [CUT - 0.15, CUT + 0.15], z: [0.06, 0.17] },
    pivot: { type: 'handle', label: 'Pivot', at: [CUT, -0.06, 0.42], z: [0.22, 0.44] },
  },
  mjcf: bench(`${model.xml}<default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default><worldbody>
    <geom class="ghost" type="box" size=".215 .1 .014" pos="${CUT} 0 .014" material="mint"/>
    <geom class="ghost" type="box" size=".215 .004 .16" pos="${CUT} .1 .174" material="rose"/>
    <geom class="ghost" type="box" size=".007 .1 .12" pos="${CUT - 0.208} 0 .134" material="mint"/><geom class="ghost" type="box" size=".007 .1 .12" pos="${CUT + 0.208} 0 .134" material="mint"/>
    <body name="patient" pos="${CUT + 0.3} 0 .1"><geom class="ghost" type="sphere" size=".075" material="shell"/><geom class="ghost" type="cylinder" size=".03 .03" pos="-.075 0 0" euler="0 90 0" material="graphite"/>
      <geom class="ghost" type="box" size=".08 .08 .012" pos="0 0 -.085" material="mint"/></body>
    <body name="spot" mocap="true" pos="${SPOTS[0].x} 0 ${SPOTS[0].z}"><geom class="ghost" type="sphere" size=".014" material="stone"/></body>
    <body name="skin" pos="${CUT} 0 ${SKIN[0]}"><joint name="lift" type="slide" axis="0 0 1" range="0 .12" damping="5"/>
      ${[-1, 1].map((s) => `<geom class="ghost" type="box" size="${(0.215 - EDGE) / 2} .1 .006" pos="${(s * (0.215 + EDGE)) / 2} 0 0" mass=".3" material="rose"/>
      <geom class="ghost" type="box" size=".004 .1 .05" pos="${s * 0.211} 0 -.05" mass=".1" material="rose"/>`).join('')}
      <body name="cut"><joint name="pullx" type="slide" axis="1 0 0" stiffness="500" damping="14" armature=".1"/><joint name="pully" type="slide" axis="0 1 0" stiffness="500" damping="14" armature=".1"/>${ring}</body>
    </body></worldbody>
    <actuator><position name="lift" joint="lift" kp="4000" dampratio="1.2"/></actuator>`),
  start({ sim, viz, hud, controls, tell, sfx, hold }) {
    const arm = openArm({ sim, viz }, model), { tip } = arm;
    const mount = sim.body('arm_mount'), cut = sim.body('cut'), skin = sim.body('skin'), spot = sim.body('spot');
    const lift = sim.actuator('lift'), pullx = sim.joint('pullx'), pully = sim.joint('pully');
    const dir = v(0, 0, -1), quat = aim(dir), at = v(0, 0, 0), pivot = v(CUT, 0, 0.42), to = v(CUT, 0, 0.13);
    const start = arm.solve(to, quat);
    arm.place(start.q.slice());
    arm.handSpeed = 0.35;
    const face = viz.face(sim.body('arm_base'), v(...model.face), 0.04), patient = viz.face(sim.body('patient'), v(-0.005, -0.07, 0.01), 0.045);
    const zone = viz.zone('ball', v(0.032, 0, 0), v(SPOTS[0].x, 0, SPOTS[0].z)), there = hold(0.5);
    const inside = viz.arrow('velocity', { scale: 1.1 }), outside = viz.arrow('velocity', { scale: 1.1 });
    const pull = viz.arrow('force', { scale: 0.012, unit: 'N' }), force = v(0, 0, 0);
    const gauge = hud.gauge({ label: 'Skin pulled', unit: 'mm', min: 0, max: 40, color: 'danger', goal: [0, LIMIT] });
    // The soft skin between the stiff part and the cut.
    const bands = [-1, 1].map(() => {
      const band = viz.line('danger', { width: 0.007 }), look = band.object.material as MeshStandardMaterial;
      look.color.setHex(ROSE);
      look.emissiveIntensity = 0;
      return band;
    });
    const a = v(0, 0, 0), b = v(0, 0, 0);
    let turn = 0, sore = 0, quiet = 0, pulled = 0;
    return {
      turn: () => turn,
      skin: () => skin.pos.z,
      step(dt) {
        const gas = turn < SPOTS.length ? SPOTS[turn].gas : 1;
        lift.ctrl += Math.max(-0.05 * dt, Math.min(0.05 * dt, SKIN[gas] - SKIN[0] - lift.ctrl));
        // The hand's order: the tip goes to the knob, and the tool always points through the pivot.
        const ease = Math.min(1, dt / 0.08);
        to.x += (controls.tip.value.x - to.x) * ease;
        to.z += (controls.tip.value.z - to.z) * ease;
        pivot.z += (controls.pivot.value.z - pivot.z) * ease;
        arm.toHand(to, aim(dir.subVectors(to, pivot), quat));
        arm.step();
        pulled = Math.hypot(pullx.pos, pully.pos) * 1000;
        if (turn === SPOTS.length) return;
        const touching = zone.contains(tip.pos), begun = turn % JOB;
        sore = (touching || begun > 0) && pulled > LIMIT ? sore + dt : 0;
        quiet -= dt;
        if (sore > 0.3) {
          if (begun > 0) { // the job starts again at its first spot
            turn -= begun;
            zone.pos.set(SPOTS[turn].x, 0, SPOTS[turn].z);
            spot.place(zone.pos);
            viz.pop('Ouch!', cut.pos, 'danger');
          }
          if (begun > 0 || quiet < 0) {
            tell(begun > 0 ? 'Ouch! The tool drags the cut along. This job starts again.' : 'Ouch! The tool turns about the wrong point and drags the cut along.');
            sfx('thud', 0.4);
            quiet = 6;
          }
          sore = 0;
          there(false);
          return;
        }
        const share = there(touching && pulled < LIMIT);
        zone.fill = share;
        if (share < 1) return;
        there(false);
        sfx('ding');
        viz.pop('Done!', at.set(SPOTS[turn].x, 0, SPOTS[turn].z), 'goal');
        turn++;
        if (turn === SPOTS.length) return;
        zone.pos.set(SPOTS[turn].x, 0, SPOTS[turn].z);
        spot.place(zone.pos);
        if (SPOTS[turn].gas > gas) tell('Gas lifts the belly, to make room. Now the cut is higher.');
      },
      progress: () => turn / SPOTS.length,
      live(n) {
        n.p = pivot.z;
        n.z = skin.pos.z;
        n.a = Math.atan(Math.abs(to.x - CUT) / (pivot.z - to.z));
        n.s = Math.abs(n.p - n.z) * Math.tan(n.a); // where the tool goes; the soft skin gives in to most of it
        n.felt = pulled;
      },
      frame() {
        zone.visible = turn < SPOTS.length;
        inside.set(tip.pos, tip.vel);
        outside.set(mount.pos, mount.vel);
        pull.set(cut.pos, force.set(500 * pullx.pos, 0, 0));
        gauge.set(pulled);
        for (let i = 0; i < 2; i++) {
          const s = i === 0 ? -1 : 1;
          bands[i].set(a.set(CUT + s * (EDGE + 0.002), 0, skin.pos.z), b.copy(cut.pos).setX(cut.pos.x + s * HOLE));
        }
        patient.mood = pulled > LIMIT ? 'dizzy' : turn === SPOTS.length ? 'happy' : 'calm';
        face.mood = pulled > LIMIT ? 'worried' : turn === SPOTS.length ? 'happy' : 'calm';
      },
    };
  },
  *solution(s) {
    s.say('The tool turns about a point high above the skin: the cut is dragged along.');
    yield s.set('tip', [SPOTS[0].x, 0, SPOTS[0].z], 1.2);
    yield s.wait(1);
    s.say('Pivot down to the skin: hand and tip swing, the cut stays still.');
    yield s.set('pivot', [0, 0, SKIN[0]], 1.2);
    for (const [i, { x, z, gas }] of SPOTS.entries()) {
      if (i === JOB) {
        s.say('Gas lifted the skin, so the pivot goes up with it.');
        yield s.set('tip', [CUT, 0, 0.12], 0.8);
        yield s.until(() => s.run.skin() > SKIN[1] - 0.005);
        yield s.set('pivot', [0, 0, SKIN[gas]], 1);
      }
      yield s.set('tip', [x, 0, z], 1.3);
      yield s.until(() => s.run.turn() > i);
    }
  },
});
