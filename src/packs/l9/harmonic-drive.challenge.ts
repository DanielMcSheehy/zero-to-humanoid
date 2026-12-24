import { MathUtils, SphereGeometry } from 'three';
import { bench, defineChallenge, heat, v } from '@kit';
import { DEG, FlexCup, follow, gear, group, ringGear, solid, TAU } from './l9-gears-parts.ts';

const X = -0.36, Z = 0.46, R = 0.13; // the elbow and the radius of its gearbox
const RATIO = 20; // turns of the motor for one turn of the forearm, in both gearboxes
const PLAY = 7; // degrees the forearm is loose in the plain gears
const REACH = 0.36, FAR = 0.94, BALLOON = 0.055; // elbow to hand, elbow to balloons, radius
const AIMS = [-17, -6, 5, 13, 21]; // degrees where a balloon can be
const POPS = 5; // to do; every miss takes one away
const HEATING = 2; // seconds of light on one spot
const NOTICE = 2.2, AIMED = 1.3; // seconds from the first sight of wind or hammer to the first push, and how many of them are left once the light is on the balloon
const CHANGE = 0.3; // the share of new balloons with other weather: at one half, pressing the other button each time would win
const TURNS = 0.6; // the share of balloons where the weather turns while the light is on
const GUST = 11; // N, upwards on the hand
const BLOW = 150, BEAT = 1.3, FALL = 0.3; // N downwards for a moment, seconds from blow to blow, seconds the hammer falls
const SKIP = 18; // degrees: a hard blow makes the thin cup skip two teeth
type Weather = 'wind' | 'blows';

