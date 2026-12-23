import { MathUtils } from 'three';
import { bench, defineChallenge, v } from '@kit';

/** The boxes in the order they come. After the third one the gears are cold. */
const KG = [1, 3.2, 1.4, 1.5, 2.7] as const;
const COLD_FROM = 3, LINE = 2; // kg: below goes left
const FRICTION = { warm: 5, cold: 14 } as const; // N in the gears of the winch
const HOOK = 0.3; // kg
const AMPS = 0.05; // A for every newton the winch pulls
const BAY = 0.4, SIDE = 0.06, HIGH = 0.46, RAIL = 0.62; // m
const END = BAY + 0.04; // m: how far the trolley goes. A box at either end is still inside the bay
const LOW = 2 * SIDE + 0.004; // the hook, when it touches a box on the floor
const FAST = 0.26; // m/s
const mark = AMPS * (9.81 * (HOOK + LINE) + FRICTION.warm);

export default defineChallenge({
  hook: 'Five boxes that look the same, and no scale. Ask the motor.',
  goal: 'Lift each box and read the current. Light ones go left, heavy ones right.',
  why: 'Many robot arms have no force sensor. They notice a load, or a person in the way, by the motor current.',
  hints: [
    'Lower the hook on the box, then lift. Read the current while it goes up at a steady speed.',
    'The first peak is the start: speeding up costs extra current. Wait until the line is flat.',
    'Cold gears add current too. Lift the empty hook: 2 kg adds 1 A to that.',
  ],
  simplified: 'The current is computed from the pull of the simulated winch: 1 A for 20 N.',
  camera: { from: [0, -1.65, 0.85], look: [0, 0, 0.3] },
  mat: { size: [1.35, 0.85] },
  controls: {
    trolley: { type: 'slider', label: 'Move', min: -100, max: 100, value: 0, unit: '%', keys: ['ArrowLeft', 'ArrowRight'] },
    winch: { type: 'slider', label: 'Lower / lift', min: -100, max: 100, value: 0, unit: '%', spring: true, keys: ['ArrowDown', 'ArrowUp'] },
  },
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      ${[-1, 1].map((s) => `
        <geom class="ghost" type="box" size=".014 .014 ${RAIL / 2}" pos="${s * 0.6} .1 ${RAIL / 2}" material="graphite"/>
        <geom class="ghost" type="box" size=".09 .09 .002" pos="${s * BAY} 0 .002" material="${s < 0 ? 'sky' : 'iron'}"/>`).join('')}
      <geom class="ghost" type="capsule" size=".012" fromto="-.6 .1 ${RAIL} .6 .1 ${RAIL}" material="steel"/>
      <body name="trolley" pos="0 0 ${RAIL}" gravcomp="1">
        <joint name="trolley" type="slide" axis="1 0 0" armature="6"/>
        <geom class="ghost" type="box" size=".075 .05 .05" pos="0 .01 .02" mass=".5" material="shell"/>
        <geom name="motor" class="ghost" type="cylinder" size=".03 .035" pos=".11 0 .01" euler="0 90 0" mass=".1" material="graphite"/>
        <geom class="ghost" type="cylinder" size=".02 .02" pos="0 0 -.045" mass=".05" material="iron"/>
        <body name="hook" pos="0 0 ${HIGH - RAIL}">
          <joint name="winch" type="slide" axis="0 0 1" range="${LOW - HIGH - 0.02} .01" frictionloss="${FRICTION.warm}" solimpfriction=".99 .99 .001"/>
          <geom class="ghost" type="cylinder" size=".035 .008" pos="0 0 .008" mass="${HOOK}" material="player"/>
          <geom class="ghost" type="cylinder" size=".012 .012" pos="0 0 .026" mass="0.0001" material="graphite"/>
          <site name="hook"/>
        </body>
      </body>
      ${KG.map((kg, i) => `<body name="box${i}" pos="${-0.28 + i * 0.14} .3 ${SIDE + 0.001}"><freejoint/>
        <geom type="box" size="${SIDE} ${SIDE} ${SIDE}" mass="${kg}" friction=".8" solref=".01 1" material="card"/>
        <geom class="ghost" type="box" size="${SIDE + 0.001} .012 ${SIDE + 0.001}" mass=".0001" material="wood"/>
        <site name="lid${i}" pos="0 0 ${SIDE}"/></body>`).join('')}
    </worldbody>
    <equality>${KG.map((_, i) => `<weld name="grip${i}" site1="hook" site2="lid${i}" active="false" solref=".008 1"/>`).join('')}</equality>
    <actuator>
      <position name="trolley" joint="trolley" kp="1500" dampratio="1"/>
      <velocity name="winch" joint="winch" kv="500" forcerange="-80 80"/>
    </actuator>`),

  start({ sim, controls, viz, hud, ros, rng, tell, fail, sfx }) {
    const hook = sim.body('hook'), trolley = sim.body('trolley'), slide = sim.joint('trolley'), rope = sim.joint('winch');
    const drive = sim.actuator('trolley'), winch = sim.actuator('winch'), floor = sim.geom('floor');
    const boxes = KG.map((kg, i) => ({ kg, body: sim.body(`box${i}`), grip: sim.equality(`grip${i}`) }));
    const dof = sim.model.jnt_dofadr[rope.id];

    const node = ros.node('/joint_state_broadcaster');
    const states = node.publisher('/joint_states', 'sensor_msgs/msg/JointState');
    states.msg.name = ['trolley', 'winch'];
    node.timer(0.02, () => {
      const { position, velocity, effort } = states.msg;
      position[0] = slide.pos; position[1] = rope.pos;
      velocity[0] = slide.vel; velocity[1] = rope.vel;
      effort[0] = drive.force; effort[1] = Math.sign(winch.force) * (amps / AMPS); // what the driver works out from the current
      states.publish();
    });

    const plot = hud.plot({ label: 'Winch current', unit: 'A', min: 0, max: 3, seconds: 8, lines: [{ label: 'now', color: 'electric' }, { label: '2 kg with warm gears', color: 'signal' }] });
    const cable = viz.line('signal', { width: 0.004 }), reading = viz.label('', 'electric'), gears = viz.label('Warm gears', 'signal');
    viz.label(`Under ${LINE} kg`, 'goal').at(v(-BAY, -0.15, 0.01));
    viz.label(`Over ${LINE} kg`, 'goal').at(v(BAY, -0.15, 0.01));
    const bays = [-1, 1].map((s) => viz.zone('box', v(0.09, 0.09, 0.07), v(s * BAY, 0, 0.07)));
    const face = viz.face(trolley, v(0, -0.042, 0.02), 0.05);
    const start = v(0, 0, SIDE + 0.001), top = v(0, 0, 0), end = v(0, 0, 0), spot = v(0, 0, 0);
    let turn = 0, amps = 0, held = false, down = 0, missed = 0, wrong = 0, sad = 0, placed = false, cold = false;
    const stored = [0, 0];

    return {
      turn: () => turn, amps: () => amps, held: () => held, waiting: () => placed && !held, height: () => hook.pos.z,
      step(dt) {
        sad = Math.max(0, sad - dt);
        drive.ctrl += MathUtils.clamp((controls.trolley.value / 100) * END - drive.ctrl, -0.55 * dt, 0.55 * dt);

        const box = turn < boxes.length ? boxes[turn] : null;
        const landed = held && box !== null && sim.touching(box.body, floor);
        let want = (controls.winch.value / 100) * FAST;
        if (want < 0 && (landed || hook.pos.z < LOW)) want = 0; // the cable would only go slack
        if (want > 0) want = Math.min(want, Math.max(0, 6 * (HIGH - hook.pos.z)));
        winch.ctrl += MathUtils.clamp(want - winch.ctrl, -2.5 * dt, 2.5 * dt);
        amps += (Math.max(0, Math.abs(winch.force) * AMPS + rng.gauss(0, 0.06)) - amps) * Math.min(1, dt / 0.03);
        plot.push(amps, mark);
        if (!box) return;

        // The next box comes when the hook is out of the way.
        if (!placed && hook.pos.z > 0.27) {
          box.body.place(start);
          placed = true;
          sfx('pop', 0.6);
        }
        if (!placed) return;
        const { pos } = box.body;
        if (!held) {
          if (hook.pos.z > pos.z + SIDE + 0.008) { missed = 0; return; }
          if (Math.abs(hook.pos.x - pos.x) > 0.055 || Math.abs(pos.y) > 0.035) {
            missed += dt;
            if (missed > 0.3 && missed - dt <= 0.3) tell('The hook is beside the box. Move over its middle.');
            return;
          }
          box.grip.active = held = true;
          down = missed = 0;
          sfx('tap');
          return;
        }
        // Set down inside a bay: the magnet lets go.
        const bay = pos.x < 0 ? 0 : 1, inside = Math.abs(Math.abs(pos.x) - BAY) < 0.05;
        down = landed && inside && controls.winch.value <= 0 ? down + dt : 0;
        if (down < 0.25) return;
        box.grip.active = held = placed = false;
        spot.x = pos.x; spot.y = 0; spot.z = 0.2;
        const right = (box.kg > LINE) === (bay === 1);
        viz.pop(`${box.kg} kg`, spot, right ? 'goal' : 'danger');
        if (!right) {
          sfx('thud');
          sad = 2;
          if (++wrong === 2) return fail('Two boxes in the wrong bay. Read the current while the box goes up.');
          tell(cold ? 'The cold gears took part of that current. Compare with the empty hook.' : 'Wrong bay. Read the current while the box goes up steadily.');
          return; // the same box comes again
        }
        sfx('ding');
        // Sorted boxes go on a pile at the back.
        spot.x = bay ? 0.47 : -0.47; spot.y = 0.3; spot.z = SIDE + 0.002 + 2 * (SIDE + 0.001) * stored[bay]++;
        box.body.place(spot);
        if (++turn === COLD_FROM) {
          cold = true;
          sim.model.dof_frictionloss[dof] = FRICTION.cold;
          tell('It got cold: the gears rub more. The dark line is not true any more.');
        }
      },
      progress: () => turn / boxes.length,
      frame() {
        top.x = trolley.pos.x; top.z = trolley.pos.z - 0.05;
        end.x = hook.pos.x; end.z = hook.pos.z + 0.03;
        cable.set(top, end);
        spot.x = trolley.pos.x + 0.2; spot.y = 0; spot.z = RAIL + 0.02;
        reading.at(spot).number(amps, 'A', 1);
        spot.x = trolley.pos.x; spot.z = RAIL + 0.12;
        gears.text = cold ? 'Cold gears' : 'Warm gears';
        gears.at(spot);
        const hot = Math.min(1, amps / 2.5);
        viz.tint('motor', hot < 0.08 ? 0x343b52 : 0x00a896, 0.8 * hot);
        bays[0].visible = bays[1].visible = held;
        face.mood = turn === boxes.length ? 'happy' : sad > 0 ? 'worried' : 'calm';
      },
    };
  },

  *solution(s) {
    const { run } = s;
    let empty = 0.4;
    for (let i = 0; i < KG.length; i++) {
      if (i === COLD_FROM) {
        s.say('Cold gears. First, how much does the empty hook need now?');
        yield s.set('winch', -100, 0.2);
        yield s.until(() => run.height() < 0.22);
        yield s.set('winch', 60, 0.2);
        yield s.wait(0.6);
        empty = run.amps();
        yield s.set('winch', 0);
      }
      s.say(i === 0 ? 'Hook on, then lift.' : i < COLD_FROM ? 'The next one.' : `Empty: ${empty.toFixed(1)} A. So 2 kg is at ${(empty + 1).toFixed(1)} A now.`);
      yield s.until(() => run.waiting());
      yield s.set('winch', -100, 0.2);
      yield s.until(() => run.held());
      yield s.set('winch', 60, 0.2);
      yield s.wait(0.8);
      const heavy = run.amps() > empty + AMPS * 9.81 * LINE;
      s.say(`${run.amps().toFixed(1)} A at a steady speed: ${heavy ? 'heavy' : 'light'}.`);
      yield s.wait(0.6);
      yield s.set('winch', 0);
      yield s.set('trolley', heavy ? 91 : -91, 0.9);
      yield s.wait(0.3);
      yield s.set('winch', -100, 0.2);
      yield s.until(() => run.turn() > i);
      yield s.set('winch', 100, 0.2);
      yield s.set('trolley', 0, 0.9);
      yield s.set('winch', 0);
    }
  },
});
