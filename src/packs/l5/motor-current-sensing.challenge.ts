import { MathUtils } from 'three';
import { bench, defineChallenge, v } from '@kit';

/** Every lid from the top down: thickness (m) between two limits. `air` cuts nothing. */
interface Layer { air?: true; least: number; most: number }
interface Lid { layers: Layer[]; idle: number; bite: number; wood: string }
// One board is thinner or thicker than two together. So no fixed time of drilling fits all lids.
const THIN: Layer[] = [{ least: 0.014, most: 0.022 }], THICK: Layer[] = [{ least: 0.058, most: 0.066 }];
const TWO: Layer[] = [{ least: 0.014, most: 0.022 }, { air: true, least: 0.02, most: 0.027 }, { least: 0.014, most: 0.024 }];
/**
 * Every try puts them in another order. Two of them have two boards, so whoever always stops at the first drop loses.
 * `idle`: amperes in the air. `bite`: amperes for each newton that presses the bit into the wood.
 */
const LIDS: Lid[] = [
  { layers: THIN, idle: 0.4, bite: 0.06, wood: 'wood' },
  { layers: TWO, idle: 0.4, bite: 0.06, wood: 'wood' },
  // Stiff old gears, and a soft board: most of the current is the drill itself.
  { layers: TWO, idle: 1.5, bite: 0.04, wood: 'card' },
];
const CRATE = [-0.46, 0, 0.46] as const, WIDE = 0.17, DEEP = 0.12, TOP = 0.28, WALL = 0.008; // m
const GAP = 0.055; // m of air between the lid and the balloon
const BALLOON = { r: 0.075, high: 0.055 };
const UP = 0.03, BIT = 0.17; // m: the tip above the lid at rest, the length of the bit
const PUSH = 40; // N at 100 %
const DRAG = { air: 260, wood: 2000 }; // N per m/s of feed
const AMP = 0.02; // N·m of drill torque for every ampere
const SPIN = 40, BEARING = 0.0001; // rad/s, and N·m of drag for each rad/s: 0.2 A on top of `idle`
const RETURN = 0.3; // m/s
const POPS = 3; // balloons to pop before the round is over

