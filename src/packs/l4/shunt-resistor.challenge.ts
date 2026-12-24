import { defineChallenge, v } from '@kit';
import type { Rng } from '../../core/rng.ts';
import { battery, Flow, scenery, wire } from './l4-drive-circuit.ts';

const G = 9.81, KT = 20, TRAY = 2; // newtons per amp of the winch, kg of the empty tray
const MOST = 20, HISS = 0.003; // the driver's limit in amps, volts of noise on the wires
const SHUNTS = [5, 10, 20] as const; // mΩ, from thick to thin
const SORTS = { light: 2, middle: 4, heavy: 8 } as const; // amps for the crate together with the tray
type Sort = keyof typeof SORTS;
/** Every crate on every shunt that gives 20, 40 or 80 mV: each of these readings can mean two or three things. */
const CASES = (Object.keys(SORTS) as Sort[]).flatMap((sort) => SHUNTS.map((mohm) => ({ sort, mohm }))).filter(({ sort, mohm }) => [20, 40, 80].includes(SORTS[sort] * mohm));
const N = 5, BOX = 0.055, UP = 0.3, FLOOR = 0.045; // crates, half size, travel, height of the tray when down
const BACK = 0.17, TOP = 0.98, LOW = 0.74, CELL_X = -0.42, LEG = 0.36;
const LOOP = [[CELL_X, LOW], [CELL_X, TOP], [LEG, TOP], [LEG, LOW], [CELL_X, LOW]] as const;
const TILT = 0.55; // rad
function shuffle<T>(list: T[], rng: Rng): T[] {
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}
/** What a crate weighs follows from the amps that it asks for, together with the tray. */
const weight = (amps: number) => (amps * KT) / G - TRAY;
const each = (part: (i: number) => string) => Array.from({ length: N }, (_, i) => part(i)).join('');

