import { CylinderGeometry, InstancedMesh, MathUtils, Matrix4, Mesh, MeshStandardMaterial, SphereGeometry } from 'three';
import { bench, defineChallenge, heat, v } from '@kit';

const FLOORS = [0.43, 0.6]; // heights in metres
/** Robots in the order they come: their weight, and from which floor to which. */
const RIDES = [{ kg: 15, from: 0, to: 1, tall: 0.03 }, { kg: 30, from: 1, to: 0, tall: 0.05 }, { kg: 22, from: 0, to: 1, tall: 0.04 }] as const;
const DOWN = 0.36, STROKE = 0.28; // height of the lift with the piston all the way in, and piston travel
const DEAD = 0.03; // metres of air that always stay under the piston
const AREA = Math.PI * 0.025 ** 2; // m2, a piston 5 cm wide
const AIR = 1e5, SUPPLY = 7e5; // Pa: the air around us, and the compressor
const LEVEL = 0.022; // metres that the lift may be off while a robot rolls
const HOME = 0.33, ROLL = 1.2; // x where a robot waits, and seconds that it rolls
const { smoothstep } = MathUtils;
/** There and back again between 0 and 1. */
const bounce = (k: number) => 1 - Math.abs((((k % 2) + 2) % 2) - 1);

export default defineChallenge({
  hook: 'This lift rides on air, and air is a spring.',
  goal: 'Keep the lift level while each robot rolls on and off. Three rides.',
  why: 'Air pistons are quick and cheap but hard to stop midway, so most grippers use them for just open and closed.',
  hints: [
    'A robot on the lift squeezes the air. Let more in while it rolls on.',
    'When it rolls off, the squeezed air springs back. Let some out in time.',
    'Tap, wait and look: the lift needs a moment to settle. High up, the air is softest.',
  ],
  simplified: 'Air follows a formula: half the space, twice the pressure, at constant temperature. The hoses are left out.',
  camera: { from: [0.08, -1.7, 0.95], look: [0.08, 0, 0.4] },
  mat: { size: [1.3, 0.9] },
  controls: {
    fill: { type: 'hold', label: 'Air in', key: 'KeyW' },
    vent: { type: 'hold', label: 'Air out', key: 'KeyX' },
  },
  mjcf: bench(`<default><geom contype="0" conaffinity="0"/></default>
  <worldbody>
    <geom type="box" size=".2 .14 .012" pos="-.03 0 .012" material="graphite"/>
    <geom type="cylinder" size=".034 .165" pos="0 0 .185" material="glass"/>
    <geom type="cylinder" size=".04 .01" pos="0 0 .034" material="graphite"/><geom type="cylinder" size=".04 .008" pos="0 0 .346" material="graphite"/>
    <geom type="capsule" size=".06" fromto="-.46 0 .09 -.34 0 .09" material="iron"/><geom type="capsule" size=".008" fromto="-.3 0 .05 0 0 .04" material="rubber"/>
    <geom type="box" size=".06 .04 .02" pos="-.4 0 .02" material="graphite"/>
    <body name="lift" pos="0 0 ${DOWN}">
      <joint name="lift" type="slide" axis="0 0 1" range="0 ${STROKE}" limited="true" damping="160" armature="12" frictionloss="3" solreflimit=".01 1"/>
      <geom type="box" size=".145 .1 .007" pos="0 0 -.007" mass="5.5" material="sky"/>
      <geom type="cylinder" size=".009 .155" pos="0 0 -.165" mass=".3" material="steel"/><geom type="cylinder" size=".026 .008" pos="0 0 -.31" mass=".2" material="steel"/>
    </body>
    <geom type="box" size=".01 .11 .35" pos=".425 0 .35" material="shell"/>
    ${FLOORS.map((z, i) => `<geom type="box" size=".13 .11 .01" pos=".285 0 ${z - 0.01}" material="${i ? 'rose' : 'mint'}"/>`).join('')}
    ${RIDES.map(({ tall }, i) => `<body name="robot_${i}" mocap="true" pos="${-0.1 + i * 0.16} .34 .023">
      <geom type="box" size=".05 .05 ${tall}" pos="0 0 ${tall + 0.005}" material="${['shell', 'iron', 'mint'][i]}"/>
      ${[-1, 1].map((x) => `<geom type="cylinder" size=".022 .054" euler="90 0 0" pos="${x * 0.03} 0 0" material="rubber"/>`).join('')}</body>`).join('')}
  </worldbody>`),

  start({ sim, controls, viz, hud, tell, sfx }) {
    const lift = sim.joint('lift'), deck = sim.body('lift');
    const riders = RIDES.map((ride, i) => {
      const body = sim.body(`robot_${i}`);
      return { ...ride, body, home: body.pos.clone(), face: viz.face(body, v(0, -0.055, ride.tall + 0.008), 0.036) };
    });
    const zone = viz.zone('box', v(0.15, 0.105, LEVEL), v(0, 0, FLOORS[0])), line = viz.line('goal', { width: 0.005 });
    const left = v(-0.2, -0.125, 0), right = v(0.4, -0.125, 0);
    const air = viz.add(new Mesh(new CylinderGeometry(0.027, 0.027, 1, 28).rotateX(Math.PI / 2).translate(0, 0, 0.5), new MeshStandardMaterial({ roughness: 0.5, transparent: true, opacity: 0.5, depthWrite: false })));
    air.position.z = 0.045;
    const beads = viz.add(new InstancedMesh(new SphereGeometry(0.004, 10, 8), new MeshStandardMaterial({ color: 0x4a86c5, roughness: 0.4 }), 80)), m = new Matrix4();
    beads.frustumCulled = false;
    const push = viz.arrow('force', { scale: 0.0003, unit: 'N', labelAt: 'tail' }), under = v(0.09, -0.06, 0), force = v(0, 0, 0);
    const gauge = hud.gauge({ label: 'Air pressure', unit: 'bar', min: 0, max: 6, digits: 1, color: 'pressure' });
    const plot = hud.plot({ label: 'Lift height', unit: 'cm', min: 34, max: 66, seconds: 8, lines: [{ label: 'Lift', color: 'signal' }, { label: 'Floor', color: 'goal' }] });
    const tag = viz.label('', 'force'), out = v(0.02, -0.06, 0.04), wind = v(0.5, -1.5, 0.2), puff = { count: 2, size: 0.03 }, spot = v(HOME, 0, 0);
    let amount = 1.29 * AIR * AREA * DEAD, pressure = AIR, ride = 0, stage: 'on' | 'ride' | 'off' = 'on', rolled = 0, waiting = 0, hiss = 0, load = 0, moving = false;
    const before = { p: 0, N: 0 }, after = { p: 0, N: 0 }; // the heaviest robot rolls on at the upper floor: to tell after a win
    const floor = () => FLOORS[stage === 'on' ? RIDES[Math.min(ride, 2)].from : RIDES[Math.min(ride, 2)].to];
    return {
      rides: () => ride,
      floor,
      /** What is missing under the piston to be level with this load, as a share. For the solution. */
      missing: () => ((AIR + ((deck.mass + load) * 9.81) / AREA) * AREA * (DEAD + floor() - DOWN)) / amount - 1,
      step(dt) {
        // Air flows faster when the pressure difference is larger. Less space, more pressure.
        if (controls.fill.value) amount += 4e-5 * (SUPPLY - pressure) * dt;
        if (controls.vent.value) {
          amount -= 2.5e-4 * (pressure - AIR) * dt;
          if ((hiss -= dt) <= 0 && pressure > 1.05 * AIR) {
            hiss = 0.1;
            viz.puff(out, wind, puff);
          }
        }
        pressure = amount / (AREA * (DEAD + lift.pos));
        force.z = (pressure - AIR) * AREA;
        lift.push(force.z - load * 9.81);

        const height = deck.pos.z, off = height - floor(), level = Math.abs(off) < LEVEL;
        plot.push(height * 100, floor() * 100);
        if (ride === RIDES.length) return;
        const rider = riders[ride], { kg, body } = rider;
        moving = false;
        if (stage === 'ride') {
          if (level && Math.abs(lift.vel) < 0.04) stage = 'off';
        } else if (level) {
          if (rolled === 0 && kg === 30 && stage === 'on') Object.assign(before, { p: pressure, N: amount / AREA });
          rolled += dt / ROLL;
          moving = true;
          waiting = 0;
        } else if (rolled > 0 && (waiting += dt) > 1) {
          const squeezed = stage === 'on'; // a robot on its way in weighs the lift down, one on its way out lets it spring up
          tell(`${off < 0 ? (squeezed ? 'The weight squeezes the air' : 'Too much air is out') : squeezed ? 'Too much air is in' : 'The air springs back'}: it waits until the lift is level.`);
          waiting = -4;
        }
        const k = smoothstep(rolled, 0, 1);
        spot.x = HOME * (stage === 'on' ? 1 - k : stage === 'ride' ? 0 : k);
        load = kg * (1 - smoothstep(spot.x, 0.09, 0.19));
        spot.z = 0.023 + MathUtils.lerp(height, floor(), smoothstep(spot.x, 0.12, 0.17));
        body.place(spot);
        if (rolled < 1) return;
        rolled = 0;
        if (stage === 'on') {
          stage = 'ride';
          if (kg === 30) Object.assign(after, { p: pressure, N: amount / AREA });
          sfx('tap');
          tell(`${kg} kg on board. Now ${rider.to ? 'up' : 'down'} to the other floor.`);
          return;
        }
        sfx('ding');
        viz.pop('Thanks!', spot, 'goal');
        body.place(rider.home);
        stage = 'on';
        load = 0;
        if (++ride < RIDES.length) tell(`The next one weighs ${RIDES[ride].kg} kg.`);
      },
      progress: () => (ride + (ride < RIDES.length ? { on: 0.3 * rolled, ride: 0.4, off: 0.6 + 0.3 * rolled }[stage] : 0)) / RIDES.length,
      live(n) {
        n.p = pressure;
        n.h = DEAD + lift.pos;
        n.N = n.p * n.h;
        n.kg = load;
        n.p_before = before.p;
        n.N_before = before.N;
        n.p_after = after.p;
        n.N_after = after.N;
      },
      frame() {
        const busy = ride < RIDES.length, now = riders[Math.min(ride, 2)], bar = (pressure - AIR) / 1e5, time = 0.5 * sim.time;
        zone.visible = tag.visible = line.visible = busy;
        zone.pos.z = left.z = right.z = floor();
        zone.fill = stage === 'ride' ? 0 : rolled;
        line.set(left, right);
        if (busy) tag.number(now.kg, 'kg').at(spot, 2 * now.tall + 0.05);
        air.scale.z = Math.max(0.005, lift.pos);
        air.material.color.setHex(heat(bar / 6));
        beads.count = Math.min(80, Math.round((12 * amount) / (AIR * AREA * 0.1)));
        for (let i = 0; i < beads.count; i++) {
          const a = i * 2.4, r = 0.021 * (2 * bounce(i * 0.37 + time * (0.6 + 0.01 * i)) - 1);
          beads.setMatrixAt(i, m.makeTranslation(r * Math.cos(a), r * Math.sin(a) - 0.004, 0.05 + Math.max(0.002, lift.pos - 0.008) * bounce(i * 0.61 + time * (1.1 - 0.008 * i))));
        }
        beads.instanceMatrix.needsUpdate = true;
        under.z = deck.pos.z - 0.02 - force.z * 0.0003;
        push.set(under, force);
        gauge.set(bar);
        riders.forEach(({ face }, i) => { face.mood = i < ride ? 'happy' : i === ride && (moving || stage === 'ride') ? 'happy' : i === ride && rolled > 0 ? 'worried' : 'calm'; });
      },
    };
  },
  *solution(s) {
    s.say('Tap a little air in, until the lift is level with the first robot.');
    let said = -1;
    while (s.run.rides() < RIDES.length) {
      const ride = s.run.rides(), missing = s.run.missing();
      if (ride !== said) {
        if (ride === 1) s.say('30 kg squeeze the air a lot: more air in while it rolls on.');
        if (ride === 2) s.say('And when it leaves, the air springs back: let some out.');
        said = ride;
      }
      yield s.all(s.set('fill', missing > 0.02), s.set('vent', missing < -0.02));
      yield s.wait(0.03);
    }
    yield s.all(s.set('fill', false), s.set('vent', false));
  },
});
