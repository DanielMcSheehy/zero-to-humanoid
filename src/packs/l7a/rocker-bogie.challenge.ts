import { bench, defineChallenge, v } from '@kit';
import { SHOW, towards } from './l7a-wheels-parts.ts';

const R = 0.055, GAP = 0.18, SIDE = 0.13; // metres: wheel radius, between axles, middle to wheel
const START = -0.85, LEDGE = 0.46, STEP = 0.06, END = 0.76; // the ledge is higher than an axle
const AIR = 2.5, DAY = 20; // seconds that wheels may hang in the air (added up), and until sunset
const KEEP = 0.04; // seconds without contact before a wheel counts as hanging

/** Half-buried rocks: x, side (1 is the far one), height. Left and right never match. */
const ROCKS = [
  [-0.4, -1, 0.045], [-0.26, 1, 0.05], [-0.1, -1, 0.055], [0.04, 1, 0.045],
] as const;
const WHEELS = [-1, 1].flatMap((s) => ['front', 'middle', 'rear'].map((at) => `${at}${s}`));

const wheel = (name: string, x: number, z: number) => `<body name="${name}" pos="${x} 0 ${z}"><joint name="${name}" axis="0 1 0" armature=".0008"/>
  <geom name="${name}" class="robot" type="cylinder" size="${R} .012" euler="90 0 0" mass=".15" friction="1.2 .005 .0001" priority="1" solref=".01 1" material="rubber"/>
  <geom class="show" type="cylinder" size="${R * 0.98} .024" euler="90 0 0" material="rubber"/>
  <geom name="hub_${name}" class="show" type="cylinder" size="${R * 0.62} .026" euler="90 0 0" material="steel"/>
  ${[0, 60, 120].map((a) => `<geom class="show" type="box" size="${R * 0.99} .025 .004" euler="0 ${a} 0" material="graphite"/>`).join('')}</body>`;
const bar = (x0: number, z0: number, x1: number, z1: number) => `<geom class="show" type="capsule" size=".009" fromto="${x0} 0 ${z0} ${x1} 0 ${z1}" material="brass"/>`;
const pin = (on: boolean) => `<geom class="show" type="cylinder" size=".016 .02" euler="90 0 0" material="${on ? 'sky' : 'iron'}"/>`;

