import { CylinderGeometry, MathUtils, Mesh, MeshStandardMaterial } from 'three';
import { bench, defineChallenge, heat, v } from '@kit';

/** Floors in the order they come: height, weight of the robot that waits there, and its place on the lift. */
const FLOORS = [{ z: 0.43, kg: 20, seat: -0.075, tall: 0.035 }, { z: 0.6, kg: 30, seat: 0.075, tall: 0.05 }] as const;
const DOWN = 0.36, STROKE = 0.28; // height of the lift with the piston all the way in, and piston travel
const DEAD = 0.03; // metres of air that always stay under the piston
const AREA = Math.PI * 0.025 ** 2; // m2, a piston 5 cm wide
const AIR = 1e5, SUPPLY = 7e5; // Pa: the air around us, and the compressor
const LEVEL = 0.01; // metres that the lift may be off
const HOME = 0.33; // x where the robots wait
const { clamp } = MathUtils;

export default defineChallenge({
  hook: 'This lift rides on air, and air is a spring.',
  goal: 'Keep the lift level with the green line while each robot rolls on.',
  why: 'Air pistons are quick and cheap but hard to stop midway, so most grippers use them for just open and closed.',
  hints: [
    'You can close both valves, but the trapped air still squeezes under a load.',
    'The yellow end stop can block the lift. Slide it to the green line.',
    'Set the stop, then keep holding "Air in": the extra pressure carries the robot.',
  ],
  simplified: 'Air follows a formula: half the space, twice the pressure, at constant temperature. The hoses are left out.',
  camera: { from: [0.08, -1.7, 0.95], look: [0.08, 0, 0.4] },
  mat: { size: [1.3, 0.9] },
  controls: {
    fill: { type: 'hold', label: 'Air in', key: 'KeyW' },
    vent: { type: 'hold', label: 'Air out', key: 'KeyX' },
    stop: { type: 'handle', label: 'End stop', at: [-0.21, -0.12, 0.69], z: [0.38, 0.69], geoms: ['stop'] },
  },
  mjcf: bench(`<default><default class="ghost"><geom contype="0" conaffinity="0"/></default><default class="wheel"><geom type="sphere" size=".022" condim="1" priority="1" mass=".1" material="rubber"/></default></default>
  <worldbody>
    <geom type="box" size=".2 .14 .012" pos="-.03 0 .012" material="graphite"/>
    <geom class="ghost" type="cylinder" size=".034 .165" pos="0 0 .185" material="glass"/>
    <geom class="ghost" type="cylinder" size=".04 .01" pos="0 0 .034" material="graphite"/><geom class="ghost" type="cylinder" size=".04 .008" pos="0 0 .346" material="graphite"/>
    ${[-1, 1].map((y) => `<geom class="ghost" type="cylinder" size=".008 .36" pos="-.21 ${y * 0.07} .36" material="steel"/>`).join('')}
    <geom class="ghost" type="box" size=".03 .09 .008" pos="-.21 0 .725" material="graphite"/>
    <geom class="ghost" type="capsule" size=".06" fromto="-.46 0 .09 -.34 0 .09" material="iron"/><geom class="ghost" type="capsule" size=".008" fromto="-.3 0 .05 0 0 .04" material="rubber"/>
    <geom class="ghost" type="box" size=".06 .04 .02" pos="-.4 0 .02" material="graphite"/>
    <body name="lift" pos="0 0 ${DOWN}">
      <joint name="lift" type="slide" axis="0 0 1" range="0 ${STROKE}" limited="true" damping="40" frictionloss="4" solreflimit=".01 1"/>
      <geom type="box" size=".145 .1 .007" pos="0 0 -.007" mass="5" material="sky" solref=".005 1"/>
      <geom name="lug" type="box" size=".045 .03 .008" pos="-.19 0 -.008" mass=".5" material="sky" solref=".004 1"/>
      <geom class="ghost" type="cylinder" size=".009 .155" pos="0 0 -.165" mass=".3" material="steel"/><geom class="ghost" type="cylinder" size=".026 .008" pos="0 0 -.31" mass=".2" material="steel"/>
    </body>
    <body name="stop" pos="-.21 0 .69">
      <joint name="stop" type="slide" axis="0 0 1" armature="40"/>
      <geom name="stop" type="box" size=".03 .1 .014" pos="0 0 .014" mass=".5" material="player" solref=".004 1"/>
    </body>
    <geom type="box" size=".01 .11 .35" pos=".425 0 .35" material="shell"/>
    ${FLOORS.map(({ z, kg, tall }, i) => `<geom type="box" size=".13 .11 .01" pos=".285 0 ${z - 0.01}" material="${i ? 'rose' : 'mint'}"/>
      <body name="robot_${i}" pos="${HOME} 0 ${z + 0.023}"><joint type="free" damping="1"/>
      <geom type="box" size=".05 .05 ${tall}" pos="0 0 ${tall + 0.005}" mass="${kg - 0.4}" material="${i ? 'iron' : 'shell'}"/>
      ${[-1, 1].flatMap((x) => [-1, 1].map((y) => `<geom class="wheel" pos="${x * 0.036} ${y * 0.036} 0"/>`)).join('')}</body>`).join('')}
  </worldbody>
  <actuator><position name="stop" joint="stop" kp="1000000" dampratio="1"/></actuator>`),

  start({ sim, controls, viz, hud, tell, fail, sfx, hold }) {
    const lift = sim.joint('lift'), deck = sim.body('lift'), stop = sim.actuator('stop');
    const riders = FLOORS.map((floor, i) => {
      const body = sim.body(`robot_${i}`);
      return { ...floor, body, goal: HOME, face: viz.face(body, v(0, -0.053, floor.tall + 0.008), 0.036) };
    });
    const zone = viz.zone('box', v(0.15, 0.105, LEVEL), v(0, 0, FLOORS[0].z)), line = viz.line('goal', { width: 0.005 });
    const left = v(-0.27, -0.125, 0), right = v(0.4, -0.125, 0);
    const air = viz.add(new Mesh(new CylinderGeometry(0.027, 0.027, 1, 28).rotateX(Math.PI / 2).translate(0, 0, 0.5), new MeshStandardMaterial({ roughness: 0.5, transparent: true, opacity: 0.75 })));
    air.position.z = 0.045;
    const push = viz.arrow('force', { scale: 0.0003, unit: 'N', labelAt: 'tail' }), under = v(0.09, -0.06, 0), force = v(0, 0, 0), drive = v(0, 0, 0), turn = v(0, 0, 0);
    const gauge = hud.gauge({ label: 'Air pressure', unit: 'bar', min: 0, max: 6, digits: 1, color: 'pressure' });
    const plot = hud.plot({ label: 'Lift height', unit: 'cm', min: 34, max: 66, seconds: 8, lines: [{ label: 'Lift', color: 'signal' }, { label: 'Floor', color: 'goal' }] });
    const tag = viz.label('', 'force'), called = hold(0.8), aboard = hold(1), out = v(0.02, -0.06, 0.04), wind = v(0.5, -1.5, 0.2), puff = { count: 2, size: 0.03 };
    let amount = AIR * AREA * DEAD, pressure = AIR, floor = 0, boarding = false, level = false, settled = false, hiss = 0;
    let need = 0, had = 0; // bar above the air around us, for the last robot: to tell after a win
    return {
      floor: () => floor,
      bar: () => (pressure - AIR) / 1e5,
      step(dt) {
        // Air flows faster when the pressure difference is larger. Less space, more pressure.
        if (controls.fill.value) amount += 3e-4 * (SUPPLY - pressure) * dt;
        if (controls.vent.value) {
          amount -= 1.6e-3 * (pressure - AIR) * dt;
          if ((hiss -= dt) <= 0 && pressure > 1.05 * AIR) {
            hiss = 0.1;
            viz.puff(out, wind, puff);
          }
        }
        pressure = amount / (AREA * (DEAD + lift.pos));
        force.z = (pressure - AIR) * AREA;
        lift.push(force.z);

        // The stop has a notch at each floor.
        let to = controls.stop.value.z;
        for (const { z } of FLOORS) if (Math.abs(to - z) < 0.014) to = z;
        stop.ctrl += clamp(to - 0.69 - stop.ctrl, -0.6 * dt, 0.6 * dt);

        for (const { body, goal, kg } of riders) {
          const { pos, vel, quat, spin } = body, most = 1.5 * 9.81 * kg;
          drive.x = clamp(20 * kg * (clamp(4 * (goal - pos.x), -0.25, 0.25) - vel.x), -most, most);
          drive.y = clamp(-kg * (60 * pos.y + 12 * vel.y), -most, most);
          turn.z = -(8 * quat.z + 1 * spin.z);
          body.push(drive);
          body.twist(turn);
          if (pos.z < 0.33) fail('A robot fell off the lift.');
        }
        const next = Math.min(floor, FLOORS.length - 1), height = deck.pos.z, off = height - FLOORS[next].z;
        plot.push(height * 100, FLOORS[next].z * 100);
        if (floor === FLOORS.length) return;
        level = Math.abs(off) < LEVEL && Math.abs(lift.vel) < 0.02;
        settled = level && Math.abs(riders[floor].body.pos.x - riders[floor].goal) < 0.012;
        if (boarding && off < -0.025) fail('The weight squeezed the air, and the lift sank. It needs something solid.');
        else if (boarding && off > 0.025) fail('The lift moved away while the robot was rolling on.');
      },
      progress() {
        if (floor === FLOORS.length) return 1;
        const ready = called(level && !boarding), full = aboard(settled && boarding);
        if (!boarding && ready === 1) {
          boarding = true;
          riders[floor].goal = riders[floor].seat;
          sfx('tap');
          tell(`Level! ${riders[floor].kg} kg rolls on. Hold it there.`);
        }
        zone.fill = boarding ? 0.4 + 0.6 * full : 0.4 * ready;
        if (full === 1) {
          had = (pressure - AIR) / 1e5;
          need = ((deck.mass + FLOORS.reduce((sum, { kg }) => sum + kg, 0)) * 9.81) / AREA / 1e5;
          sfx('ding');
          viz.pop('On board!', riders[floor].body.pos, 'goal');
          boarding = false;
          if (++floor < FLOORS.length) {
            zone.pos.z = FLOORS[floor].z;
            tell('Next floor. One robot stays on the lift.');
          }
          return floor / FLOORS.length;
        }
        return (floor + (boarding ? 0.4 + 0.5 * full : 0.3 * ready)) / FLOORS.length;
      },
      live(n) {
        n.p = pressure;
        n.h = DEAD + lift.pos;
        n.N = n.p * n.h;
        n.need = need;
        n.had = had;
      },
      frame() {
        const busy = floor < FLOORS.length, now = riders[Math.min(floor, riders.length - 1)];
        zone.visible = tag.visible = busy;
        left.z = right.z = now.z;
        line.set(left, right);
        line.visible = busy;
        if (busy) tag.number(now.kg, 'kg').at(now.body.pos, 2 * now.tall + 0.05);
        const bar = (pressure - AIR) / 1e5;
        air.scale.z = Math.max(0.005, lift.pos);
        air.material.color.setHex(heat(bar / 6));
        under.z = deck.pos.z - 0.02 - force.z * 0.0003;
        push.set(under, force);
        gauge.set(bar);
        for (let i = 0; i < riders.length; i++) riders[i].face.mood = i < floor ? 'happy' : i === floor && boarding ? (settled ? 'happy' : 'worried') : 'calm';
      },
    };
  },

  *solution(s) {
    const captions = ['Air alone would sag under 20 kg. So first set a solid stop at the green line.', 'Let some air out, then move the stop up to the next floor.'];
    for (let i = 0; i < FLOORS.length; i++) {
      s.say(captions[i]);
      if (i) yield s.hold('vent', 0.25);
      yield s.set('stop', [-0.21, -0.12, FLOORS[i].z], 1.5);
      yield s.wait(0.5);
      s.say(i ? 'Air in again. Now it carries both.' : 'Now press the lift against it with plenty of air.');
      yield s.hold('fill', () => s.run.bar() > 5);
      yield s.until(() => s.run.floor() > i);
      yield s.wait(0.6);
    }
  },
});
