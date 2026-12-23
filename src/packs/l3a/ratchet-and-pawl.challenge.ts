import { bench, defineChallenge, v } from '@kit';
import { plate, polar } from './l3a-motion-shapes.ts';

const DEG = Math.PI / 180, TEETH = 12, PITCH = 360 / TEETH; // degrees per tooth
const LOW = 0.125, HIGH = 0.15, DRUM = 0.06; // radii in metres: between teeth, tips, rope
const HUB = { x: -0.12, z: 0.36 }, ARM = 0.36, SWING = 35; // lever: length in metres, degrees up and down
const KG = 10, CLICK = DRUM * PITCH * DEG; // metres of lift per tooth
const LOAD = 0.46 + 0.035, TOP = 0.74, BOX = 0.075; // x of the load, height of the pulley, half the basket
/** Heights to hold, in teeth. The last one is lower than the one before. */
const MARKS = [5, 8, 7] as const;

const saw = Array.from({ length: TEETH }, (_, i) => [polar(LOW, i * PITCH - 0.01), polar(HIGH, i * PITCH)]).flat();
const tooth = [polar(0.1, 0), polar(HIGH, 0), polar(LOW, PITCH), polar(0.1, PITCH)];

/** A pawl whose tip rests between two teeth at angle `at`. Its hinge lies a little outside the tangent, so the load pulls it in. */
function pawl(name: string, at: number, x: number, z: number): string {
  const [nx, nz] = polar(1, at), tip = LOW + 0.008, long = 0.11;
  const px = tip * nx + long * nz + 0.008 * nx, pz = tip * nz - long * nx + 0.008 * nz;
  const dx = tip * nx - px, dz = tip * nz - pz;
  return `<body name="${name}" pos="${x + px} 0 ${z + pz}">
    <joint name="${name}" axis="0 -1 0" range="-16 6" armature=".0004" damping=".008"/>
    <geom class="ghost" type="capsule" size=".009" fromto="0 0 0 ${dx} 0 ${dz}" mass=".03" material="player"/>
    <geom class="ghost" type="cylinder" size=".014 .02" euler="90 0 0" mass=".01" material="graphite"/>
    <geom type="capsule" group="3" size=".007" fromto="${dx} -.008 ${dz} ${dx} .008 ${dz}" mass=".01" contype="2" conaffinity="0" condim="1" solref=".004 1"/>
  </body>`;
}
const [bx, bz] = polar(0.18, 111);

