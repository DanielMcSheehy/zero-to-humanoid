import { Vector3 } from 'three';
import { bench, defineChallenge, heat, QUANTITY, v } from '@kit';
import { ART, Flow, Tank, wire } from './l4-power-parts.ts';
import type { Path } from './l4-power-parts.ts';

/** How full each cell is at the start. Old cells drift apart like this. */
const CELLS = [0.3, 0.75, 0.45, 0.6];
const FIRST = 0.02, PITCH = 0.17, PARK = FIRST - PITCH; // x of the first cell, from cell to cell, and of the unused clip
const PACK_Y = -0.28, BASE = 0.06, TALL = 0.26; // the pack: depth, floor and height of a full cell
const CHARGE = 0.16, BLEED = 0.22; // of a cell per second
const JOULES = 12; // what the pack can lift with, from full to empty
const FIRE = 1.05; // full is 1
const HILL = 0.4, FOOT = -0.42, TOP = 0.36, HOME = -0.64, FLAG = 0.58;
const SLOPE = Math.atan2(HILL, TOP - FOOT), LENGTH = Math.hypot(HILL, TOP - FOOT);
const x = (cell: number) => FIRST + PITCH * cell;
const CABLE: Path = [[-0.36, PACK_Y, 0.03], [x(3) + 0.1, PACK_Y, 0.03]];

