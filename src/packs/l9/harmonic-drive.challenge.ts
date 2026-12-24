import { MathUtils } from 'three';
import { bench, defineChallenge, heat, v } from '@kit';
import { DEG, FlexCup, follow, gear, group, ringGear, TAU } from './l9-gears-parts.ts';

const X = -0.36, Z = 0.46, R = 0.13; // the elbow and the radius of its gearbox
const RATIO = 20; // turns of the motor for one turn of the forearm, in both gearboxes
const PLAY = 7; // degrees the forearm is loose in the plain gears
const REACH = 0.36, FAR = 0.94, BALLOON = 0.055; // elbow to hand, elbow to balloons, radius
const AIMS = [-17, 21, 3]; // degrees, one balloon each
const HEATING = 1.5; // seconds of light on one spot
const GUST = 11; // N, upwards on the hand

export default defineChallenge({
  hook: 'The elbow does not move. The hand wobbles anyway.',
  goal: 'Keep the light on each balloon until it pops. The fan blows in gusts.',
  why: 'A harmonic drive has no play, so a robot hand stays where the elbow points it. It is also flat and light.',
  hints: [
    'Plain gears are loose: each gust lifts the hand before the teeth touch again.',
    'Take the harmonic drive. Its thin cup is pressed into the ring on both sides, with no gap.',
    'With the harmonic drive, try about -0.9, then 1.2, then 0.2 motor turns.',
  ],
  simplified: 'Teeth and light are drawn, with exact ratios in the physics. The play of the plain gears is larger than in a good gearbox.',
  camera: { from: [0.03, -1.75, 0.75], look: [0.03, 0, 0.47] },
  mat: { size: [1.4, 0.8] },
  controls: {
    turns: { type: 'slider', label: 'Motor turns', min: -2, max: 2, value: 0, step: 0.02, keys: ['ArrowDown', 'ArrowUp'] },
    gears: { type: 'choice', label: 'Elbow gearbox', options: { plain: 'Plain gears', harmonic: 'Harmonic drive' }, value: 'plain', rebuild: true },
  },
  mjcf: ({ gears }) => bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <body name="robot" pos="-.5 .16 0">
        <geom class="ghost" type="box" size=".1 .07 .02" pos="0 0 .02" material="graphite"/>
        <geom class="ghost" type="cylinder" size=".035 .12" pos="0 0 .14" material="graphite"/>
        <geom class="ghost" type="box" size=".1 .065 .15" pos="0 0 .4" material="shell"/>
        <geom class="ghost" type="cylinder" size=".03 .03" pos="0 0 .57" material="graphite"/>
        <geom class="ghost" type="box" size=".085 .06 .065" pos="0 0 .65" material="shell"/>
        <geom class="ghost" type="capsule" size=".035" fromto=".02 -.08 .47 ${X + 0.5} -.08 ${Z}" material="sky"/>
      </body>
      <geom class="ghost" type="cylinder" size="${R + 0.022} .02" pos="${X} .055 ${Z}" euler="90 0 0" material="shell"/>
      <body name="motor" pos="${X} 0 ${Z}"><joint name="motor" axis="0 -1 0" armature=".0004"/><geom class="ghost" type="sphere" size=".01" mass=".01" group="3"/></body>
      <body name="out" pos="${X} 0 ${Z}"><joint name="out" axis="0 -1 0" armature=".01"/><geom class="ghost" type="sphere" size=".01" mass=".01" group="3"/></body>
      <body name="arm" pos="${X} 0 ${Z}">
        <joint name="arm" axis="0 -1 0" damping=".12"/>
        <geom class="ghost" type="cylinder" size=".05 .008" pos="0 -.036 0" euler="90 0 0" mass=".1" material="sky"/>
        <geom class="ghost" type="capsule" size=".024" fromto="0 -.05 0 ${REACH - 0.06} -.05 0" mass=".35" material="sky"/>
        <geom class="ghost" type="box" size=".035 .028 .028" pos="${REACH - 0.03} -.05 0" mass=".15" material="graphite"/>
        <geom class="ghost" type="cylinder" size=".016 .03" pos="${REACH + 0.03} -.05 0" euler="0 90 0" mass=".05" material="steel"/>
        <site name="lamp" pos="${REACH + 0.06} -.05 0"/><site name="hand" pos="${REACH - 0.03} -.05 0"/>
      </body>
      <geom class="ghost" type="cylinder" size=".075 .02" pos="${X + REACH - 0.03} -.05 .02" material="graphite"/>
      <geom class="ghost" type="cylinder" size=".062 .004" pos="${X + REACH - 0.03} -.05 .043" material="mint"/>
      <geom class="ghost" type="capsule" size=".008" fromto="${X + 1.03} -.05 0 ${X + 1.03} -.05 .86" material="steel"/>
      ${AIMS.map((a, i) => `
        <geom class="ghost" type="capsule" size=".003" fromto="${X + 1.03} -.05 ${Z + FAR * Math.sin(a * DEG)} ${X + FAR * Math.cos(a * DEG)} -.05 ${Z + FAR * Math.sin(a * DEG)}" material="steel"/>
        <geom name="balloon${i}" class="ghost" type="sphere" size="${BALLOON}" pos="${X + FAR * Math.cos(a * DEG)} -.05 ${Z + FAR * Math.sin(a * DEG)}" material="rose"/>`).join('')}
    </worldbody>
    <tendon><fixed name="play" limited="true" range="${-PLAY / 2 * DEG} ${PLAY / 2 * DEG}" solreflimit=".006 1" solimplimit=".99 .999 .001"><joint joint="arm" coef="1"/><joint joint="out" coef="-1"/></fixed></tendon>
    <equality>
      <joint joint1="out" joint2="motor" polycoef="0 ${1 / RATIO} 0 0 0" solref=".004 1" solimp=".99 .999 .001"/>
      ${gears.value === 'harmonic' ? '<joint joint1="arm" joint2="out" solref=".004 1" solimp=".99 .999 .001"/>' : ''}
    </equality>
    <actuator><position name="motor" joint="motor" kp="3" dampratio="1"/></actuator>`),

  start({ sim, controls, viz, hud, rng, hold, tell, sfx }) {
    const harmonic = controls.gears.value === 'harmonic';
    const motor = sim.joint('motor'), out = sim.joint('out'), arm = sim.joint('arm'), servo = sim.actuator('motor');
    const lamp = sim.site('lamp'), hand = sim.site('hand'), armBody = sim.body('arm');
    const face = viz.face(sim.body('robot'), v(0, -0.062, 0.65), 0.07);
    const balloons = AIMS.map((_, i) => ({ mesh: viz.scene.meshes[sim.geom(`balloon${i}`).id]!, pos: sim.geom(`balloon${i}`).pos.clone() }));

    // The insides of the elbow, cut open.
    const cup = harmonic ? new FlexCup(40, R, 0.03) : null;
    if (cup) viz.add(group(ringGear(42, R, R + 0.02, 0.03, 'steel'), cup.mesh, cup.plug)).position.set(X, 0, Z);
    // Two pairs of plain gears need far more room for the same 20 to 1: 10 teeth on 50, then 10 on 40.
    const plain = harmonic ? [] : [gear(40, R, 0.02, 'brass'), gear(10, R / 4, 0.022, 'steel'), gear(50, R, 0.02, 'brass'), gear(10, R / 5, 0.022, 'player')].map((g) => viz.add(g));
    const mid = v(X - 0.02, 0, Z - 1.25 * R), up = -Math.PI / 2;
    if (!harmonic) {
      mid.x = X;
      plain[0].position.set(X, 0.012, Z);
      plain[1].position.copy(mid).setY(0.012);
      plain[2].position.copy(mid).setY(0.036);
      plain[3].position.set(mid.x, 0.036, mid.z - 1.2 * R);
    }

    const beam = viz.line('energy', { width: 0.005, shadow: false }), aim = viz.line('goal', { width: 0.002, shadow: false });
    const wind = viz.arrow('force', { scale: 0.012, unit: 'N', labelAt: 'tail' });
    const plot = hud.plot({ label: 'Hand off its aim', unit: '°', min: -2, max: 10, seconds: 6, lines: [{ label: 'loose', color: 'signal' }], goal: [-1, 1] });
    const hub = v(X, -0.05, Z), end = v(0, 0, 0), gust = v(0, 0, 0), jet = v(0, 0, 1.6), nozzle = v(X + REACH - 0.03, -0.05, 0.06);
    const lit = hold(HEATING);
    let turn = 0, blow = 0, wait = 1, warm = 0, told = 0, lost = 0, way = 0;
    const off = () => (turn < AIMS.length ? arm.pos / DEG - AIMS[turn] : 90);

    return {
      turn: () => turn,
      step(dt) {
        // Slider up is always forearm up. Inside the harmonic drive the motor turns the other way round.
        const goal = controls.turns.value * TAU;
        servo.ctrl += MathUtils.clamp(goal - servo.ctrl, -9 * dt, 9 * dt);
        if ((wait -= dt) <= 0) {
          blow = 0.4;
          wait = rng.range(0.85, 1.15);
          sfx('whoosh', 0.15);
        }
        blow -= dt;
        if (turn < AIMS.length) way += Math.abs(motor.vel) * dt;
        gust.z += MathUtils.clamp((blow > 0 ? GUST : 0) - gust.z, -200 * dt, 200 * dt);
        armBody.push(gust, hand.pos);
        plot.push((arm.pos - out.pos) / DEG + (harmonic ? 0 : PLAY / 2));
        if (turn === AIMS.length) return;
        const hit = Math.abs(off()) * DEG < Math.asin(BALLOON / FAR), was = warm;
        warm = lit(hit);
        if (!hit && was > 0.15 && !harmonic && Math.abs(goal - motor.pos) < 0.3 && ++lost % 3 === 1) tell('The motor stands still, but the loose gears let the hand jump.');
        if (warm >= 1) {
          viz.pop('Pop!', balloons[turn].pos, 'goal');
          viz.puff(balloons[turn].pos, undefined, { count: 10, size: 0.03, spread: 0.5 });
          sfx('pop');
          turn++;
          warm = 0;
          lit(false);
          told = 1.5;
        }
        told -= dt;
      },
      progress: () => (turn + (turn < AIMS.length ? warm : 0)) / AIMS.length,
      live(n) {
        n.harmonic = Number(harmonic);
        n.N_ring = 42;
        n.N_cup = 40;
        n.m = motor.pos / DEG;
        // With plain gears the arm rests on the lower side of the gap, and a gust lifts it to the other.
        n.gap = harmonic ? 0 : (arm.pos - out.pos) / DEG + PLAY / 2;
        n.a = n.m / RATIO + n.gap;
        n.way = way / TAU;
        return { formula: harmonic ? 'harmonic' : 'plain' };
      },
      frame() {
        if (cup) cup.set(-motor.pos, out.pos);
        else {
          // The big gear sits on the arm, so the play shows as a gap between its teeth and the small gear.
          follow(plain[0], armBody);
          plain[0].position.setY(0.012);
          const between = -out.pos * 4;
          plain[1].rotation.y = -(between - up);
          plain[2].rotation.y = -between;
          plain[3].rotation.y = -(motor.pos - up);
        }
        const k = turn < AIMS.length && Math.abs(off()) * DEG < Math.asin(BALLOON / FAR) ? FAR - BALLOON : 1.0;
        end.set(X + k * Math.cos(arm.pos), -0.05, Z + k * Math.sin(arm.pos));
        beam.set(lamp.pos, end);
        aim.visible = turn < AIMS.length;
        if (aim.visible) aim.set(hub, balloons[turn].pos);
        wind.set(hand.pos, gust);
        if (gust.z > 1) viz.puff(nozzle, jet, { size: 0.016, spread: 0.1 });
        for (let i = 0; i < balloons.length; i++) {
          balloons[i].mesh.visible = i >= turn;
          if (i === turn) viz.tint(`balloon${i}`, warm > 0 ? heat(0.4 + 0.6 * warm) : 0x1fae63, 0.25);
        }
        face.mood = turn === AIMS.length || told > 0 ? 'happy' : !harmonic && gust.z > 1 ? 'dizzy' : 'calm';
      },
    };
  },
  *solution(s) {
    s.say('Plain gears are loose. Each gust throws the light off the balloon.');
    yield s.set('turns', -0.92, 1);
    yield s.wait(3);
    s.say('Harmonic drive: an oval plug presses the thin cup into the ring. No gap.');
    yield s.set('gears', 'harmonic');
    for (const [i, turns] of [-0.94, 1.16, 0.16].entries()) {
      if (i === 1) s.say('The cup has two teeth less than the ring: one motor turn moves it by two teeth.');
      yield s.set('turns', turns, 1);
      yield s.until(() => s.run.turn() > i, 8);
    }
  },
});
