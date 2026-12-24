import { CylinderGeometry, MathUtils, Path, Shape } from 'three';
import type { MeshStandardMaterial } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { DEG, group, plate, solid, TAU } from './l9-gears-parts.ts';

const STALL = 8, FREE = 400; // the motor: N·m at standstill, rad/s without a load
const ROTOR = 1.6e-4; // kg·m², what the gears multiply by the square of their ratio
const LINK = 0.2, SOLE = 0.045; // thigh and shin, ankle to sole
const CROUCH = 55, STRAIGHT = 12; // degrees of the thigh
const SPRING = 70, DAMP = 3.2; // N·m/rad and N·m·s/rad: how the motor gives way when the button is up
const HEAD = 0.29; // hip to the top of the head
const stand = (deg: number) => 2 * LINK * Math.cos(deg * DEG) + SOLE;
const RINGS = 4; // bells to ring; every miss takes one away
/** kg on the back, how far the head must jump up to the bell in metres, and the force that breaks the glass in newtons. */
const PACKS = [{ kg: 0, bell: 0.375, glass: 780 }, { kg: 4, bell: 0.36, glass: 860 }, { kg: 8, bell: 0.345, glass: 960 }, { kg: 12, bell: 0.322, glass: 1130 }];
const BASE = 0.024, LOW = stand(CROUCH); // top of the glass; hip to sole when crouching

