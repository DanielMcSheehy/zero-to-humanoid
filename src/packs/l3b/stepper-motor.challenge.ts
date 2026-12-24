import { Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { TURN, around, lightCoil } from './l3b-electric-parts.ts';

const STEP = TURN / 8; // radians: this simple motor has 8 coils, one is on at a time
const PULLEY = 0.028; // metres: one step moves the belt 22 mm
const TORQUE = .4; // N m that holds the rotor on its coil
const MX = -0.6, MZ = 0.42; // the motor
const HOME = -0.26, RAIL = MZ + PULLEY; // the trolley
const CUPS = [12, 23, 34] as const; // in steps from home
const LOADS = [0, 0, 1, 1, 0, 1] as const; // is the block on top, for each ball
/** Steps/s that a cup asks for, without and with the block. The rotor keeps up with 27 and 15, so no speed is right for both. */
const BRISK = [17, 8] as const;
const REST = 0.5, DROP = 0.6; // seconds to stand still before a ball drops, and until it lies in the cup
const BLOCK_KG = 6, HOVER = 0.13; // the block, and how high the crane holds it above its place
const SPARE = 9; // balls in the scene, used in turn
const BALL = 0.017;
const cupX = (cup: number) => HOME + CUPS[cup] * STEP * PULLEY;

export default defineChallenge({
  hook: 'This motor counts its steps. Nobody checks if it really made them.',
  goal: 'Fill six cups before their light runs out. The block changes the right speed.',
  why: '3D printers count steps and never look. Push them too fast and every layer after it is shifted.',
  hints: [
    'Too fast and the rotor misses steps. The count goes on, the trolley does not.',
    'Light, the trolley can hurry. The block makes it slow to follow.',
    'About 20 steps a second without the block, about 11 with it.',
  ],
  simplified: 'It makes 8 steps per turn, a real one 200. The pull between coil and rotor is a formula.',
  camera: { from: [0, -2.05, 0.85], look: [-0.03, 0, 0.3] },
  mat: { size: [1.7, 0.9] },
  controls: {
    rate: { type: 'slider', label: 'Speed', min: 4, max: 32, value: 30, step: 1, unit: 'steps/s', keys: ['ArrowLeft', 'ArrowRight'] },
  },
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <geom class="ghost" type="box" size=".17 .05 .02" pos="${MX} .04 .02" material="graphite"/>
      <geom class="ghost" type="box" size=".05 .03 .14" pos="${MX} .06 .16" material="graphite"/>
      <geom class="ghost" type="cylinder" size=".155 .03" pos="${MX} .05 ${MZ}" euler="90 0 0" material="graphite"/>
      ${around(8, (i, a) => `<geom class="ghost" name="coil_${i}" type="box" size=".026 .024 .024" pos="${MX + 0.127 * Math.sin(a)} 0 ${MZ + 0.127 * Math.cos(a)}" euler="0 ${45 * i} 0"/>`)}
      <body name="rotor" pos="${MX} 0 ${MZ}">
        <joint name="rotor" axis="0 1 0" armature=".0009" damping=".012"/>
        <geom class="ghost" type="box" size=".024 .018 .045" pos="0 0 .046" mass=".05" material="rose"/>
        <geom class="ghost" type="box" size=".024 .018 .045" pos="0 0 -.046" mass=".05" material="sky"/>
        <geom class="ghost" type="cylinder" size="${PULLEY - 0.003} .014" pos="0 -.035 0" euler="90 0 0" mass=".03" material="brass"/>
        <geom class="ghost" type="box" size=".003 .015 ${PULLEY / 2 - 0.002}" pos="0 -.036 ${PULLEY / 2}" mass=".001" material="graphite"/>
      </body>
      <geom class="ghost" type="cylinder" size="${PULLEY - 0.003} .014" pos=".68 -.035 ${MZ}" euler="90 0 0" material="brass"/>
      <geom class="ghost" type="box" size=".03 .02 ${MZ / 2 + 0.02}" pos=".68 .05 ${MZ / 2 + 0.02}" material="graphite"/>
      <geom class="ghost" type="capsule" size=".009" fromto="${MX + 0.15} .04 ${MZ} .68 .04 ${MZ}" material="steel"/>
      <body name="trolley" pos="${HOME} -.035 ${RAIL}">
        <joint name="trolley" type="slide" axis="1 0 0" damping=".3"/>
        <geom class="ghost" type="box" size=".062 .035 .045" pos="0 0 .035" mass=".25" material="shell"/>
        <geom class="ghost" type="box" size=".05 .03 .012" pos="0 0 -.022" mass=".02" material="graphite"/>
        <geom class="ghost" type="cylinder" size=".022 .024" pos="0 0 -.056" mass=".02" material="glass"/>
      </body>
      <body name="block" pos="${HOME} -.035 ${RAIL + 0.15}">
        <joint name="block" type="slide" axis="1 0 0"/><joint name="drop" type="slide" axis="0 0 1" range="-.035 .2" damping="20"/>
        <geom class="ghost" type="box" size=".055 .035 .035" mass="${BLOCK_KG}" material="iron"/>
      </body>
      ${CUPS.map((_, i) => `<body pos="${cupX(i)} -.035 0">
        <geom type="cylinder" size=".05 .006" pos="0 0 .006" material="wood"/>
        ${around(10, (k, a) => `<geom type="box" size=".003 .0155 .04" pos="${0.045 * Math.cos(a)} ${0.045 * Math.sin(a)} .046" euler="0 0 ${36 * k}" material="wood"/>`)}
      </body>`).join('')}
      ${around(SPARE, (i) => `<body name="ball_${i}" pos="${HOME - 0.1 + 0.04 * (i % 3)} ${0.21 + 0.04 * Math.floor(i / 3)} ${BALL}"><joint type="free" damping=".0006"/>
        <geom type="sphere" size="${BALL}" mass=".02" friction=".6" condim="6" material="steel"/></body>`)}
    </worldbody>
    <equality>
      <joint joint1="trolley" joint2="rotor" polycoef="0 ${PULLEY} 0 0 0" solref=".004 1"/>
      <joint name="loaded" joint1="block" joint2="trolley" polycoef="0 1 0 0 0" solref=".004 1" active="false"/>
      <joint name="hang" joint1="drop" polycoef="${HOVER} 0 0 0 0" solref=".01 1"/>
    </equality>`),
  start({ sim, controls, rng, viz, hud, tell, sfx }) {
    const rotor = sim.joint('rotor'), slide = sim.joint('trolley'), trolley = sim.body('trolley');
    const block = sim.body('block'), blockSlide = sim.joint('block'), loaded = sim.equality('loaded'), hang = sim.equality('hang');
    const balls = Array.from({ length: SPARE }, (_, i) => sim.body(`ball_${i}`));
    const face = viz.face(trolley, v(0, -0.036, 0.038), 0.045);
    const zone = viz.zone('disc', v(0.055, 0, 0.004), v(cupX(0), -0.035, 0.09));
    const target = viz.arrow('electric', { scale: 1 }), belt = [viz.line('signal', { width: 0.005 }), viz.line('signal', { width: 0.005 })];
    const crane = viz.line('signal', { width: 0.005 }), tag = viz.label('Count 0, real 0', 'signal').at(v(MX + 0.02, -0.2, 0.02));
    const clock = hud.gauge({ label: 'Light left', unit: 's', min: 0, max: 3, digits: 1, color: 'goal' });
    const plot = hud.plot({ label: 'Steps', min: 0, max: 40, seconds: 7, lines: [{ label: 'Count', color: 'electric' }, { label: 'Real', color: 'signal' }] });
    const nozzle = new Vector3(), at = new Vector3(), dir = new Vector3(), hub = v(MX, -0.045, MZ);
    let hits = 0, tries = 0, cup = -1, load = 0, state: 'wait' | 'run' | 'rest' | 'drop' = 'wait', t = 0, pause = 2.2, light = 0, allowed = 1, sad = 0;
    let count = 0, rate = 0, sent = 0, phase = 0, slipped = false, real = 0, shownCount = 0, shownReal = 0;
    const rates = [0, 0]; // the last speeds that worked, without and with the block

    /** Picks the next cup, and lets the crane set the block down or take it away. */
    const next = (missed = '') => {
      const old = cup, was = load;
      while (cup === old) cup = rng.int(CUPS.length);
      load = LOADS[Math.min(hits, LOADS.length - 1)];
      if (load !== was) {
        hang.active = load === 0;
        loaded.active = load === 1;
        sfx('thud');
        tell(missed ? `${missed} The block is ${load ? 'back on' : 'off again'}.` : load ? 'The block is on. Now the trolley follows slowly.' : 'The block is off. Hurry again!');
        pause = 2.2;
      } else if (missed) tell(missed);
      zone.pos.x = cupX(cup);
      light = allowed = Math.abs(CUPS[cup] - count) / BRISK[load] + 0.05;
      state = 'wait';
      t = 0;
    };
    next();
    return {
      load: () => load,
      progress: () => hits / LOADS.length,
      step(dt) {
        t += dt;
        sad -= dt;
        rate = 0;
        if (state === 'wait' && t > pause) { state = 'run'; t = phase = 0; pause = 0.8; }
        if (state === 'run') {
          // The program: so many steps to the cup. It only counts what it sends.
          rate = sent = controls.rate.value;
          light -= dt;
          phase += rate * dt;
          if (phase >= 1) { phase -= 1; count += Math.sign(CUPS[cup] - count); }
          if (count === CUPS[cup]) { state = 'rest'; t = 0; }
        } else if (state === 'rest' && t > REST) {
          state = 'drop';
          t = 0;
          sfx('tap');
        } else if (state === 'drop' && t > DROP) judge();
        // The lit coil pulls the magnet, hardest when it is a quarter turn away. Fast steps leave the current less time to rise.
        const error = count * STEP - rotor.pos;
        rotor.push((TORQUE / (1 + (rate / 60) ** 2)) * Math.sin(error));
        real = Math.round(rotor.pos / STEP);
        if (!slipped && Math.abs(error) > 1.3 * Math.PI) {
          slipped = true;
          sfx('thud');
          viz.pop('Missed!', hub, 'danger');
        }
        plot.push(count, real);
        if (load === 0) { blockSlide.pos = slide.pos; blockSlide.vel = slide.vel; }
        // The ball rides in the trolley until it drops.
        nozzle.copy(trolley.pos).z -= 0.05;
        if (state !== 'drop') balls[tries % SPARE].place(nozzle);
      },
      live(n) {
        n.N = count;
        n.s = STEP * PULLEY;
        n.x = n.N * n.s;
        n.lost = slipped ? Math.abs(count - real) : 0;
        n.first = rates[0];
        n.heavy = rates[1];
      },
      frame() {
        if (count !== shownCount || real !== shownReal) {
          shownCount = count; shownReal = real;
          tag.text = `Count ${count}, real ${real}`;
        }
        for (let i = 0; i < 8; i++) lightCoil(viz, `coil_${i}`, i === ((count % 8) + 8) % 8 ? 1 : 0);
        target.set(hub, dir.set(0.1 * Math.sin(count * STEP), 0, 0.1 * Math.cos(count * STEP)));
        for (let i = 0; i < 2; i++) {
          const z = MZ + (i === 0 ? PULLEY : -PULLEY);
          at.set(MX, -0.035, z); dir.set(0.68, -0.035, z);
          belt[i].set(at, dir);
        }
        crane.set(block.pos, dir.copy(block.pos).setZ(block.pos.z + 0.16));
        crane.visible = load === 0;
        zone.fill = Math.max(0, light / allowed);
        clock.set(Math.max(0, light));
        face.mood = slipped ? 'dizzy' : sad > 0 ? 'worried' : hits === LOADS.length ? 'happy' : 'calm';
      },
    };

    /** The ball lies somewhere: in the cup, and in time? */
    function judge(): void {
      const { x, z } = balls[tries % SPARE].pos;
      let missed = '';
      if (Math.abs(x - cupX(cup)) < 0.045 && z < 0.12 && light > 0) {
        rates[load] = sent;
        hits++;
        viz.pop(`${hits} of ${LOADS.length}`, trolley.pos, 'goal');
        sfx('ding');
      } else {
        hits = Math.max(0, hits - 1);
        sad = 1.5;
        sfx('fail', 0.5);
        missed = slipped ? `Too fast: the rotor missed ${Math.abs(count - real)} steps.` : 'Too slow: the light of the cup went out.';
        // Somebody measures where the trolley really is.
        count = real;
        slipped = false;
      }
      tries++;
      if (hits < LOADS.length) next(missed);
      else { state = 'wait'; pause = Infinity; }
    }
  },
  *solution(s) {
    s.say('Light, it can hurry. But the rotor must keep up with the coils.');
    let load = -1;
    while (s.run.progress() < 1) {
      if (s.run.load() !== load) {
        load = s.run.load();
        if (load === 1) s.say('The block is slow to follow, so the coils must wait for it.');
        yield s.wait(0.4);
        yield s.set('rate', load ? 11 : 21, 0.6);
      }
      yield s.wait(0.1);
    }
  },
});
