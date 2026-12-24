import { defineChallenge, v } from '@kit';
import type { Rng } from '../../core/rng.ts';
import { battery, Flow, scenery, wire } from './l4-drive-circuit.ts';

const L = 2, OHMS = 4; // the coil: henry, ohms of its winding
/** Ways round for the current: ohms in line with the diode, and L / R of the whole loop, the time in which the current stops. */
const WAYS = { slow: { ohms: 0, t: 0.5 }, middle: { ohms: 6, t: 0.2 }, quick: { ohms: 36, t: 0.05 } } as const;
type Way = keyof typeof WAYS;
interface Job { I: number; limit: number; way: Way }
/** For each limit of a switch, in volts, two currents that need different ways. So neither the switch nor the amps alone tell the answer. */
const PAIRS: Record<15 | 25 | 60 | 100, readonly [Job, Job]> = {
  15: [{ I: 1, limit: 15, way: 'middle' }, { I: 2, limit: 15, way: 'slow' }],
  25: [{ I: 2, limit: 25, way: 'middle' }, { I: 3, limit: 25, way: 'slow' }],
  60: [{ I: 1, limit: 60, way: 'quick' }, { I: 2, limit: 60, way: 'middle' }],
  100: [{ I: 2, limit: 100, way: 'quick' }, { I: 3, limit: 100, way: 'middle' }],
};
/** Two switches that also ask one current for two different ways. */
const DEALS = [[15, 60], [15, 100], [25, 100]] as const;
/** The puck for each current. The magnet holds four times its weight, and that goes with the square of the current. */
const PUCKS: Record<number, { r: number; h: number; kg: number }> = { 1: { r: 0.026, h: 0.014, kg: 0.044 }, 2: { r: 0.032, h: 0.017, kg: 0.178 }, 3: { r: 0.038, h: 0.02, kg: 0.4 } };
const N = 5, HOLDS = 4, NEAR = 0.01; // rounds, times its weight, m of air that let the pull fade
const HANG = 0.36, START = -0.55, END = 0.6, CUP = 0.5, SPEED = 1.3, FALL = 0.255; // height of the magnet's face, trolley travel, m/s, s from the magnet to the cup
const BACK = 0.16, WIRE = 0.92, LOW = 0.72, LOOP = 1.06, CELL_X = -0.5, SWITCH_X = 0.42, COIL = [-0.2, 0.16] as const;
const MAIN = [[CELL_X, LOW], [CELL_X, WIRE], [SWITCH_X, WIRE], [SWITCH_X, LOW], [CELL_X, LOW]] as const;
const AROUND = [[COIL[0] - 0.06, WIRE], [COIL[1] + 0.06, WIRE], [COIL[1] + 0.06, LOOP], [COIL[0] - 0.06, LOOP], [COIL[0] - 0.06, WIRE]] as const;
const rack = (I: number) => -0.7 + 0.13 * I; // where a puck waits
const MIDDLE = (COIL[0] + COIL[1]) / 2;

function shuffle<T>(list: T[], rng: Rng): T[] {
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}