export default defineChallenge({
  hook: 'Strong gears jump badly. Weak gears do too. And the floor is glass.',
  goal: 'Ring the bell and land softly, 4 times. A miss takes one ring away.',
  why: 'Running robots use big flat motors with small gears: strong enough to jump, light enough to give way at every step.',
  hints: [
    'With a high ratio the motor cannot spin fast enough to jump. And the knee cannot give way.',
    'Each load needs just enough force to jump. More gears only make the landing hard.',
    'About 6 with no backpack. Then more gears for more weight: 13 for the heaviest.',
  ],
  simplified: 'The motor is drawn. The physics has its torque, its top speed, gear friction and a rotor that feels heavier with more gears.',
  camera: { from: [0.03, -1.85, 0.8], look: [0.03, 0, 0.5] },
  mat: { size: [1, 0.7] },
  controls: {
    ratio: { type: 'slider', label: 'Gear ratio', min: 3, max: 30, value: 30, step: 1, keys: ['ArrowLeft', 'ArrowRight'] },
    jump: { type: 'hold', label: 'Push off', key: 'Space' },
  },
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <geom class="ghost" type="box" size=".014 .014 .57" pos="0 .16 .57" material="steel"/>
      <geom class="ghost" type="box" size=".12 .08 .012" pos="0 .2 .012" material="shell"/>
      <geom name="glass" type="box" size=".17 .11 .012" pos="0 -.02 .012" material="glass" solref=".008 1" priority="1"/>
      <body name="pelvis" pos="0 0 .024">
        <joint name="rail" type="slide" axis="0 0 1" range=".1 1.4" damping="1"/>
        <geom class="ghost" type="box" size=".085 .06 .07" pos="0 .02 .11" mass="4.5" material="shell"/>
        <geom class="ghost" type="box" size=".07 .05 .045" pos="0 .02 .24" mass="1" material="shell"/>
        <geom class="ghost" type="cylinder" size=".025 .02" pos="0 .02 .185" mass=".1" material="graphite"/>
        <geom class="ghost" type="box" size=".035 .05 .03" pos="0 .11 .1" mass=".3" material="graphite"/>
        <body name="pack" pos="-.12 .02 .11"><geom name="pack" class="ghost" type="box" size=".05 .07 .085" mass="1" material="wood"/></body>
        <body name="thigh">
          <joint name="hip" axis="0 -1 0" armature=".003"/>
          <geom class="ghost" type="capsule" size=".028" fromto="0 .02 0 0 .02 ${-LINK}" mass=".5" material="sky"/>
          <geom class="ghost" type="cylinder" size=".078 .016" pos="0 0 ${-LINK}" euler="90 0 0" mass=".5" material="graphite"/>
          <body name="shin" pos="0 0 ${-LINK}">
            <joint name="knee" axis="0 1 0" armature=".1" damping=".05" frictionloss=".1" solimpfriction=".99 .99 .001"/>
            <geom class="ghost" type="capsule" size=".022" fromto="0 -.028 0 0 -.028 ${-LINK}" mass=".3" material="sky"/>
            <body name="foot" pos="0 0 ${-LINK}">
              <joint name="ankle" axis="0 -1 0" armature=".002"/>
              <geom class="ghost" type="cylinder" size=".026 .04" euler="90 0 0" mass=".05" material="graphite"/>
              <geom name="sole" type="box" size=".07 .045 .015" pos=".012 0 ${0.015 - SOLE}" mass=".15" material="rubber"/>
            </body>
          </body>
        </body>
      </body>
      <body name="bell" pos="0 0 0" mocap="true">
        <geom class="ghost" type="ellipsoid" size=".05 .05 .04" material="brass"/><geom class="ghost" type="cylinder" size=".056 .006" pos="0 0 -.022" material="brass"/>
        <geom class="ghost" type="box" size=".01 .08 .008" pos="0 .08 .045" material="graphite"/>
      </body>
    </worldbody>
    <equality>
      <joint joint1="hip" joint2="knee" polycoef="0 .5 0 0 0" solref=".004 1" solimp=".99 .999 .001"/>
      <joint joint1="ankle" joint2="hip" solref=".004 1" solimp=".99 .999 .001"/>
    </equality>
    <actuator><motor name="knee" joint="knee"/></actuator>`, { timestep: 0.001 }),

  start({ sim, controls, viz, hud, rng, tell, sfx }) {
    const rail = sim.joint('rail'), hip = sim.joint('hip'), knee = sim.joint('knee'), ankle = sim.joint('ankle'), motor = sim.actuator('knee');
    const sole = sim.geom('sole'), glass = sim.geom('glass'), pelvis = sim.body('pelvis'), shin = sim.body('shin'), thigh = sim.body('thigh'), bell = sim.body('bell'), pack = sim.body('pack');
    const { ratio, jump } = controls, { dof_armature: inertia, dof_frictionloss: rub, body_mass: mass } = sim.model, dof = sim.model.jnt_dofadr[knee.id];
    const face = viz.face(pelvis, v(0, -0.032, 0.24), 0.056), bag = viz.scene.meshes[sim.geom('pack').id]!;

    // The flat motor around the knee: twelve coils on the thigh and the rotor ring that spins inside.
    const coils = Array.from({ length: 12 }, (_, i) => {
      const coil = solid(new CylinderGeometry(0.0105, 0.0105, 0.024, 14), 'brass');
      coil.position.set(0.064 * Math.cos((i / 12) * TAU), 0, 0.064 * Math.sin((i / 12) * TAU));
      return coil;
    });
    const ringShape = new Shape().absarc(0, 0, 0.05, 0, TAU, false);
    ringShape.holes.push(new Path().absarc(0, 0, 0.034, 0, TAU, true));
    const rotor = group(plate(ringShape, 0.026, 'steel')), dot = solid(new CylinderGeometry(0.007, 0.007, 0.03, 14), 'player');
    dot.position.x = 0.042;
    rotor.add(dot);
    const flat = viz.add(group(...coils, rotor));

    const plot = hud.plot({ label: 'Force', unit: 'N', min: 0, max: 1500, seconds: 4, lines: [{ label: 'floor pushes', color: 'force' }, { label: 'motor feels', color: 'electric' }] });
    const heavy = hud.gauge({ label: 'Rotor at foot', unit: 'kg', min: 0, max: 5, digits: 1, color: 'signal' });
    const hardest = hud.gauge({ label: 'Landing', unit: '% of glass', min: 0, max: 100, digits: 0, color: 'danger' });
    const zone = viz.zone('disc', v(0.09, 0, 0.012), v(0, 0, 0)), push = viz.arrow('force', { scale: 0.0002 }), gears = viz.label('', 'signal'), weight = viz.label('', 'signal');
    const place = v(0, 0, 0), up = v(0, 0, 0), spot = v(0, 0, 0);
    let turn = 0, load = PACKS[0], phase: 'stand' | 'push' | 'air' | 'land' | 'broken' = 'stand', t = 0, force = 0, peak = 0, rang = false, released = true, best = 0, happy = 0, short = 0, spun = 0, early = false, tried = 0, landing = 0;

    const go = (next: typeof phase) => {
      phase = next;
      t = 0;
    };
    const set = () => {
      mass[pack.id] = Math.max(0.01, load.kg);
      place.set(0, 0.02, BASE + LOW + load.bell + HEAD + 0.03);
      bell.place(place);
      zone.pos.set(0, 0.02, place.z - 0.04);
    };
    /** Says why, and takes a ring away. The same load stays, for a better try. */
    const miss = (why: string) => {
      tell(turn > 0 ? `${why} One ring less.` : why);
      turn = Math.max(0, turn - 1);
    };
    hip.pos = ankle.pos = CROUCH * DEG;
    knee.pos = 2 * CROUCH * DEG;
    rail.pos = LOW;
    set();

    return {
      turn: () => turn,
      kg: () => load.kg,
      ready: () => phase === 'stand' && t > 0.5 && Math.abs(rail.vel) < 0.03,
      step(dt) {
        t += dt;
        happy -= dt;
        const n = ratio.value, on = phase === 'stand' && t > 0.25;
        ratio.enabled = phase === 'stand';
        jump.enabled = on || phase === 'push';
        // Seen from the knee, the rotor is heavier by the square of the ratio.
        inertia[dof] = 0.002 + n * n * ROTOR;
        rub[dof] = 0.03 * n;
        if (!jump.value) released = true;
        if (on && jump.value && released) {
          released = false;
          best = peak = short = spun = landing = 0;
          tried = n;
          rang = false;
          sfx('whoosh', 0.3);
          go('push');
        }
        if (phase === 'push') spun = Math.max(spun, (Math.abs(knee.vel) * n) / FREE);
        if (phase === 'push' && (!jump.value || knee.pos < 2 * STRAIGHT * DEG || t > 1)) {
          early = !jump.value && knee.pos > 2 * STRAIGHT * DEG;
          go('air');
        }

        // Pushing: all the motor has. Otherwise the motor acts as a soft spring that bends the knee again.
        const want = phase === 'push' ? -1000 : phase === 'broken' ? 0 : SPRING * (2 * CROUCH * DEG - knee.pos) - DAMP * knee.vel;
        const most = n * STALL * (want * knee.vel > 0 ? Math.max(0, 1 - (Math.abs(knee.vel) * n) / FREE) : 1);
        motor.ctrl = MathUtils.clamp(want, -most, most);
        force = sim.contactForce(sole, glass);
        plot.push(force, force === 0 ? 0 : Math.abs(motor.ctrl) / (LINK * Math.sin(Math.max(0.2, hip.pos))));
        if (turn === RINGS) return;

        const { bell: high, glass: limit } = load, rise = rail.pos - LOW;
        if (phase === 'push' || phase === 'air') {
          best = Math.max(best, rise);
          if (!rang && rise > high) {
            rang = true;
            viz.pop('Ding!', bell.pos, 'goal');
            sfx('ding');
          }
        }
        if (phase === 'air' && t > 0.06 && force > 5 && rail.vel < 0) {
          go('land');
          sfx('tap');
        } else if (phase === 'air' && t > 1.2) go('stand');
        else if (phase === 'land') {
          peak = Math.max(peak, force);
          landing = (100 * peak) / limit;
          if (peak > limit) {
            go('broken');
            spot.copy(sole.pos);
            viz.pop('Crack!', spot, 'danger');
            viz.puff(spot, undefined, { count: 14, size: 0.022, spread: 0.9 });
            sfx('fail', 0.6);
            miss(`Too stiff: the rotor would have to spin ${n} times faster than the knee.`);
          } else if (t > 0.5) {
            if (rang) {
              happy = 1.5;
              viz.pop('Soft!', sole.pos, 'goal');
              sfx('pop');
              if (++turn < RINGS) {
                const was = load;
                while (load === was) load = rng.pick(PACKS);
                set();
                viz.puff(pack.pos, undefined, { count: 6 });
              }
            } else {
              short = 100 * (high - best);
              miss(`${Math.max(1, Math.round(short))} cm too low. ${early ? 'You let go before the leg was straight: hold longer.' : spun > 0.8 ? 'The motor ran out of speed: fewer gears.' : 'Not enough force for this load: more gears.'}`);
            }
            go('stand');
          }
        } else if (phase === 'broken' && t > 1.4) {
          hip.pos = ankle.pos = CROUCH * DEG;
          knee.pos = 2 * CROUCH * DEG;
          rail.pos = LOW;
          rail.vel = hip.vel = knee.vel = ankle.vel = 0;
          sfx('pop', 0.5);
          go('stand');
        }
      },
      progress: () => turn / RINGS,
      live(n) {
        
        n.n = ratio.value;
        n.m_1 = ROTOR / (LINK * Math.sin(CROUCH * DEG)) ** 2;
        n.m = n.m_1 * n.n ** 2;
        // What the last jump showed counts for its own ratio only.
        n.short = tried === n.n ? short : 0;
        n.landing = tried === n.n ? landing : 0;
        n.kg = load.kg;
      },
      frame() {
        const n = ratio.value, broken = phase === 'broken', busy = turn < RINGS;
        flat.position.copy(shin.pos).setY(-0.012);
        flat.quaternion.copy(thigh.quat);
        rotor.rotation.y = n * knee.pos;
        const amps = Math.abs(motor.ctrl) / (n * STALL);
        for (const coil of coils) {
          const paint = coil.material as MeshStandardMaterial;
          paint.emissive.setHex(0x00a896);
          paint.emissiveIntensity = 1.2 * amps;
        }
        gears.text = `${n} : 1`;
        gears.at(spot.copy(shin.pos).setX(shin.pos.x + 0.16));
        bag.visible = load.kg > 0;
        bag.scale.setScalar(0.6 + 0.045 * load.kg);
        weight.visible = load.kg > 0 && busy;
        weight.at(pack.pos, 0.12);
        weight.number(load.kg, 'kg');
        zone.visible = busy;
        viz.tint('glass', broken ? 0xd81f45 : 0xcfe4f5, broken ? 0.4 : 0);
        push.set(spot.copy(sole.pos).setY(-0.09), up.set(0, 0, force));
        heavy.set((n * n * ROTOR) / (LINK * Math.sin(CROUCH * DEG)) ** 2);
        hardest.set(busy ? Math.min(100, landing) : 0);
        face.mood = !busy || happy > 0 ? 'happy' : broken ? 'dizzy' : phase === 'air' ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    const { run } = s;
    s.say('A high ratio, as in many robot arms: slow, and hard when it lands.');
    yield s.set('ratio', 24, 0.8);
    yield s.until(() => run.ready());
    yield s.hold('jump', 0.6);
    yield s.wait(1.8);
    for (let rings = 1; rings <= 4; rings++) {
      const kg = run.kg();
      s.say(kg === 0 ? 'No load: few gears. Fast enough to jump, and the knee gives way.' : `${kg} kg need more force, so ${kg > 8 ? 'more gears, but no more than that' : 'a few more gears'}.`);
      yield s.set('ratio', 6 + 0.55 * kg, 0.8);
      yield s.until(() => run.ready());
      yield s.hold('jump', 0.6);
      yield s.until(() => run.turn() >= rings, 4);
    }
  },
});