export default defineChallenge({
  hook: 'A balloon under each lid, and nobody knows how thick the lids are.',
  goal: 'Drill through each lid in one go, and stop before the balloon.',
  why: 'A motor feels its load as current. Bone drills stop themselves this way, and robot arms notice a person they bump into.',
  hints: [
    'Wood holds the drill back, so the motor draws more current. In air the current drops.',
    'Read the sign: with two boards the current drops twice. Let go after the last one.',
    'Push about 40 %: that leaves almost a second from the drop to the balloon.',
  ],
  simplified: 'How hard wood is to cut, and the current for each bit of torque, are simple rules. MuJoCo turns and pushes the drill.',
  camera: { from: [0, -1.95, 1.0], look: [0, 0, 0.33] },
  mat: { size: [1.55, 0.8] },
  controls: {
    push: { type: 'slider', label: 'Push', min: 20, max: 100, value: 70, step: 5, unit: '%', keys: ['ArrowLeft', 'ArrowRight'] },
    drill: { type: 'hold', label: 'Drill', key: 'Space' },
  },
  mjcf: (_controls, rng) => {
    // Metres below the top of the lid. No try has the same lids as the one before.
    const order = [0, 1, 2];
    for (let i = 2; i > 0; i--) { const k = rng.int(i + 1); [order[i], order[k]] = [order[k], order[i]]; }
    const lids = order.map((kind) => {
      const { layers } = LIDS[kind], thick = layers === THIN && rng.next() < 0.5;
      let depth = 0;
      return (thick ? THICK : layers).map(({ least, most, air }) => ({ air, from: depth, to: (depth += rng.range(least, most)) }));
    });
    return bench(`
    <default><geom contype="0" conaffinity="0"/></default>
    <worldbody>
      ${[-1, 1].map((s) => `<geom type="box" size=".016 .016 .37" pos="${s * 0.72} .16 .37" material="graphite"/>`).join('')}
      <geom type="capsule" size=".013" fromto="-.72 .16 .7 .72 .16 .7" material="steel"/>
      ${CRATE.map((x, i) => {
        const under = lids[i][lids[i].length - 1].to, balloon = TOP - under - GAP - BALLOON.high;
        // The mark is not drawn: its height tells `start` which lid lies here.
        return `
        <site name="kind${i}" pos="${x} 0 ${order[i]}" group="4"/>
        <geom type="box" size="${WIDE} ${WALL} ${TOP / 2}" pos="${x} ${DEEP} ${TOP / 2}" material="card"/>
        ${[-1, 1].map((s) => `<geom type="box" size="${WALL} ${DEEP} ${TOP / 2}" pos="${x + s * (WIDE - WALL)} 0 ${TOP / 2}" material="card"/>`).join('')}
        ${lids[i].map(({ air, from, to }, k) => (air ? '' : `<geom name="board${i}_${k}" type="box" size="${WIDE - 2 * WALL} ${DEEP - WALL} ${(to - from) / 2}" pos="${x} 0 ${TOP - (from + to) / 2}" material="${LIDS[order[i]].wood}"/>`)).join('')}
        <body name="front${i}" mocap="true" pos="${x} ${-DEEP} ${TOP / 2}"><geom name="front${i}" type="box" size="${WIDE} ${WALL} ${TOP / 2}" material="card"/>
          <geom name="strap${i}" type="box" size="${WIDE * 0.85} ${WALL + 0.002} .012" material="wood"/></body>
        <body name="balloon${i}" pos="${x} 0 ${balloon}"><geom name="balloon${i}" type="ellipsoid" size="${BALLOON.r} ${BALLOON.r} ${BALLOON.high}" material="${['rose', 'sky', 'mint'][i]}"/></body>`;
      }).join('')}
      <body name="carriage"><joint name="carriage" type="slide" axis="1 0 0" armature="4"/>
        <geom type="box" size=".05 .03 .045" pos="0 .16 .7" mass=".5" material="shell"/>
        <geom type="box" size=".016 .012 .16" pos="0 .1 .62" mass=".2" material="graphite"/>
        <body name="head" pos="0 0 ${TOP + UP + BIT}" gravcomp="1"><joint name="feed" type="slide" axis="0 0 1" range="-.2 .001" armature=".4"/>
          <geom name="motor" type="cylinder" size=".045 .045" pos="0 0 .19" mass=".5" material="graphite"/>
          <geom type="box" size=".062 .055 .05" pos="0 0 .1" mass=".6" material="shell"/>
          <geom type="box" size=".014 .03 .02" pos="0 .07 .1" mass=".1" material="graphite"/>
          <body name="bit" pos="0 0 0" gravcomp="1"><joint name="spin" axis="0 0 1" armature=".0004" damping="${BEARING}"/>
            <geom type="cylinder" size=".02 .025" pos="0 0 .025" mass=".1" material="iron"/>
            <geom type="box" size=".026 .006 .012" pos="0 0 .026" mass=".02" material="brass"/>
            <geom type="cylinder" size=".008 ${BIT / 2 - 0.008}" pos="0 0 ${-BIT / 2 + 0.008}" mass=".05" material="steel"/>
            <geom type="ellipsoid" size=".008 .008 .018" pos="0 0 ${-BIT + 0.018}" mass=".01" material="steel"/>
          </body>
        </body>
      </body>
    </worldbody>
    <actuator>
      <position name="carriage" joint="carriage" kp="900" dampratio="1"/>
      <motor name="feed" joint="feed"/>
      <velocity name="spin" joint="spin" kv=".02" ctrlrange="0 60"/>
    </actuator>`);
  },

  start({ sim, controls, viz, hud, ros, rng, tell, fail, sfx }) {
    const { model } = sim, feed = sim.joint('feed'), spin = sim.joint('spin'), press = sim.actuator('feed'), motor = sim.actuator('spin'), carriage = sim.actuator('carriage');
    const feedDof = model.jnt_dofadr[feed.id], spinDof = model.jnt_dofadr[spin.id];
    const lids = CRATE.map((x, i) => {
      const lid = LIDS[Math.round(sim.site(`kind${i}`).pos.z)];
      const boards = lid.layers.flatMap(({ air }, k) => {
        if (air) return [];
        const { id, pos } = sim.geom(`board${i}_${k}`), half = model.geom_size[3 * id + 2];
        return [{ from: TOP - pos.z - half, to: TOP - pos.z + half }];
      });
      const under = boards[boards.length - 1].to;
      const sign = viz.label(boards.length === 1 ? '1 board' : '2 boards', 'signal').at(v(x, -DEEP - 0.01, TOP + 0.02), 0.03);
      return { ...lid, sign, idle: lid.idle + (SPIN * BEARING) / AMP, drag: lid.idle, boards, under, balloon: under + GAP, front: sim.body(`front${i}`), balloonMesh: viz.scene.meshes[sim.geom(`balloon${i}`).id]!, face: viz.face(sim.body(`balloon${i}`), v(0, -BALLOON.r - 0.001, 0), 0.04) };
    });
    const cart = sim.body('carriage'), head = sim.body('head');

    const node = ros.node('/joint_state_broadcaster'), states = node.publisher('/joint_states', 'sensor_msgs/msg/JointState');
    states.msg.name = ['feed', 'drill'];
    node.timer(0.02, () => {
      const { position, velocity, effort } = states.msg;
      position[0] = feed.pos; position[1] = spin.pos;
      velocity[0] = feed.vel; velocity[1] = spin.vel;
      effort[0] = press.force; effort[1] = amps * AMP; // what the driver works out from the current
      states.publish();
    });

    const plot = hud.plot({ label: 'Drill current', unit: 'A', min: 0, max: 4, seconds: 7, lines: [{ label: 'now', color: 'electric' }] });
    const reading = viz.label('', 'electric'), old = viz.label('old drill', 'signal'), face = viz.face(sim.body('head'), v(0, -0.056, 0.1), 0.048);
    spin.vel = motor.ctrl = SPIN;
    sim.joint('carriage').pos = carriage.ctrl = CRATE[0];
    const at = v(0, 0, 0), chips = v(0, 0, 0.35);
    let turn = 0, deepest = 0, amps = 0, chip = 0, popped = 0, left = POPS, sad = 0, opening = -1, resting = 0, ready = true, wood = 0, held = false, closing = false;

    return {
      turn: () => turn, amps: () => amps, ready: () => ready, boards: () => lids[turn].boards.length, old: () => lids[turn].idle > 1,
      step(dt) {
        const lid = lids[Math.min(turn, lids.length - 1)], tip = -UP - feed.pos; // metres below the top of the lid
        if (opening >= 0) {
          const { front } = lids[opening], z = front.pos.z - 0.45 * dt;
          front.place(at.set(front.pos.x, front.pos.y, z));
          if (z < -TOP / 2 - 0.01) {
            for (const part of ['front', 'strap']) viz.scene.meshes[sim.geom(`${part}${opening}`).id]!.visible = false;
            opening = -1;
          }
        }
        const goal = CRATE[Math.min(turn, lids.length - 1)];
        carriage.ctrl += MathUtils.clamp(goal - carriage.ctrl, -0.5 * dt, 0.5 * dt);
        ready = turn < lids.length && popped === 0 && !closing && Math.abs(goal - cart.pos.x) < 0.004;
        controls.drill.enabled = ready;

        const down = ready && controls.drill.value;
        let cutting = false;
        if (down && tip > deepest - 0.0005) for (const { from, to } of lid.boards) cutting ||= tip >= from && tip < to;
        model.dof_damping[feedDof] = cutting ? DRAG.wood : DRAG.air;
        press.ctrl = down ? (-controls.push.value / 100) * PUSH : RETURN * DRAG.air; // lifts itself out of the hole
        deepest = Math.max(deepest, tip);
        // The harder the bit is pressed into the wood, the more it holds the motor back.
        const load = cutting ? Math.min(-press.ctrl, -feed.vel * DRAG.wood) : 0;
        model.dof_frictionloss[spinDof] = AMP * (lid.drag + lid.bite * load);
        amps += (Math.max(0, Math.abs(motor.force) / AMP + rng.gauss(0, 0.25)) - amps) * Math.min(1, dt / 0.06);
        plot.push(amps);
        if (cutting && lid.idle > 1) wood = lid.idle + (lid.bite * PUSH * controls.push.value) / 100; // the old drill, for the lesson
        if (cutting && (chip += dt) > 0.12) {
          chip = 0;
          viz.puff(at.set(CRATE[turn], -0.02, TOP + 0.005), chips, { size: 0.007, count: 2, spread: 0.4 });
        }
        sad = Math.max(0, sad - dt);
        if (popped > 0 && (popped = Math.max(0, popped - dt)) === 0 && left > 0) lid.balloonMesh.visible = lid.face.visible = true; // a new balloon
        if (popped > 0 || turn === lids.length) return;

        if (tip > lid.balloon) {
          popped = 1.6;
          held = false;
          closing = true;
          left--;
          lid.balloonMesh.visible = lid.face.visible = false;
          viz.puff(at.set(CRATE[turn], -0.05, TOP - lid.balloon - 0.05), undefined, { count: 16 });
          sfx('pop');
          const why = `Pop! The current had dropped to ${lid.idle.toFixed(1)} A: the drill was through.${controls.push.value > 50 ? ' At this push it falls through the air in no time.' : ''}`;
          return left === 0 ? fail(why) : tell(why);
        }
        // Let go before the lid is through: the robot closes the hole, and this lid starts again.
        if (held && !down && deepest > 0.002 && deepest < lid.under) {
          tell(lid.boards.length > 1 && deepest > lid.boards[0].to ? 'That was only the air between the two boards. The hole is closed: once more.' : 'Too early: still in the wood. The hole is closed: once more.');
          sfx('thud');
          sad = 1.5;
          closing = true;
        }
        held = down;
        if (closing) {
          if (feed.pos < -0.004) return;
          closing = false;
          deepest = 0;
          return;
        }
        resting = !down && feed.pos > -0.004 ? resting + dt : 0;
        if (resting < 0.1 || deepest < lid.under) return;
        opening = turn++;
        ready = false;
        deepest = 0;
        sfx('ding');
        viz.pop(`${Math.round(lid.under * 1000)} mm`, at.set(CRATE[opening], -DEEP, TOP + 0.06), 'goal');
        if (turn < lids.length && lids[turn].idle > 1) tell('Now an old, stiff drill: it draws a lot of current even in the air.');
      },
      progress: () => turn / lids.length,
      live(n) {
        const lid = lids[Math.min(turn, lids.length - 1)];
        n.I_0 = lid.idle;
        n.b = lid.bite;
        n.F = (PUSH * controls.push.value) / 100;
        n.I = n.I_0 + n.b * n.F;
        n.wood = wood;
        n.boards = turn < lids.length ? lid.boards.length : 0;
        n.old = lids.reduce((most, { idle }) => Math.max(most, idle), 0);
      },
      frame() {
        const { x, z } = head.pos;
        reading.number(amps, 'A', 1).at(at.set(x + 0.16, 0, z + 0.19));
        viz.tint('motor', amps > 0.7 ? 0x00a896 : 0x343b52, Math.min(0.8, amps / 4));
        old.visible = turn < lids.length && lids[turn].idle > 1;
        if (old.visible) old.at(at.set(x - 0.17, 0, z + 0.1));
        for (let i = 0; i < lids.length; i++) lids[i].sign.visible = i >= turn && i !== opening;
        face.mood = popped > 0 || left === 0 ? 'dizzy' : sad > 0 ? 'worried' : turn === lids.length ? 'happy' : 'calm';
        for (let i = 0; i < turn; i++) lids[i].face.mood = 'happy';
      },
    };
  },

  *solution(s) {
    const { run } = s;
    /** True when the current has dropped this many times: it falls well below its highest, or climbs well above its lowest. */
    const drops = (count: number) => {
      let edge = 0, falling = false, seen = 0;
      return () => {
        const now = run.amps();
        if (falling ? now > edge + 0.3 : now < edge - 0.3) {
          falling = !falling;
          edge = now;
          if (falling) seen++;
        } else edge = falling ? Math.min(edge, now) : Math.max(edge, now);
        return seen === count;
      };
    };
    yield s.set('push', 40, 0.4);
    for (let i = 0; i < LIDS.length; i++) {
      yield s.until(() => run.turn() === i && run.ready());
      const boards = run.boards();
      s.say(run.old() ? 'Stiff gears: look for the drop, not for a low number.' : boards > 1 ? 'Two boards: the first drop is only the air between them.' : 'Wood holds the drill back: the current goes up.');
      yield s.hold('drill', drops(boards));
      s.say('It dropped: through! Let go at once.');
    }
    yield s.wait(3);
  },
});