export default defineChallenge({
  hook: 'Wind from below, a hammer from above, and the light must not move.',
  goal: 'Pop 5 balloons with the light. The weather turns, and a miss costs one.',
  why: 'A harmonic drive has no play, so a robot hand stays where the elbow points it. It is also flat and light.',
  hints: [
    'Plain gears have a gap: the wind lifts the hand before the teeth touch again.',
    'The harmonic drive has no gap, but its thin cup skips teeth under a hard blow.',
    'Wind: harmonic drive. Hammer: plain gears. Change over as soon as the other one comes.',
  ],
  simplified: 'Teeth and hammer are drawn, their pushes are real. The gap is larger than in a good gearbox, and the cup skips at every blow.',
  camera: { from: [0.03, -1.75, 0.75], look: [0.03, 0, 0.47] },
  mat: { size: [1.4, 0.8] },
  controls: {
    turns: { type: 'slider', label: 'Motor turns', min: -2, max: 2, value: 0, step: 0.02, keys: ['ArrowDown', 'ArrowUp'] },
    gears: { type: 'choice', label: 'Elbow gearbox', options: { plain: 'Plain gears', harmonic: 'Harmonic drive' }, value: 'plain' },
  },
  mjcf: bench(`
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
      <body name="balloon" mocap="true" pos="${X + FAR} -.05 ${Z}">
        <geom name="balloon" class="ghost" type="sphere" size="${BALLOON}" material="rose"/>
      </body>
    </worldbody>
    <tendon><fixed name="play" limited="true" range="${-PLAY / 2 * DEG} ${PLAY / 2 * DEG}" solreflimit=".006 1" solimplimit=".99 .999 .001"><joint joint="arm" coef="1"/><joint joint="out" coef="-1"/></fixed></tendon>
    <equality>
      <joint name="reduce" joint1="out" joint2="motor" polycoef="0 ${1 / RATIO} 0 0 0" solref=".004 1" solimp=".99 .999 .001"/>
      <joint name="tight" joint1="arm" joint2="out" active="false" solref=".004 1" solimp=".99 .999 .001"/>
    </equality>
    <actuator><position name="motor" joint="motor" kp="3" dampratio="1"/></actuator>`),

  start({ sim, controls, viz, hud, rng, tell, sfx }) {
    const motor = sim.joint('motor'), out = sim.joint('out'), arm = sim.joint('arm'), servo = sim.actuator('motor');
    const lamp = sim.site('lamp'), hand = sim.site('hand'), armBody = sim.body('arm'), balloon = sim.body('balloon');
    const tight = sim.equality('tight'), reduce = sim.equality('reduce').address, skin = viz.scene.meshes[sim.geom('balloon').id]!;
    const face = viz.face(sim.body('robot'), v(0, -0.062, 0.65), 0.07);

    // The insides of the elbow, cut open.
    const cup = new FlexCup(40, R, 0.03), wave = viz.add(group(ringGear(42, R, R + 0.02, 0.03, 'steel'), cup.mesh, cup.plug));
    wave.position.set(X, 0, Z);
    // Two pairs of plain gears need far more room for the same 20 to 1: 10 teeth on 50, then 10 on 40.
    const plain = [gear(40, R, 0.02, 'brass'), gear(10, R / 4, 0.022, 'steel'), gear(50, R, 0.02, 'brass'), gear(10, R / 5, 0.022, 'player')].map((g) => viz.add(g));
    const mid = v(X, 0, Z - 1.25 * R), up = -Math.PI / 2;
    plain[0].position.set(X, 0.012, Z);
    plain[1].position.copy(mid).setY(0.012);
    plain[2].position.copy(mid).setY(0.036);
    plain[3].position.set(mid.x, 0.036, mid.z - 1.2 * R);

    const hammer = viz.add(solid(new SphereGeometry(0.042, 24, 16), 'iron')), rope = viz.line('signal', { width: 0.004 }), string = viz.line('signal', { width: 0.004 });
    const beam = viz.line('energy', { width: 0.005, shadow: false }), aim = viz.line('goal', { width: 0.002, shadow: false });
    const wind = viz.arrow('force', { scale: 0.012, unit: 'N', labelAt: 'tail' }), knock = viz.arrow('force', { scale: 0.0008 }), sign = viz.label('', 'force'), calm = v(0, 0, 0);
    const plot = hud.plot({ label: 'Hand off its aim', unit: '°', min: -2, max: 10, seconds: 6, lines: [{ label: 'loose', color: 'signal' }], goal: [-1, 1] });
    const hub = v(X, -0.05, Z), end = v(0, 0, 0), gust = v(0, 0, 0), strike = v(0, 0, -BLOW), place = v(0, 0, 0), jet = v(0, 0, 1.6), nozzle = v(X + REACH - 0.03, -0.05, 0.06);
    let turn = 0, blow = 0, wait = 1, warm = 0, told = 0, lost = 0, way = 0, harmonic = false, over = 0, beat = 0, aimed = 0, seen = false, faced = false, pause = 0, mark = 0, skipped = 0;
    let weather: Weather = 'wind';

    const off = () => arm.pos / DEG - aimed;
    const show = () => {
      place.set(X + FAR * Math.cos(aimed * DEG), -0.05, Z + FAR * Math.sin(aimed * DEG));
      balloon.place(place);
    };
    /** Both gearboxes let the arm rest at the same place: the plain gears on the lower side of their gap. */
    const mesh = () => { sim.model.eq_data[reduce] = (harmonic ? 0 : PLAY / 2) * DEG - skipped * DEG; };
    /** Wind or hammer comes into sight, and a little later it pushes. */
    const comes = (what: Weather) => {
      weather = what;
      pause = NOTICE;
      faced = false;
      wait = lost = beat = blow = 0;
      sfx('pop', 0.6);
    };
    const other = (): Weather => (weather === 'wind' ? 'blows' : 'wind');
    /** The next balloon, somewhere else. */
    const next = () => {
      const was = aimed;
      while (Math.abs(aimed - was) < 9) aimed = rng.pick(AIMS);
      comes(rng.next() < CHANGE ? other() : weather);
      mark = rng.next() < TURNS ? rng.range(0.4, 0.7) : Infinity;
      warm = skipped = 0;
      seen = false;
      mesh();
      show();
    };
    const miss = (why: string) => {
      tell(turn > 0 ? `${why} One balloon less.` : why);
      turn = Math.max(0, turn - 1);
      sfx('fail', 0.4);
      over = 1.2;
    };
    aimed = AIMS[0];
    mark = 0.5;
    comes('wind');
    mesh();
    show();

    return {
      turn: () => turn,
      weather: () => weather,
      aim: () => aimed,
      missed: () => over > 0,
      step(dt) {
        if (harmonic !== (controls.gears.value === 'harmonic')) {
          harmonic = !harmonic;
          tight.active = harmonic;
          mesh();
          sfx('tap');
        }
        // Slider up is always forearm up. Inside the harmonic drive the motor turns the other way round.
        const goal = controls.turns.value * TAU;
        servo.ctrl += MathUtils.clamp(goal - servo.ctrl, -9 * dt, 9 * dt);
        const busy = turn < POPS;
        if (pause > AIMED || seen) pause -= dt; // nobody has to aim and to change gears at once
        if (weather === 'wind' && pause <= 0 && (wait -= dt) <= 0) {
          blow = 0.4;
          wait = rng.range(0.85, 1.15);
          sfx('whoosh', 0.15);
        }
        if (blow > 0 && (blow -= dt) <= 0 && seen) faced = true;
        gust.z += MathUtils.clamp((blow > 0 ? GUST : 0) - gust.z, -200 * dt, 200 * dt);
        if (busy) way += Math.abs(motor.vel) * dt;
        armBody.push(gust, hand.pos);
        if (weather === 'blows' && busy && pause <= 0) {
          const before = beat;
          beat += dt;
          const hit = before < FALL && beat >= FALL;
          if (beat >= FALL && beat < FALL + 0.02) armBody.push(strike, hand.pos);
          if (beat >= BEAT) beat = 0;
          if (hit) sfx('thud', 0.5);
          if (hit && seen) faced = true;
          if (hit && harmonic && over <= 0) {
            skipped = SKIP;
            mesh();
            viz.pop('Two teeth skipped', hub, 'danger');
            miss('The blow bent the thin cup: it skipped two teeth, and the hand hangs lower.');
          }
        }
        plot.push((arm.pos - out.pos) / DEG + (harmonic ? 0 : PLAY / 2) - skipped);
        told -= dt;
        if (!busy) return;
        if (over > 0) {
          // The balloon floats away.
          balloon.place(end.copy(place).setZ(place.z + 0.5 * (1.2 - over)));
          if ((over -= dt) <= 0) next();
          return;
        }
        const hit = Math.abs(off()) * DEG < Math.asin(BALLOON / FAR);
        warm = hit ? warm + dt / HEATING : Math.max(0, warm - 1.5 * dt);
        if (hit && warm > 0.1) seen = true;
        if (seen && !hit && !harmonic && gust.z > 1) {
          lost += dt;
          if (lost > 0.22) return miss('The gap between the teeth let the wind lift the hand.');
        }
        // It neither turns nor pops before the hand has stood what is there now.
        if (!faced) warm = Math.min(warm, 0.98, mark);
        else if (warm >= mark) {
          mark = Infinity;
          comes(other());
        }
        if (warm >= 1) {
          viz.pop('Pop!', balloon.pos, 'goal');
          viz.puff(balloon.pos, undefined, { count: 10, size: 0.03, spread: 0.5 });
          sfx('pop');
          turn++;
          told = 1.5;
          if (turn < POPS) next();
        }
      },
      progress: () => (turn + (turn < POPS && over <= 0 ? warm : 0)) / POPS,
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
        const busy = turn < POPS, blows = busy && weather === 'blows';
        wave.visible = harmonic;
        for (const g of plain) g.visible = !harmonic;
        if (harmonic) cup.set(-motor.pos, out.pos);
        else {
          // The big gear sits on the arm, so the play shows as a gap between its teeth and the small gear.
          follow(plain[0], armBody);
          plain[0].position.setY(0.012);
          const between = -out.pos * 4;
          plain[1].rotation.y = -(between - up);
          plain[2].rotation.y = -between;
          plain[3].rotation.y = -(motor.pos - up);
        }
        const k = busy && Math.abs(off()) * DEG < Math.asin(BALLOON / FAR) ? FAR - BALLOON : 1.0;
        end.set(X + k * Math.cos(arm.pos), -0.05, Z + k * Math.sin(arm.pos));
        beam.set(lamp.pos, end);
        aim.visible = busy && over <= 0;
        if (aim.visible) aim.set(hub, place);
        string.visible = aim.visible;
        if (string.visible) string.set(place, end.copy(place).setX(X + 1.03));
        wind.set(hand.pos, gust);
        if (gust.z > 1) viz.puff(nozzle, jet, { size: 0.016, spread: 0.1 });
        // The hammer falls on the hand, and a rope lifts it again.
        hammer.visible = rope.visible = knock.visible = blows;
        if (blows) {
          const fall = Math.min(1, beat / FALL), high = beat < FALL ? 1 - fall * fall : MathUtils.smoothstep(beat, FALL, BEAT);
          hammer.position.copy(hand.pos).setZ(hand.pos.z + 0.07 + 0.26 * high);
          rope.set(hammer.position, end.copy(hammer.position).setZ(0.98));
          knock.set(end.copy(hand.pos).setZ(hand.pos.z + 0.14), beat >= FALL && beat < FALL + 0.15 ? strike : calm);
        }
        sign.visible = busy;
        sign.text = pause > 0 ? (blows ? 'a hammer comes' : 'wind comes') : blows ? 'hard blows' : 'wind';
        sign.at(end.copy(blows ? hammer.position : nozzle).setX(X + REACH + 0.13));
        skin.visible = busy;
        viz.tint('balloon', warm > 0 ? heat(0.4 + 0.6 * warm) : 0x1fae63, 0.25);
        face.mood = !busy || told > 0 ? 'happy' : over > 0 || (!harmonic && gust.z > 1) ? 'dizzy' : 'calm';
      },
    };
  },
  *solution(s) {
    const { run } = s;
    s.say('Plain gears have a gap. Each gust throws the light off the balloon.');
    yield s.set('turns', run.aim() / 18, 0.8);
    yield s.until(() => run.missed(), 6);
    yield s.until(() => !run.missed());
    for (let pops = 1; pops <= POPS; pops++) {
      yield s.set('turns', run.aim() / 18, 0.6);
      while (run.turn() < pops) {
        const now = run.weather(), wind = now === 'wind';
        s.say(wind ? 'Wind: the harmonic drive. Its cup is pressed into the ring on both sides, with no gap.' : 'Hard blows: plain gears. The hammer presses the teeth together, so the gap does no harm.');
        yield s.set('gears', wind ? 'harmonic' : 'plain');
        yield s.until(() => run.turn() >= pops || run.weather() !== now, 10);
      }
    }
  },
});
