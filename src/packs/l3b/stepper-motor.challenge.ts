import { Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { TURN, around, lightCoil } from './l3b-electric-parts.ts';

const STEP = TURN / 8; // radians: this simple motor has 8 coils, one is on at a time
const LONG = 0.02, PULLEY = LONG / STEP; // metres: one step moves the belt 20 mm
const TORQUE = 0.4; // N m that holds the rotor on its coil
const MX = -0.6, MZ = 0.42; // the motor
const HOME = -0.26, RAIL = MZ + PULLEY; // the trolley
const BLOCKS = [4, 5]; // kg, one more for each round
/**
 * What the trolley carries, the slowest speed that is in time, and the seconds it may take. The rotor keeps up with
 * 27, 19 and 11 steps/s, so no speed is right for two rounds.
 */
const LOADS = [
  { kg: 0, slowest: 20, seconds: [1.2, 1.4, 1.5, 1.6] },
  { kg: BLOCKS[0], slowest: 14, seconds: [1, 1.5, 2, 2.5] },
  { kg: BLOCKS[0] + BLOCKS[1], slowest: 8, seconds: [1.5, 2, 2.5, 3] },
] as const;
const PAUSE = 0.6; // seconds to stand still before the ball drops
const BALL = 0.017;

export default defineChallenge({
  hook: 'This motor counts its steps. Nobody checks if it really made them.',
  goal: 'One step is 20 mm. Set steps and speed for each cup: exact, and in time.',
  why: '3D printers count steps and never look. Push them too fast and every layer after it is shifted.',
  hints: [
    'One step moves the trolley 20 mm. So how many steps are 200 mm?',
    'Too fast and the rotor misses steps. The slowest speed that is in time is the safest.',
    '20 steps in 2 seconds are 10 steps a second.',
  ],
  simplified: 'It makes 8 steps per turn, a real one 200. The pull between coil and rotor is a formula.',
  camera: { from: [0, -2.05, 0.85], look: [-0.03, 0, 0.3] },
  mat: { size: [1.7, 0.9] },
  controls: {
    steps: { type: 'slider', label: 'Steps', min: 0, max: 40, value: 5, step: 1, keys: ['ArrowLeft', 'ArrowRight'] },
    rate: { type: 'slider', label: 'Speed', min: 4, max: 36, value: 36, step: 1, unit: 'steps/s', keys: ['ArrowDown', 'ArrowUp'] },
    go: { type: 'tap', label: 'Go', key: 'Space' },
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
      <geom class="ghost" type="capsule" size=".007" fromto="${HOME} .09 .01 ${HOME} .09 ${RAIL + 0.2}" material="steel"/>
      <geom class="ghost" type="capsule" size=".007" fromto="${HOME} .09 ${RAIL + 0.2} ${HOME} -.035 ${RAIL + 0.2}" material="steel"/>
      ${BLOCKS.map((kg, i) => `<body name="block_${i}" pos="${HOME} -.035 ${RAIL + 0.15 + 0.08 * i}">
        <joint name="block_${i}" type="slide" axis="1 0 0"/><joint name="drop_${i}" type="slide" axis="0 0 1" range="-.035 .01" damping="20"/>
        <geom class="ghost" type="box" size=".055 .035 .035" mass="${kg}" material="${i ? 'stone' : 'iron'}"/>
      </body>`).join('')}
      <body name="cup" mocap="true" pos="${HOME + 0.3} -.035 0">
        <geom type="cylinder" size=".05 .006" pos="0 0 .006" material="wood"/>
        ${around(10, (k, a) => `<geom type="box" size=".003 .0155 .04" pos="${0.045 * Math.cos(a)} ${0.045 * Math.sin(a)} .046" euler="0 0 ${36 * k}" material="wood"/>`)}
      </body>
      ${LOADS.map((_, i) => `<body name="ball_${i}" pos="${HOME - 0.1 + 0.04 * i} .25 ${BALL}"><joint type="free" damping=".0006"/>
        <geom type="sphere" size="${BALL}" mass=".02" friction=".6" condim="6" material="steel"/></body>`).join('')}
    </worldbody>
    <equality>
      <joint joint1="trolley" joint2="rotor" polycoef="0 ${PULLEY} 0 0 0" solref=".004 1"/>
      ${BLOCKS.map((_, i) => `<joint name="loaded_${i}" joint1="block_${i}" joint2="trolley" polycoef="0 1 0 0 0" solref=".004 1" active="false"/>
      <joint name="hang_${i}" joint1="drop_${i}" polycoef="0 0 0 0 0" solref=".01 1"/>`).join('')}
    </equality>`),
  start({ sim, controls, rng, viz, hud, tell, fail, sfx }) {
    const rotor = sim.joint('rotor'), slide = sim.joint('trolley'), trolley = sim.body('trolley'), cup = sim.body('cup');
    const blocks = BLOCKS.map((_, i) => ({ slide: sim.joint(`block_${i}`), hang: sim.equality(`hang_${i}`), loaded: sim.equality(`loaded_${i}`) }));
    const balls = LOADS.map((_, i) => sim.body(`ball_${i}`));
    const tasks = LOADS.map(({ kg, slowest, seconds }) => { const time = rng.pick(seconds); return { kg, time, steps: Math.round(slowest * time) }; });
    const face = viz.face(trolley, v(0, -0.036, 0.038), 0.045);
    const zone = viz.zone('disc', v(0.055, 0, 0.004), v(0, -0.035, 0.09));
    const target = viz.arrow('electric', { scale: 1 }), belt = [viz.line('signal', { width: 0.005 }), viz.line('signal', { width: 0.005 })];
    const tag = viz.label('', 'electric').at(v(MX + 0.02, -0.2, 0.02)), way = viz.line('goal', { width: 0.006 });
    const from = v(HOME, -0.16, 0.01), to = v(HOME, -0.16, 0.01), wanted = viz.label('', 'goal');
    const clock = hud.gauge({ label: 'Time', unit: 's', min: 0, max: 4, digits: 1, color: 'signal' });
    const plot = hud.plot({ label: 'Steps', min: 0, max: 40, seconds: 6, lines: [{ label: 'Count', color: 'electric' }, { label: 'Real', color: 'signal' }] });
    const nozzle = new Vector3(), at = new Vector3(), dir = new Vector3(), hub = v(MX, -0.045, MZ);
    let round = 0, state: 'ready' | 'run' | 'rest' | 'done' = 'ready', t = 0, time = 0, phase = 0;
    let count = 0, real = 0, sent = 0, rate = 0, slipped = false, shownCount = -1, shownReal = -1;

    /** Sets up the cup and the load of this round, with the trolley back at its start. */
    const prepare = () => {
      const { steps, time: limit, kg } = tasks[round];
      rotor.pos = rotor.vel = slide.pos = slide.vel = 0;
      blocks.forEach((block, i) => {
        block.slide.pos = block.slide.vel = 0;
        block.hang.active = i >= round;
        block.loaded.active = i < round;
      });
      count = phase = t = time = 0;
      state = 'ready';
      to.x = HOME + steps * LONG;
      cup.place(at.set(to.x, -0.035, 0));
      zone.pos.set(to.x, -0.035, 0.09);
      wanted.text = `${steps * LONG * 1000} mm in ${limit} s`;
      controls.steps.enabled = controls.rate.enabled = controls.go.enabled = true;
      if (kg > 0) { sfx('thud'); tell(`Now with ${kg} kg on top. It follows more slowly.`); }
    };
    prepare();
    return {
      ready: () => state === 'ready' && t > 0.5,
      task: () => tasks[Math.min(round, tasks.length - 1)],
      step(dt) {
        t += dt;
        if (state === 'ready' && controls.go.value) {
          state = 'run';
          sent = controls.steps.value;
          rate = controls.rate.value;
          t = 0;
          controls.steps.enabled = controls.rate.enabled = controls.go.enabled = false;
          sfx('pop');
        }
        if (state === 'run') {
          // The program only counts what it sends.
          phase += rate * dt;
          if (phase >= 1 && count < sent) { phase -= 1; count++; }
          time = t;
          if (count === sent) { state = 'rest'; t = 0; }
        }
        // The lit coil pulls the magnet, hardest when it is a quarter turn away. Fast steps leave the current less time to rise.
        const error = count * STEP - rotor.pos;
        rotor.push((TORQUE / (1 + ((state === 'run' ? rate : 0) / 60) ** 2)) * Math.sin(error));
        real = Math.round(rotor.pos / STEP);
        if (!slipped && Math.abs(error) > 1.3 * Math.PI) {
          slipped = true;
          sfx('thud');
          viz.pop('Missed!', hub, 'danger');
        }
        plot.push(count, real);
        // The ball rides in the trolley until it drops.
        nozzle.copy(trolley.pos).z -= 0.05;
        if (round < balls.length && (state !== 'rest' || t < PAUSE)) balls[round].place(nozzle);
        if (state === 'rest' && t > PAUSE + 0.6) judge();
        else if (state === 'done' && t > 0.8 && round < tasks.length) {
          viz.puff(trolley.pos, undefined, { count: 8 });
          prepare();
        }
      },
      progress: () => round / tasks.length,
      live(n) {
        n.N = count;
        n.s = LONG;
        n.x = n.N * n.s;
        n.lost = slipped ? Math.abs(count - real) : 0;
        n.rate = rate;
        n.sent = sent;
        n.kg = tasks[Math.min(round, tasks.length - 1)].kg;
      },
      frame() {
        if (count !== shownCount || real !== shownReal) {
          shownCount = count; shownReal = real;
          tag.text = `Count ${count}, real ${real}`;
        }
        for (let i = 0; i < 8; i++) lightCoil(viz, `coil_${i}`, i === count % 8 ? 1 : 0);
        target.set(hub, dir.set(0.1 * Math.sin(count * STEP), 0, 0.1 * Math.cos(count * STEP)));
        for (let i = 0; i < 2; i++) {
          const z = MZ + (i === 0 ? PULLEY : -PULLEY);
          at.set(MX, -0.035, z); dir.set(0.68, -0.035, z);
          belt[i].set(at, dir);
        }
        way.set(from, to);
        wanted.at(at.lerpVectors(from, to, 0.5), 0.03);
        clock.set(time);
        zone.fill = state === 'done' ? 1 : 0;
        face.mood = slipped ? 'dizzy' : state === 'done' ? 'happy' : 'calm';
      },
    };

    /** After the drop: is the ball in the cup, and was it in time? */
    function judge(): void {
      const { steps, time: limit } = tasks[round], { x, z } = balls[round].pos, inside = Math.abs(x - to.x) < 0.045 && z < 0.09;
      if (slipped) return fail(`Too fast for this load: the count says ${count} steps, the trolley made ${real}.`);
      if (!inside) return fail(`${sent} steps of 20 mm are ${sent * 20} mm. The cup stood at ${steps * 20} mm.`);
      if (time > limit + 0.05) return fail(`Too late: ${sent} steps at ${rate} a second take ${time.toFixed(1)} s, not ${limit} s.`);
      state = 'done';
      t = 0;
      round++;
      viz.pop('Exact!', trolley.pos, 'goal');
      sfx('ding');
    }
  },
  *solution(s) {
    for (const text of ['Way ÷ 20 mm gives the steps', 'Heavier: the slowest speed that is in time', 'Heavier still, and slower']) {
      yield s.until(() => s.run.ready());
      const { steps, time } = s.run.task(), rate = Math.ceil(steps / time);
      s.say(`${text}. ${steps} steps in ${time} s: ${rate} a second.`);
      yield s.set('steps', steps, 0.8);
      yield s.set('rate', rate, 0.8);
      yield s.wait(0.4);
      yield s.tap('go');
      yield s.until(() => !s.run.ready());
    }
    yield s.until(() => s.run.progress() === 1);
  },
});