export default defineChallenge({
  hook: 'Four cells, one pack. The robot is only as strong as its weakest cell.',
  goal: 'Fill all four cells to the green line, never above. Then drive up the hill.',
  why: 'A BMS board watches every cell: it evens them out, and cuts the power before one burns or runs empty.',
  hints: ['All cells charge together. The fullest one is in danger first.', 'Drag the yellow clip onto the fullest cell: it drains that cell only.', 'Stop charging, drain the full cells level with the lowest, then charge all four.'],
  simplified: 'Charging takes seconds instead of an hour, and cell charge and heat are a small model. The climb is MuJoCo.',
  camera: { from: [0, -2.1, 1.05], look: [0, 0, 0.29] },
  mat: { size: [1.7, 1.1] },
  controls: {
    clip: { type: 'handle', label: 'Drain clip', at: [PARK, PACK_Y, BASE + TALL + 0.09], x: [PARK, x(3)], geoms: ['clip', 'resistor'], knob: false },
    charge: { type: 'hold', label: 'Charge', key: 'KeyC' },
    drive: { type: 'hold', label: 'Drive', key: 'Space' },
  },
  mjcf: bench(`${ART}
    <worldbody>
      <geom type="box" size="${LENGTH / 2} .13 .02" pos="${(FOOT + TOP) / 2 + 0.02 * Math.sin(SLOPE)} .25 ${HILL / 2 - 0.02 * Math.cos(SLOPE)}" euler="0 ${(-SLOPE * 180) / Math.PI} 0" material="wood"/>
      <geom type="box" size=".2 .13 ${HILL / 2}" pos="${TOP + 0.2} .25 ${HILL / 2}" material="wood"/>
      <geom class="art" type="cylinder" size=".006 .13" pos=".72 .33 ${HILL + 0.13}" material="steel"/>
      <geom class="art" type="box" size=".05 .004 .03" pos=".67 .33 ${HILL + 0.22}" material="goal"/>
      <geom class="art" type="box" size=".03 .1 .12" pos="-.79 .25 .12" material="graphite"/>
      <body name="robot" pos="${HOME} .25 .045">
        <joint name="x" type="slide" axis="1 0 0"/><joint type="slide" axis="0 0 1"/><joint axis="0 1 0"/>
        <geom type="box" size=".085 .06 .03" pos="0 0 .02" mass="1.4" material="shell" contype="0" conaffinity="0"/>
        <geom class="art" type="box" size=".05 .05 .035" pos=".01 0 .085" material="sky"/>
        ${[-1, 1].map((end) => `<body name="wheel${end}" pos="${end * 0.06} 0 0"><joint name="wheel${end}" axis="0 1 0" armature=".0005" damping=".002"/>
          <geom type="cylinder" size=".042 .07" euler="90 0 0" mass=".25" material="rubber" friction="1.5"/></body>`).join('')}
      </body>
      <geom class="art" type="box" size="${PITCH * 2 + 0.02} .07 .015" pos="${x(1.5)} ${PACK_Y} .015" material="graphite"/>
      ${wire(CABLE)}
      <geom class="art" type="cylinder" size=".006 ${(BASE + TALL + 0.05) / 2}" pos="${PARK} ${PACK_Y} ${(BASE + TALL + 0.05) / 2}" material="steel"/>
      ${CELLS.map((_, i) => `<geom name="cell${i}" class="art" type="cylinder" size=".056 ${(TALL * FIRE) / 2}" pos="${x(i)} ${PACK_Y} ${BASE + (TALL * FIRE) / 2}" material="glass"/>
        <geom class="art" type="cylinder" size=".058 .014" pos="${x(i)} ${PACK_Y} ${BASE - 0.014}" material="steel"/>
        <geom class="art" type="cylinder" size=".02 .012" pos="${x(i)} ${PACK_Y} ${BASE + TALL * FIRE + 0.012}" material="steel"/>`).join('')}
      <body name="clip" mocap="true" pos="${PARK} ${PACK_Y} ${BASE + TALL + 0.09}">
        <geom name="clip" class="art" type="box" size=".045 .03 .014" pos="0 0 -.02" material="player"/>
        <geom name="resistor" class="art" type="capsule" size=".018 .035" pos="0 0 .03" euler="0 90 0" material="stone"/>
      </body>
    </worldbody>
    <actuator>${[-1, 1].map((end) => `<velocity name="motor${end}" joint="wheel${end}" kv=".5" forcerange="-1 1"/>`).join('')}</actuator>`),

  start({ sim, controls, viz, hud, tell, fail, sfx, hold }) {
    const { clip, charge, drive } = controls;
    const robot = sim.body('robot'), track = sim.joint('x'), clamp = sim.body('clip');
    const wheels = [-1, 1].map((end) => ({ motor: sim.actuator(`motor${end}`), joint: sim.joint(`wheel${end}`) }));
    const cells = CELLS.map((level, i) => ({
      level, name: `cell${i}`, tank: new Tank(viz, x(i), PACK_Y, BASE, 0.045, TALL), mouth: v(x(i), PACK_Y, BASE + TALL + 0.05), foot: v(x(i), PACK_Y - 0.07, BASE - 0.02),
    }));
    const full = viz.line('goal', { width: 0.007, shadow: false });
    full.set(v(x(0) - 0.08, PACK_Y - 0.06, BASE + TALL), v(x(3) + 0.08, PACK_Y - 0.06, BASE + TALL));
    const flow = new Flow(viz, CABLE), cable = viz.line('electric', { width: 0.007 }), plug = v(-0.36, PACK_Y, 0.03), tail = new Vector3();
    const face = viz.face(robot, v(0.01, -0.062, 0.085), 0.045), pad = viz.zone('box', v(0.12, 0.12, 0.09), v(FLAG, 0.25, HILL + 0.09));
    const weakest = hud.gauge({ label: 'Weakest cell', unit: '%', min: 0, max: 100, digits: 0, color: 'electric', goal: [92, 100] });
    const parked = hold(0.5), smoke = { count: 3, size: 0.04, spread: 0.3 }, up = v(0, 0, 0.8), at = v(PARK, PACK_Y, BASE + TALL + 0.09);
    const fullest = viz.label('', 'electric');
    let kept = 0, low = 0, high = 0, warned = 0, smoking = 0, burning = -1, over = false, went = 0;
    return {
      level: (cell: number) => cells[cell].level,
      low: () => low,
      step(dt) {
        const home = track.pos < 0.03, charging = charge.value && home && !over, driving = drive.value && !charging && !over;
        charge.enabled = home;
        const slot = Math.round((clip.value.x - PARK) / PITCH) - 1;
        at.x += Math.max(-dt, Math.min(dt, x(slot) - at.x));
        clamp.place(at);
        const on = Math.abs(at.x - x(slot)) < 0.01 ? slot : -1;

        let watts = driving ? 0.2 : 0;
        for (const { motor, joint } of wheels) {
          motor.ctrl = driving ? 5 : 0;
          watts += Math.max(0, motor.force * joint.vel); // what the motors really do comes out of the pack
        }
        const change = (charging ? CHARGE : 0) - (driving ? watts / JOULES : 0);
        flow.move(change * dt * -1.2);
        low = 1;
        high = 0;
        for (let i = 0; i < cells.length; i++) {
          const cell = cells[i];
          cell.level = Math.max(0, cell.level + (change - (i === on && !over ? BLEED : 0)) * dt); // in a row: the same current through all of them
          if (cell.level < low) low = cell.level;
          if (cell.level > high) high = cell.level;
          if (over) continue;
          if (cell.level > FIRE) {
            burning = i;
            fail(`Cell ${i + 1} was full, and the charger kept pushing. It caught fire.`);
            sfx('whoosh');
            over = true;
          } else if (cell.level === 0) {
            fail(`Cell ${i + 1} ran empty${home ? '' : ' on the hill'} while others had charge left. It is ruined.`);
            over = true;
          }
        }
        warned -= dt;
        if (!over && charging && high > 0.94 && warned <= 0) {
          warned = 3;
          tell(low > 0.9 ? 'All full. Now drive.' : 'One cell is full: stop charging and drain it.');
          sfx('tap');
        }
        if (home) went = low;
        if (burning >= 0 && smoking < 3 && Math.floor(smoking * 10) !== Math.floor((smoking += dt) * 10)) viz.puff(cells[burning].mouth, up, smoke);
      },
      live(n) {
        n.weakest = n.fullest = 1;
        for (let i = 0; i < cells.length; i++) {
          n[`c_${i + 1}`] = cells[i].level;
          if (cells[i].level < cells[n.weakest - 1].level) n.weakest = i + 1;
          if (cells[i].level > cells[n.fullest - 1].level) n.fullest = i + 1;
        }
        n.U = cells[n.weakest - 1].level;
        n.first = CELLS[0];
        n.went = went;
        n.used = went - low;
      },
      progress: () => {
        const there = pad.contains(robot.pos) && !over;
        pad.fill = kept = parked(there);
        if (there) return 0.9 + 0.1 * kept;
        return track.pos < 0.03 ? low / 2 : Math.min(0.9, 0.5 + 0.4 * (track.pos / (FLAG - HOME)));
      },
      frame() {
        for (let i = 0; i < cells.length; i++) {
          const { level, tank, foot, name } = cells[i], danger = level > 1.005 || level < 0.08;
          tank.set(level, danger ? QUANTITY.danger : level > 0.92 ? QUANTITY.goal : QUANTITY.electric);
          viz.tint(name, i === burning ? QUANTITY.danger : 0xcfe4f5, i === burning ? 1 : 0);
          if (level === high) {
            fullest.color = danger ? 'danger' : 'electric';
            fullest.number(level * 100, '%').at(foot);
          }
        }
        const draining = Math.abs(at.x - PARK) > 0.05;
        viz.tint('resistor', draining ? heat(0.85) : 0x8d93a3, draining ? 0.6 : 0);
        cable.set(tail.set(robot.pos.x, 0.18, robot.pos.z), plug);
        flow.draw();
        weakest.set(low * 100);
        face.mood = burning >= 0 ? 'dizzy' : low < 0.12 || high > 1 ? 'worried' : low > 0.9 || kept > 0 ? 'happy' : 'calm';
      },
    };
  },
  *solution(s) {
    const robot = s.sim.body('robot'), { level, low } = s.run, order = [1, 3, 2];
    const top = () => Math.max(level(0), level(1), level(2), level(3));
    s.say('Charge until the first cell is full.');
    yield s.hold('charge', () => top() > 0.97);
    yield s.wait(0.5);
    s.say('The others lag behind. Drain the full ones level with the lowest.');
    for (const cell of order) {
      yield s.set('clip', [x(cell), PACK_Y, 0], 0.5);
      yield s.until(() => level(cell) < level(0) + 0.015);
    }
    yield s.set('clip', [PARK, PACK_Y, 0], 0.4);
    s.say('Now they fill up together.');
    yield s.hold('charge', () => top() > 0.985);
    s.say(`Every cell gives its share: ${Math.round(low() * 100)} % and up.`);
    yield s.hold('drive', () => robot.pos.x > FLAG);
    yield s.wait(1.5);
  },
});