export default defineChallenge({
  hook: 'Stop a coil too quickly, and its spike kills the switch.',
  goal: 'Pick the quickest stop that the switch survives. Drop 5 pucks in the cup.',
  why: 'Relays, brakes and motors are coils. A flyback diode saves the switch; a resistor in line with it lets go sooner.',
  hints: ['Quicker means more volts. Too slow means the puck flies past the cup.', 'Volts = 2 H × amps / seconds. Compare that with the switch.', '1 A stopped in 0.5 s: 2 × 1 / 0.5 = 4 V.'],
  simplified: 'Coil current and magnet pull come from a small model. The time is when about two thirds of the current are gone.',
  camera: { from: [0, -2.4, 0.95], look: [0, 0, 0.56] },
  mat: { size: [1.6, 0.9] },
  controls: {
    way: { type: 'choice', label: 'Way round the coil', options: { slow: 'Diode: 0.5 s', middle: '+ 6 Ω: 0.2 s', quick: '+ 36 Ω: 0.05 s' }, value: 'slow' },
    go: { type: 'tap', label: 'Go', key: 'Space' },
  },
  mjcf: scenery('friction=".8" solref=".006 1"', `
    <worldbody>
      ${battery(CELL_X, BACK, (WIRE + LOW) / 2)}
      ${wire(MAIN.slice(0, 3), BACK)}${wire([MAIN[3], MAIN[4]], BACK)}
      ${wire([AROUND[1], AROUND[2], [MIDDLE + 0.08, LOOP]], BACK, 'iron', 0.004)}${wire([[MIDDLE - 0.08, LOOP], AROUND[3], AROUND[4]], BACK, 'iron', 0.004)}
      <geom type="cylinder" size=".03 ${(COIL[1] - COIL[0]) / 2}" pos="${MIDDLE} ${BACK} ${WIRE}" euler="0 90 0" material="iron"/>
      ${Array.from({ length: 12 }, (_, i) => `<geom type="cylinder" size=".042 .011" pos="${COIL[0] + 0.015 + i * 0.03} ${BACK} ${WIRE}" euler="0 90 0" material="brass"/>`).join('')}
      <geom name="switch" type="box" size=".035 .02 .045" pos="${SWITCH_X} ${BACK} ${(WIRE + LOW) / 2}" material="graphite"/>
      <geom type="box" size=".035 .006 .06" pos="${SWITCH_X} ${BACK + 0.02} ${(WIRE + LOW) / 2 + 0.015}" material="steel"/>
      <geom type="capsule" size=".005" fromto="${MIDDLE - 0.085} ${BACK} ${LOOP} ${MIDDLE + 0.085} ${BACK} ${LOOP}" material="steel"/>
      <geom type="cylinder" size=".026 .05" pos="${MIDDLE} ${BACK} ${LOOP}" euler="0 90 0" material="graphite"/>
      <geom type="cylinder" size=".0275 .009" pos="${MIDDLE - 0.03} ${BACK} ${LOOP}" euler="0 90 0" material="shell"/>
      <body name="resistor" mocap="true" pos="0 0 -1"><geom type="cylinder" size=".02 .035" material="card"/>
        ${[-0.015, 0, 0.015].map((z, i) => `<geom type="cylinder" size=".021 .004" pos="0 0 ${z}" material="${['rose', 'iron', 'brass'][i]}"/>`).join('')}</body>
      <geom type="box" size=".68 .02 .012" pos="0 0 .58" material="steel"/>
      ${[-0.68, 0.68].map((x) => `<geom type="box" size=".014 .02 .29" pos="${x} 0 .29" material="shell"/>`).join('')}
      <body name="trolley" pos="0 0 .55"><joint name="trolley" type="slide" axis="1 0 0" range="-.6 .62"/>
        <geom type="box" size=".065 .045 .035" mass="2" material="shell"/>
        <geom type="cylinder" size=".01 .055" pos="0 0 -.085" mass=".1" material="steel"/>
        <geom name="magnet" class="solid" type="cylinder" size=".05 .03" pos="0 0 ${HANG + 0.03 - 0.55}" mass=".5" material="iron"/></body>
      ${[1, 2, 3].map((I) => `<body name="puck${I}" pos="${rack(I)} -.24 ${PUCKS[I].h}"><freejoint/>
        <geom class="solid" type="cylinder" size="${PUCKS[I].r} ${PUCKS[I].h}" mass="${PUCKS[I].kg}" material="steel"/></body>`).join('')}
      <geom class="solid" type="box" size=".08 .08 .006" pos="${CUP} 0 .006" material="mint"/>
      ${[-1, 1].map((s) => `<geom class="solid" type="box" size=".006 .08 .035" pos="${CUP + s * 0.082} 0 .035" material="mint"/><geom class="solid" type="box" size=".08 .006 .035" pos="${CUP} ${s * 0.082} .035" material="mint"/>`).join('')}
    </worldbody>
    <actuator><position name="trolley" joint="trolley" kp="4000" dampratio="1"/></actuator>`),
  start({ sim, controls, viz, hud, rng, tell, fail, sfx }) {
    const trolley = sim.body('trolley'), slide = sim.joint('trolley'), servo = sim.actuator('trolley'), resistor = sim.body('resistor');
    const [one, two] = rng.pick(DEALS), others = Object.values(PAIRS).flat().filter(({ limit }) => limit !== one && limit !== two);
    const jobs = shuffle([...PAIRS[one], ...PAIRS[two], rng.pick(others)], rng).map((job) => ({ ...job, body: sim.body(`puck${job.I}`), h: PUCKS[job.I].h, off: CUP - SPEED * (WAYS[job.way].t * Math.log(2) + FALL) }));
    const face = viz.face(trolley, v(0, -0.047, 0), 0.05), zone = viz.zone('box', v(0.075, 0.075, 0.04), v(CUP, 0, 0.045));
    const main = new Flow(viz, MAIN, BACK - 0.045), around = new Flow(viz, AROUND, BACK - 0.045), spark = new Flow(viz, MAIN, BACK - 0.045, 'danger', 0.018);
    const gauge = hud.gauge({ label: 'Switch voltage', unit: 'V', min: 0, max: 160, color: 'danger' }), meter = hud.gauge({ label: 'Coil current', unit: 'A', min: 0, max: 3.2, digits: 1, color: 'electric' });
    const stands = viz.label('', 'danger'), coil = viz.label('', 'electric'), beside = viz.label('', 'signal');
    const hot = v(SWITCH_X, BACK - 0.03, (WIRE + LOW) / 2), coilAt = v(MIDDLE, BACK, WIRE), slot = v(COIL[1] + 0.06, BACK, (WIRE + LOOP) / 2 + 0.02), away = v(0, 0, -1), seat = v(START, 0, 0), pull = v(0, 0, 0);
    const done: { I: number; t: number; V: number; limit: number }[] = [];
    let turn = 0, state: 'load' | 'plan' | 'run' | 'fall' = 'load', on = true, amps = 0, volts = 0, target: number = START, speed = 0, rest = 0, dead = false;
    servo.ctrl = slide.pos = START;
    const now = () => jobs[Math.min(turn, N - 1)];
    return {
      turn: () => turn,
      ready: () => state === 'plan',
      job: now,
      step(dt) {
        const job = now(), { t, ohms } = WAYS[controls.way.value], { body } = job;
        controls.way.enabled = state === 'plan' || state === 'load';
        controls.go.enabled = state === 'plan';
        // On, the current climbs to its end value with the coil's own ohms. Off, it can only fade through the diode.
        amps = dead ? 0 : on ? Math.min(job.I, amps + (job.I * 1.05 - amps) * dt * OHMS / L) : amps - amps * dt / t;
        volts = dead ? volts : on ? 0 : Math.max(job.I * OHMS, L * amps / t);
        resistor.place(ohms ? slot : away);

        // The magnet pulls with the square of the current, and weaker with every millimetre of air.
        const { pos } = body, gap = Math.max(0, HANG - pos.z - job.h), aside = Math.hypot(pos.x - trolley.pos.x, pos.y);
        pull.z = state !== 'load' && aside < 0.05 && pos.z < HANG ? HOLDS * 9.81 * body.mass * (amps / job.I) ** 2 * (NEAR / (NEAR + gap)) ** 2 : 0;
        if (pull.z > 0.001) body.push(pull);

        const want = state === 'run' || (state === 'fall' && target < END - 0.12) ? SPEED : state === 'load' && target > START ? -0.9 : 0;
        speed += Math.max(-6 * dt, Math.min(4 * dt, want - speed));
        if (state === 'load' && target <= START) speed = 0;
        servo.ctrl = target = Math.min(END, Math.max(START, target + speed * dt));
        if (turn === N || dead) return;

        if (state === 'load') {
          on = true;
          if (target > START || Math.abs(slide.vel) > 0.02 || amps < job.I * 0.98) return;
          body.place(seat.setZ(HANG - job.h - 0.001));
          sfx('pop');
          state = 'plan';
        } else if (state === 'plan') {
          if (controls.go.value) state = 'run';
        } else if (state === 'run') {
          if (slide.pos < job.off) return;
          // The switch opens by itself, at the right place for the quickest stop that it survives.
          on = false;
          state = 'fall';
          rest = 0;
          const V = (L * amps) / t;
          done.push({ I: amps, t, V, limit: job.limit });
          sfx('tap');
          if (V <= job.limit) return;
          dead = true;
          volts = V;
          viz.puff(hot, undefined, { count: 24, spread: 0.6 });
          sfx('pop');
          fail(`Switch burnt: 2 H × ${job.I} A / ${t} s is ${V.toFixed(0)} V. It stands ${job.limit} V.`);
        } else {
          rest = pos.z < 0.06 && Math.abs(body.vel.z) < 0.05 ? rest + dt : 0;
          if (rest < 0.2) return;
          if (!zone.contains(pos)) return fail(`Too slow: in ${t} s the puck flew past. ${job.limit} V allowed a quicker stop.`);
          viz.pop('In!', pos, 'goal');
          sfx('ding');
          body.place(seat.set(rack(job.I), -0.24, job.h));
          seat.set(START, 0, 0);
          state = 'load';
          if (++turn === 1) tell('Another switch, another puck.');
        }
      },
      progress: () => turn / N,
      live(n) {
        // The strip works out the last stop. The next one is for the player.
        const last = done[done.length - 1], job = now();
        n.L = L;
        n.I = last?.I ?? 0;
        n.t = last?.t ?? WAYS.slow.t;
        n.V = (L * n.I) / n.t;
        n.amps = job.I;
        n.limit = job.limit;
        n.state = turn === N ? 3 : state === 'fall' ? 2 : state === 'run' ? 1 : 0;
        const slow = done.find((x) => x.t === WAYS.slow.t), quick = done.find((x) => x.t === WAYS.quick.t);
        if (!slow || !quick) return;
        Object.assign(n, { I_slow: slow.I, V_slow: slow.V, limit_slow: slow.limit, I_quick: quick.I, V_quick: quick.V, limit_quick: quick.limit });
      },
      frame() {
        const job = now(), { ohms } = WAYS[controls.way.value];
        main.run(on && !dead ? amps * 0.12 : 0, sim.time);
        around.run(!on && !dead ? amps * 0.12 : 0, sim.time);
        spark.run(dead ? 1.2 : 0, sim.time);
        gauge.set(volts);
        meter.set(amps);
        stands.text = `Stands ${job.limit} V`;
        stands.at(hot, -0.12);
        coil.text = `${job.I} A, 2 H`;
        coil.at(coilAt, -0.09);
        beside.text = ohms ? `${ohms} Ω` : '';
        beside.visible = ohms > 0;
        beside.at(slot, 0.1);
        viz.tint('switch', dead ? 0xd81f45 : on ? 0x00a896 : 0x343b52, dead || on ? 0.5 : 0);
        viz.tint('magnet', amps > 0.1 ? 0x00a896 : 0x565d70, amps / job.I / 2);
        face.mood = dead ? 'dizzy' : turn === N ? 'happy' : state === 'fall' ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    for (let i = 0; i < N; i++) {
      yield s.until(() => s.run.ready());
      const { I, limit, way } = s.run.job(), { t } = WAYS[way];
      s.say(`2 × ${I} / ${t} is ${(L * I) / t} V. This switch stands ${limit} V, and nothing quicker.`);
      yield s.wait(0.6);
      yield s.set('way', way);
      yield s.wait(1);
      yield s.tap('go');
      yield s.until(() => s.run.turn() > i);
    }
  },
});