export default defineChallenge({
  hook: 'Your lever only goes up and down. The basket should only go up.',
  goal: 'Park the robot at each green mark and take your hand off.',
  why: 'A pawl holds a load with no power. Winches, jacks and robot brakes use it, so a power cut drops nothing.',
  hints: ['Pump the yellow lever. Without the pawl, every gain is lost.', 'Pawl on: each click is safe. Pump and count the clicks.', 'Too high? Hand off, then flick the pawl off and on: the basket sinks click by click.'],
  simplified: 'The lever presses its own pawl in only while you hold it or while the pawl is on. The basket sinks slowly, as if braked.',
  camera: { from: [0, -1.95, 0.75], look: [0.02, 0, 0.4] },
  mat: { size: [1.4, 0.7] },
  controls: {
    hand: { type: 'grab', label: 'Pull the lever', bodies: { lever: 'Lever' }, maxForce: 60, arrowScale: 0.0025 },
    pawl: { type: 'toggle', label: 'Pawl', key: 'Space' },
  },

  mjcf: bench(`
    <asset>${plate('saw', saw, 0.012)}${plate('tooth', tooth, 0.012, polar(0.115, PITCH / 2))}</asset>
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <geom class="ghost" type="box" size=".5 .07 .012" pos="${HUB.x + 0.3} .07 .012" material="graphite"/>
      <geom class="ghost" type="box" size=".025 .015 .19" pos="${HUB.x} .1 .19" material="shell"/>
      <geom class="ghost" type="box" size=".015 .015 ${TOP / 2}" pos=".46 .1 ${TOP / 2}" material="shell"/>
      <geom class="ghost" type="cylinder" size=".032 .02" pos=".46 .05 ${TOP}" euler="90 0 0" material="steel"/>
      <geom class="ghost" type="capsule" size=".01" fromto="${HUB.x} .1 .3 ${HUB.x + 0.167} .03 ${HUB.z + 0.07}" material="shell"/>
      <site name="drum" pos="${HUB.x - 0.02} .05 ${HUB.z + DRUM}"/><site name="over" pos=".445 .05 ${TOP + 0.034}"/><site name="edge" pos="${LOAD} .05 ${TOP}"/>
      <body name="wheel" pos="${HUB.x} 0 ${HUB.z}" euler="90 0 0">
        <joint name="wheel" axis="0 0 1" armature=".004"/>
        <geom class="ghost" type="mesh" mesh="saw" mass=".5" material="steel"/>
        <geom class="ghost" type="cylinder" size="${DRUM} .03" pos="0 0 -.045" mass=".2" material="wood"/>
        <geom class="ghost" type="cylinder" size=".02 .05" pos="0 0 -.02" mass=".1" material="graphite"/>
        ${Array.from({ length: TEETH }, (_, i) => `<geom type="mesh" mesh="tooth" group="3" euler="0 0 ${i * PITCH}" mass="0" contype="0" conaffinity="2" condim="1"/>`).join('')}
      </body>
      ${pawl('hold', 60, HUB.x, HUB.z)}
      <body name="lever" pos="${HUB.x - ARM} 0 ${HUB.z}">
        <joint name="lever" pos="${ARM} 0 0" axis="0 -1 0" range="${-SWING} ${SWING}" stiffness="1.2" springref="${-SWING * 1.6}" damping=".12" armature=".01"/>
        <geom class="ghost" type="sphere" size=".032" pos="0 -.03 0" mass=".05" material="player"/>
        <geom class="ghost" type="capsule" size=".012" fromto="0 -.03 0 ${ARM} -.03 0" mass=".1" material="graphite"/>
        <geom class="ghost" type="capsule" size=".01" fromto="${ARM} -.03 0 ${ARM + bx} -.03 ${bz}" mass=".05" material="graphite"/>
        ${pawl('drive', 150, ARM, 0)}
      </body>
      <body name="load" pos="${LOAD} .05 ${BOX + 0.004}">
        <joint name="load" type="slide" axis="0 0 1" range="0 .36" damping="1000"/>
        <geom class="ghost" type="box" size="${BOX} .06 .03" pos="0 0 -.045" mass="${KG - 1}" material="wood"/>
        <geom class="ghost" type="box" size=".05 .045 .05" pos="0 0 .03" mass="1" material="shell"/>
        <site name="hook" pos="0 0 .08"/>
      </body>
    </worldbody>
    <tendon><spatial width=".004" material="graphite"><site site="drum"/><site site="over"/><site site="edge"/><site site="hook"/></spatial></tendon>
    <equality><joint joint1="load" joint2="wheel" polycoef="0 ${DRUM} 0 0 0" solref=".004 1"/></equality>
    <contact><exclude body1="lever" body2="wheel"/></contact>
    <actuator><motor name="hold" joint="hold"/><motor name="drive" joint="drive"/></actuator>`),

  start({ sim, controls, viz, hud, tell, sfx, hold }) {
    const hand = controls.hand.value, wheel = sim.joint('wheel'), load = sim.body('load');
    const spring = sim.actuator('hold'), drive = sim.actuator('drive');
    const face = viz.face(load, v(0, -0.047, 0.035), 0.04), parked = hold(1.2);
    const height = (teeth: number) => BOX + 0.004 + teeth * CLICK;
    const zone = viz.zone('box', v(BOX + 0.02, 0.07, 0.012), v(LOAD, 0.05, 0));
    const weight = viz.arrow('force', { scale: 0.0012, unit: 'N' }), down = v(0, 0, -9.81 * KG), under = v(0, 0, 0);
    const gauge = hud.gauge({ label: 'Lifted', unit: 'clicks', min: 0, max: 11, digits: 0, color: 'signal' });
    const count = viz.label('', 'signal'), over = v(LOAD, 0, TOP - 0.1);
    let mark = 0, tooth = 0, top = 0, lost = 0, held = 0;
    const teeth = () => wheel.pos / DEG / PITCH;
    return {
      mark: () => mark, teeth,
      step() {
        hand.target.y = hand.point.y;
        drive.ctrl = controls.pawl.value || hand.body !== null ? 0.1 : -0.6; // a grip on the lever presses its own pawl in
        spring.ctrl = controls.pawl.value ? 0.1 : -0.6;
        const now = Math.floor(teeth() + 0.05);
        if (now !== tooth) sfx('tap', 0.6);
        tooth = now;
        top = Math.max(top, teeth());
        if (!controls.pawl.value && mark === 0 && top > 1 && teeth() < 0.3) {
          top = 0;
          if (lost++ % 3 === 0) tell('Everything you gained is lost. The wheel needs a pawl that locks it.');
        }
      },
      live(n) {
        n.r = DRUM;
        n.N = TEETH;
        n.s = CLICK;
        n.on = Number(controls.pawl.value);
        n.clicks = Math.round(teeth());
      },
      progress() {
        if (mark === MARKS.length) return 1;
        const there = controls.pawl.value && hand.body === null && Math.abs(teeth() - MARKS[mark]) < 0.35;
        held = zone.fill = parked(there);
        if (held < 1) return (mark + held * 0.95) / MARKS.length;
        viz.pop('Parked!', over, 'goal');
        sfx('ding');
        if (++mark === 2) tell('One click down now: hand off, then flick the pawl off and on.');
        else if (mark === 1) tell('Holds without power. Now higher.');
        return mark / MARKS.length;
      },
      frame() {
        const goal = MARKS[Math.min(mark, MARKS.length - 1)];
        // In the hand, a tooth counts only when the pawl has dropped in behind it: let go before that and it is lost.
        const clicks = hand.body === null ? Math.round(teeth()) : Math.floor(teeth() - 0.05), off = goal - clicks;
        zone.pos.z = height(goal) - BOX - 0.012;
        zone.visible = mark < MARKS.length;
        under.x = load.pos.x;
        under.y = -0.03;
        under.z = load.pos.z - 0.03;
        weight.set(under, down);
        gauge.set(Math.max(0, clicks));
        count.visible = mark < MARKS.length;
        if (off === 0) count.text = 'Hand off';
        else count.number(Math.abs(off), off > 0 ? 'up' : 'down');
        count.at(load.pos, 0.14);
        face.mood = mark === MARKS.length || held > 0 ? 'happy' : wheel.vel < -1 ? 'dizzy' : 'calm';
      },
    };
  },

  *solution(s) {
    const x = HUB.x - ARM, down = [x + 0.06, 0, 0.13] as const, up = [x + 0.06, 0, 0.58] as const;
    s.say('Pump without the pawl: up and down again, nothing gained.');
    yield s.drag('hand', 'lever', down, 0.8);
    yield s.drag('hand', 'lever', up, 0.8);
    yield s.wait(0.8);
    s.say('Pawl on. Now the wheel turns one way only.');
    yield s.set('pawl', true);
    for (const goal of [MARKS[0], MARKS[1]]) {
      const before = s.run.mark();
      if (before === 1) s.say('Higher. Every click is safe at once.');
      while (s.run.teeth() < goal - 0.3) {
        // The full swing gains two clicks, a shorter one gains one.
        yield s.drag('hand', 'lever', goal - s.run.teeth() > 1.5 ? [x + 0.06, 0, 0.02] : down, 0.8);
        yield s.wait(0.2);
        yield s.drag('hand', 'lever', up, 0.5);
        yield s.wait(0.2);
      }
      yield s.drop('hand');
      s.say('Hand off: the pawl holds it, without any power.');
      yield s.until(() => s.run.mark() > before);
    }
    s.say('One down: lift the pawl for a moment.');
    yield s.set('pawl', false);
    yield s.until(() => s.run.teeth() < MARKS[2] + 0.85);
    yield s.set('pawl', true);
    yield s.until(() => s.run.mark() === MARKS.length);
  },
});