export default defineChallenge({
  hook: 'The chip reads millivolts. But the crates are sorted by amps.',
  goal: 'Read the voltage and the shunt, work out the amps, and sort 5 crates.',
  why: 'A shunt tells a robot how hard each motor works, so it can feel a load, a jam or a collision.',
  hints: ['The same millivolts mean fewer amps on a shunt with more ohms.', 'Amps = millivolts divided by milliohms.', '60 mV on 20 mΩ would be 60 / 20 = 3 A.'],
  simplified: 'Motor current and noise come from a small model. MuJoCo weighs the crates. The robot changes the shunt so that you see every size.',
  camera: { from: [0, -2.75, 1.25], look: [0, -0.06, 0.45] },
  mat: { size: [1.8, 1.5] },
  controls: {
    light: { type: 'tap', label: 'Light: 2 A', key: 'ArrowLeft' },
    middle: { type: 'tap', label: 'Middle: 4 A', key: 'ArrowDown' },
    heavy: { type: 'tap', label: 'Heavy: 8 A', key: 'ArrowRight' },
  },
  mjcf: (_controls, rng) => {
    const sorts = shuffle([...CASES], rng);
    return scenery('friction=".25" priority="1" solref=".006 1"', `
    <worldbody>
      ${battery(CELL_X, BACK, (TOP + LOW) / 2)}
      ${wire([...LOOP.slice(0, 2), [-0.12, TOP]], BACK)}${wire([[0.12, TOP], ...LOOP.slice(2)], BACK)}
      ${SHUNTS.map((mohm, i) => `<body name="shunt${i}" mocap="true" pos="0 ${BACK} ${TOP}">
        <geom type="box" size=".12 .012 ${0.2 / mohm}" material="steel"/>
        ${[-0.12, 0.12].map((x) => `<geom type="box" size=".025 .022 .045" pos="${x} 0 0" material="brass"/>`).join('')}</body>`).join('')}
      <geom type="cylinder" size=".055 .05" pos="0 ${BACK - 0.03} ${LOW}" euler="90 0 0" material="graphite"/>
      <body name="drum" pos="0 .06 ${LOW}"><joint name="drum" axis="0 1 0" armature=".0005"/>
        <geom type="cylinder" size=".04 .035" euler="90 0 0" mass=".05" material="wood"/>
        <geom type="box" size=".034 .004 .006" pos="0 -.037 0" mass=".01" material="graphite"/></body>
      ${[-1, 1].map((s) => `<geom type="box" size=".012 .012 .35" pos="${s * 0.1} .09 .35" material="shell"/>
        <geom class="solid" type="box" size=".14 .075 .006" pos="${s * 0.235} 0 .2" euler="0 ${s * 30} 0" material="stone"/>
        <geom type="box" size=".008 .06 .07" pos="${s * 0.33} 0 .07" material="stone"/>
        <geom type="box" size=".26 .14 .004" pos="${s * 0.62} 0 .004" material="${s < 0 ? 'sky' : 'rose'}"/>
        <geom class="solid" type="box" size=".008 .14 .05" pos="${s * 0.88} 0 .05" material="stone"/>`).join('')}
      <geom class="solid" type="box" size=".075 .14 .006" pos="0 -.235 .2" euler="30 0 0" material="stone"/>
      <geom type="box" size=".06 .008 .07" pos="0 -.33 .07" material="stone"/>
      <geom type="box" size=".14 .17 .004" pos="0 -.53 .004" material="mint"/>
      <geom class="solid" type="box" size=".14 .008 .05" pos="0 -.7 .05" material="stone"/>
      <body name="lift" pos="0 0 ${FLOOR}"><joint name="lift" type="slide" axis="0 0 1" range="-.01 .4"/>
        <geom type="box" size=".03 .012 .02" pos="0 .08 -.01" mass="${TRAY / 2}" material="graphite"/>
        <site name="hook" pos="0 .075 .02"/>
        <body name="tray"><joint name="side" axis="0 1 0" range="-40 40" armature=".02"/><joint name="front" axis="1 0 0" range="-5 40" armature=".02"/>
          <geom name="tray" class="solid" type="box" size=".08 .07 .008" mass="${TRAY / 2}" material="shell"/></body></body>
      <site name="drum" pos="0 .075 ${LOW}"/>
      ${each((i) => `<body name="crate${i}" pos="${-0.32 + i * 0.16} .36 ${BOX + 0.001}"><freejoint/><geom class="solid" type="box" size="${BOX} ${BOX} ${BOX}" mass="${weight(SORTS[sorts[i].sort] * rng.range(0.98, 1.02))}" material="card"/>
          <geom type="box" size=".012 ${BOX + 0.001} ${BOX + 0.001}" mass="0" material="wood"/></body>`)}
    </worldbody>
    <tendon><spatial width=".004" material="graphite"><site site="drum"/><site site="hook"/></spatial></tendon>
    <equality><joint joint1="drum" joint2="lift" polycoef="0 25 0 0 0"/></equality>
    <actuator><motor name="winch" joint="lift"/><position name="side" joint="side" kp="90" dampratio="1"/><position name="front" joint="front" kp="90" dampratio="1"/></actuator>`);
  },
  start({ sim, controls, viz, rng, tell, fail, sfx }) {
    const lift = sim.joint('lift'), winch = sim.actuator('winch'), side = sim.actuator('side'), front = sim.actuator('front'), trayGeom = sim.geom('tray');
    const crates = Array.from({ length: N }, (_, i) => sim.body(`crate${i}`)), shunts = SHUNTS.map((_, i) => sim.body(`shunt${i}`));
    // The scale tells the kind of each crate. Two crates of a kind never hang on the same shunt.
    const rest = shuffle([...CASES], rng), names = Object.keys(SORTS) as Sort[];
    const jobs = crates.map(({ mass }) => {
      const sort = names.find((name) => Math.abs(mass / weight(SORTS[name]) - 1) < 0.2)!;
      return rest.splice(rest.findIndex((job) => job.sort === sort), 1)[0];
    });

    const flow = new Flow(viz, LOOP, BACK - 0.03), meter = viz.label('', 'signal'), size = viz.label('', 'signal'), over = v(0, BACK, TOP), mark = viz.label('?', 'signal');
    const face = viz.face(sim.body('lift'), v(0, -0.074, 0.001), 0.022);
    for (const [text, x, y] of [['2 A', -0.62, -0.16], ['4 A', 0.2, -0.55], ['8 A', 0.62, -0.16]] as const) viz.label(text, 'electric').at(v(x, y, 0.02)).visible = true;
    const seat = v(0, 0, 0), spare = v(0, 0, 0);
    const done: { mV: number; mohm: number; amps: number }[] = [];
    let turn = 0, state: 'load' | 'ride' | 'send' = 'load', aim = 0, sort: Sort = 'light', amps = 0, shown = 0, wait = 0, still = 0, timer = 0;

    /** Puts the shunt of this turn into the wire. The others lie behind the queue. */
    const fit = () => {
      const { mohm } = jobs[Math.min(turn, N - 1)];
      shunts.forEach((body, i) => body.place(SHUNTS[i] === mohm ? over : spare.set(0.5 + 0.13 * i, 0.62, 0.05)));
    };
    fit();
    return {
      turn: () => turn,
      ready: () => state === 'ride' && still > 0.5,
      reading: () => shown,
      mohm: () => jobs[Math.min(turn, N - 1)].mohm,
      step(dt) {
        // The driver moves every crate in the same way. Only the current tells how heavy it is.
        const to = state === 'load' ? 0 : UP, way = Math.max(-0.35 * dt, Math.min(0.35 * dt, to - aim));
        aim += way;
        amps = Math.max(-MOST, Math.min(MOST, (TRAY * G + 20000 * (aim - lift.pos) + 420 * (way / dt - lift.vel)) / KT));
        winch.ctrl = KT * amps;
        const job = jobs[Math.min(turn, N - 1)];
        if ((timer += dt) >= 0.02) {
          timer = 0;
          shown += (amps * job.mohm + 1000 * rng.range(-HISS, HISS) - shown) * 0.12;
        }
        still = state === 'ride' && aim === UP && Math.abs(lift.vel) < 0.004 ? still + dt : 0;
        const ready = turn < N && still > 0.4;
        for (const name of ['light', 'middle', 'heavy'] as const) controls[name].enabled = ready;
        if (turn === N) return;

        const crate = crates[turn];
        if (state === 'load') {
          if (lift.pos > 0.004 || (wait += dt) < 0.3) return;
          seat.z = FLOOR + lift.pos + 0.01 + BOX;
          crate.place(seat);
          sfx('pop');
          state = 'ride';
        } else if (state === 'ride') {
          const pick = controls.light.value ? 'light' : controls.middle.value ? 'middle' : controls.heavy.value ? 'heavy' : undefined;
          if (!ready || !pick) return;
          sort = pick;
          done.push({ mV: shown, mohm: job.mohm, amps: SORTS[job.sort] });
          state = 'send';
          wait = 0;
          sfx('whoosh');
        } else {
          side.ctrl = sort === 'light' ? -TILT : sort === 'heavy' ? TILT : 0;
          front.ctrl = sort === 'middle' ? TILT : 0;
          wait += dt;
          if (wait < 0.3 || sim.touching(crate, trayGeom) || Math.max(Math.abs(crate.pos.x), -crate.pos.y) < 0.36) return;
          const { mV, mohm, amps: right } = done[done.length - 1];
          if (sort !== job.sort) return fail(`Wrong pile: ${mV.toFixed(0)} mV on ${mohm} mΩ is ${right} A, not ${SORTS[sort]} A.`);
          viz.pop(`${right} A, ${crate.mass.toFixed(0)} kg`, crate.pos, 'goal');
          sfx('ding');
          side.ctrl = front.ctrl = 0;
          wait = 0;
          state = 'load';
          if (++turn === N) return;
          fit();
          if (turn === 1) tell('Look: another shunt.');
        }
      },
      progress: () => turn / N,
      live(n) {
        // The strip works out the last crate. The one that hangs there now is for the player.
        const last = done[done.length - 1];
        n.V = last ? last.mV / 1000 : 0;
        n.R = (last ?? jobs[0]).mohm / 1000;
        n.I = n.V / n.R;
        n.mV = shown;
        n.mohm = jobs[Math.min(turn, N - 1)].mohm;
        n.state = turn === N ? 3 : state === 'send' ? 2 : still > 0.4 ? 1 : 0;
        // Two crates with the same reading on different shunts: there are always some among five.
        const [a, b] = done.flatMap((x, i) => done.slice(i + 1).filter((y) => x.mohm !== y.mohm && Math.abs(x.mV - y.mV) < 6).map((y) => [x, y]))[0] ?? [done[0], done[0]];
        if (!a) return;
        n.same = a.mV;
        n.mohm_a = a.mohm;
        n.amps_a = a.amps;
        n.mohm_b = b.mohm;
        n.amps_b = b.amps;
      },
      frame() {
        const sent = state === 'send' || turn === N;
        flow.run(sent ? amps * 0.06 : 0, sim.time); // nobody can look into a wire
        meter.number(shown, 'mV').at(over, 0.12);
        size.number(jobs[Math.min(turn, N - 1)].mohm, 'mΩ').at(over, -0.13);
        mark.visible = turn < N && state === 'ride';
        if (turn < N) mark.at(crates[turn].pos, 0);
        face.mood = turn === N ? 'happy' : 'calm';
      },
    };
  },
  *solution(s) {
    for (let i = 0; i < N; i++) {
      yield s.until(() => s.run.ready());
      const mV = s.run.reading(), mohm = s.run.mohm(), amps = Math.round(mV / mohm);
      s.say(`${mV.toFixed(0)} mV on ${mohm} mΩ: ${mV.toFixed(0)} / ${mohm} is about ${amps} A.`);
      yield s.wait(1.2);
      yield s.tap(amps < 3 ? 'light' : amps < 6 ? 'middle' : 'heavy');
      yield s.until(() => s.run.turn() > i);
    }
  },
});