export default defineChallenge({
  hook: 'Mars has no road. Six wheels only help if all six touch the ground.',
  goal: 'Reach the green zone before sunset. Keep all six wheels on the ground.',
  why: 'With all wheels pushing, a Mars rover climbs rocks taller than its axles, with no springs at all.',
  hints: ['Red wheels hang in the air and push nothing. Which frame lets them reach down?', 'Free both pivots. Hurry on flat ground, slow down on the rocks.', 'Rocker and bogie: about 35 cm/s on the flat, 9 cm/s on rocks and at the ledge.'],
  camera: { from: [0.02, -1.75, 0.95], look: [0.02, 0.02, 0.06] },
  mat: { size: [2.3, 1] },
  controls: {
    frame: { type: 'choice', label: 'Frame', options: { stiff: 'Stiff frame', rocker: 'One pivot', both: 'Rocker + bogie' }, value: 'stiff', rebuild: true },
    speed: { type: 'slider', label: 'Speed', min: 0, max: 40, step: 1, value: 0, unit: 'cm/s', keys: ['ArrowLeft', 'ArrowRight'] },
  },
  // The two rockers are geared to turn against each other, so the hull tilts by the average of both sides.
  mjcf: ({ frame }) => {
    const rocks = frame.value !== 'stiff', bogies = frame.value === 'both';
    return bench(`${SHOW}<default><default class="robot"><geom contype="1" conaffinity="0"/></default></default>
    <worldbody>
      ${ROCKS.map(([x, s, h]) => `<geom type="ellipsoid" size=".075 .07 ${h}" pos="${x} ${s * SIDE} 0" material="stone"/>`).join('')}
      <geom type="box" size=".33 .24 ${STEP / 2}" pos="${LEDGE + 0.33} 0 ${STEP / 2}" material="stone"/>
      <body name="rover" pos="${START} 0 ${R + 0.09}"><freejoint/>
        <geom class="robot" type="box" size=".13 .085 .03" pos="0 0 .035" mass="2.2" material="shell"/>
        <geom class="show" type="box" size=".17 .1 .004" pos="-.02 0 .069" material="sky"/>
        <geom class="show" type="cylinder" size=".008 .04" pos=".1 0 .11" material="steel"/>
        <body name="head" pos=".1 0 .17"><geom class="show" type="box" size=".035 .03 .025" material="shell"/></body>
        ${[-1, 1].map((s) => `<body name="rocker${s}" pos="0 ${s * SIDE} 0">${rocks ? `<joint name="rocker${s}" axis="0 1 0" damping=".05" armature=".001"/>` : ''}
          ${pin(rocks)}${bar(0, 0, GAP * 0.8, 0)}${bar(GAP * 0.8, 0, GAP, -0.09)}${bar(0, 0, -GAP / 2, -0.05)}
          <geom class="robot" type="capsule" size=".005" fromto="0 0 0 ${GAP * 0.8} 0 0" mass=".1" material="brass"/>
          ${wheel(`front${s}`, GAP, -0.09)}
          <body name="bogie${s}" pos="${-GAP / 2} 0 -.05">${bogies ? `<joint name="bogie${s}" axis="0 1 0" damping=".02" armature=".001"/>` : ''}
            ${pin(bogies)}${bar(0, 0, GAP / 2, -0.04)}${bar(0, 0, -GAP / 2, -0.04)}
            <geom class="robot" type="sphere" size=".008" mass=".08" material="brass"/>
            ${wheel(`middle${s}`, GAP / 2, -0.04)}${wheel(`rear${s}`, -GAP / 2, -0.04)}
          </body></body>`).join('')}
      </body>
    </worldbody>
    ${rocks ? '<equality><joint joint1="rocker1" joint2="rocker-1" polycoef="0 -1 0 0 0" solref=".004 1" solimp=".99 .999 .001"/></equality>' : ''}
    <actuator>${WHEELS.map((w) => `<velocity name="${w}" joint="${w}" kv=".5" forcerange="-1.2 1.2"/>`).join('')}</actuator>`);
  },
  start({ sim, controls, viz, hud, tell, fail, sfx, hold }) {
    const rover = sim.body('rover'), wheels = WHEELS.map((name) => ({ geom: sim.geom(name), motor: sim.actuator(name), hub: `hub_${name}`, air: 0, load: 0, shown: -1, arrow: viz.arrow('force', { scale: 0.008, width: 0.006 }) }));
    const face = viz.face(sim.body('head'), v(0, -0.031, 0), 0.04);
    const zone = viz.zone('box', v(0.12, 0.2, 0.05), v(END, 0, STEP + 0.05)), arrived = hold(0.5);
    const lifted = hud.gauge({ label: 'Wheels in the air', unit: 's', min: 0, max: AIR, digits: 1, color: 'danger' });
    const sun = hud.gauge({ label: 'Until sunset', unit: 's', min: 0, max: DAY, digits: 0, color: 'signal' });
    const at = v(0, 0, 0), up = v(0, 0, 0);
    let speed = 0, air = 0, time = 0, driving = false, held = 0, over = false, told = false;
    return {
      air: () => air,
      step(dt) {
        speed = towards(speed, controls.speed.value / 100, 0.5 * dt);
        driving ||= speed > 0;
        const live = driving && !over && held < 1;
        let hanging = 0;
        for (const w of wheels) {
          w.motor.ctrl = speed / R;
          const load = sim.contactForce(w.geom);
          w.load += (load - w.load) * Math.min(1, dt / 0.05);
          w.air = load > 0 ? 0 : w.air + dt;
          if (w.air > KEEP) hanging++;
        }
        const { x, y } = rover.pos;
        if (live) {
          time += dt;
          air += hanging * dt;
          if (air > AIR * 0.4 && !told) {
            told = true;
            sfx('tap');
            tell(controls.frame.value === 'both' ? 'Too fast: the wheels bounce off the rocks.' : 'Look at the red wheels: this frame holds them up in the air.');
          }
          const why = air > AIR ? (controls.frame.value === 'both' ? 'The wheels bounced too long. Drive slower over the rocks.' : 'Wheels hung in the air too long. This frame cannot bend enough.')
            : time > DAY ? 'Sunset. Drive faster where the ground is flat.'
              : x > END + 0.2 ? 'It drove past the green zone. Slow down in time.'
                : Math.abs(y) > 0.35 || rover.pos.z < 0 ? 'The rover slid off the track.' : '';
          if (why) {
            over = true;
            fail(why);
          }
        }
        held = arrived(!over && Math.abs(x - END) < 0.12 && speed < 0.02);
      },
      progress: () => (held === 1 ? 1 : 0.9 * Math.max(0, Math.min(1, (rover.pos.x - START) / (END - START))) + 0.09 * held),
      frame() {
        for (const w of wheels) {
          const state = w.air > KEEP ? 1 : 0;
          if (state !== w.shown) viz.tint(w.hub, state ? 0xe5484d : 0x3fb573, state ? 0.5 : 0.1);
          w.shown = state;
          w.arrow.visible = w.load > 0.5;
          at.copy(w.geom.pos);
          at.y -= 0.04;
          at.z -= R;
          w.arrow.set(at, up.setZ(w.load));
        }
        lifted.set(Math.min(AIR, air));
        sun.set(DAY - time);
        zone.fill = held;
        face.mood = held > 0 ? 'happy' : air > AIR * 0.6 ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    const rover = s.sim.body('rover');
    s.say('A stiff frame first: on the rocks, wheels hang in the air.');
    yield s.set('speed', 25, 0.5);
    yield s.until(() => s.run.air() > 1 || rover.pos.x > 0, 12);
    s.say('Free both pivots. Now every wheel can reach down.');
    yield s.set('speed', 0, 0.2);
    yield s.set('frame', 'both', 0.6);
    yield s.set('speed', 35, 0.4);
    yield s.until(() => rover.pos.x > -0.62);
    s.say('Slowly over the rocks, so that nothing bounces.');
    yield s.set('speed', 9, 0.4);
    yield s.until(() => rover.pos.x > END - 0.03, 20);
    yield s.set('speed', 0, 0.2);
    yield s.wait(1);
  },
});
