import { CylinderGeometry, InstancedMesh, MathUtils, Matrix4, Mesh, MeshStandardMaterial, SphereGeometry } from 'three';
import { bench, defineChallenge, heat, v } from '@kit';
import { draw } from './play-l3b-push.ts';

/** `line`: height of the air in cm that puts the lift level with the floor. `adds`: bar that the robot adds with its weight. Each row starts from another height. */
interface Ride { line: number; adds: number }
const RIDES: readonly (readonly Ride[])[] = [
  [{ line: 8, adds: 1 }, { line: 6, adds: 2 }, { line: 4, adds: 4 }], // from 12 cm
  [{ line: 10, adds: 1 }, { line: 6, adds: 3 }, { line: 5, adds: 4 }], // from 15 cm
  [{ line: 12, adds: 1 }, { line: 9, adds: 2 }, { line: 6, adds: 4 }], // from 18 cm
];
const ROBOTS = [1, 2, 3, 4]; // bar that each one adds
const BAR = 1e5, AROUND = BAR, EMPTY = 2 * BAR; // Pa: the air around us, and the air under the lift alone
const AREA = 0.002; // m², a piston 5 cm wide: 1 bar carries 200 N
const FOOT = 0.03, ROD = 0.23; // foot of the air, and from the piston to the top of the lift
const LEVEL = 0.007; // metres that the lift may be off
const WAIT = -0.27, OFF = 0.27, R = 0.036; // x of the robot before and after; radius of the drawn cylinder
const { clamp, smoothstep } = MathUtils;

const upright = (r: number) => new CylinderGeometry(r, r, 1, 36).rotateX(Math.PI / 2).translate(0, 0, 0.5);
/** There and back again between 0 and 1. */
const bounce = (k: number) => 1 - Math.abs((((k % 2) + 2) % 2) - 1);

export default defineChallenge({
  hook: 'This lift rides on air, and air is a spring.',
  goal: 'Fill the lift so high that it sinks exactly to the green line. Three robots.',
  why: 'Air pistons are quick and cheap but hard to stop midway, so most grippers use them for just open and closed.',
  hints: [
    'With the valve closed, pressure × height of the air stays the same.',
    'What is the pressure with the robot on top? 2 bar of the lift, plus what the robot adds.',
    'Adds 1 bar, line at 4 cm: 3 bar × 4 cm = 12. So start at 12 / 2 bar = 6 cm.',
  ],
  simplified: 'Air follows a formula: half the space, twice the pressure, at constant temperature. Pressures count from empty space.',
  camera: { from: [0, -1.45, 0.72], look: [0, 0, 0.27] },
  mat: { size: [1.2, 0.8] },
  controls: {
    height: { type: 'slider', label: 'Air under the lift', min: 4, max: 22, value: 4, unit: 'cm', step: 0.5, keys: ['ArrowLeft', 'ArrowRight'] },
    close: { type: 'tap', label: 'Close valve', key: 'Space' },
  },
  mjcf: bench(`<default><geom contype="0" conaffinity="0"/></default><worldbody>
      <geom type="cylinder" size="${R + 0.03} .012" pos="0 0 .014" material="graphite"/><geom type="cylinder" size="${R + 0.003} .12" pos="0 0 ${FOOT + 0.12}" material="glass"/>
      <geom type="capsule" size=".045" fromto="-.42 -.2 .05 -.32 -.2 .05" material="iron"/><geom type="capsule" size=".007" fromto="-.3 -.2 .02 0 0 .02" material="rubber"/>
      <body name="lift" pos="0 0 ${FOOT + ROD}" gravcomp="1"><joint name="lift" type="slide" axis="0 0 1" range=".01 .24" limited="true" armature="60" damping="330" solreflimit=".01 1"/>
        <geom type="box" size=".11 .1 .007" pos="0 0 -.007" mass="1" material="sky"/><geom type="cylinder" size=".01 ${ROD / 2 - 0.008}" pos="0 0 ${-ROD / 2 - 0.004}" mass=".1" material="steel"/><geom type="cylinder" size="${R - 0.002} .008" pos="0 0 ${0.008 - ROD}" mass=".1" material="graphite"/>
      </body>
      ${['dock', 'floor'].map((name, i) => `<body name="${name}" mocap="true" pos="${i ? 0.245 : -0.245} 0 .3"><geom type="box" size=".13 .1 .008" pos="0 0 -.008" material="${i ? 'mint' : 'stone'}"/></body><geom type="box" size=".012 .05 .27" pos="${i ? 0.389 : -0.389} 0 .27" material="graphite"/>`).join('')}
      ${ROBOTS.map((bar, i) => {
        const s = 0.03 + 0.007 * bar;
        return `<body name="robot_${bar}" mocap="true" pos="${-0.24 + i * 0.16} .3 0"><geom type="box" size="${s} ${s} ${s}" pos="0 0 ${s + 0.02}" material="${['mint', 'rose', 'sky', 'shell'][i]}"/>${[-1, 1].map((k) => `<geom type="cylinder" size=".02 ${s + 0.006}" euler="90 0 0" pos="${k * s * 0.6} 0 .02" material="rubber"/>`).join('')}</body>`;
      }).join('')}
    </worldbody>`),
  start({ sim, controls, viz, hud, rng, tell, fail, sfx }) {
    const lift = sim.joint('lift'), dock = sim.body('dock'), floor = sim.body('floor');
    // One ride from each row, never two robots of the same weight.
    const rides: Ride[] = [];
    for (const row of draw(rng, RIDES, RIDES.length)) rides.push(rng.pick(row.filter(({ adds }) => rides.every((one) => one.adds !== adds))));
    const robots = new Map(ROBOTS.map((bar) => {
      const body = sim.body(`robot_${bar}`), s = 0.03 + 0.007 * bar;
      return [bar, { body, home: body.pos.clone(), tall: 2 * s + 0.02, face: viz.face(body, v(0, -s - 0.003, s + 0.026), s * 0.85) }];
    }));
    const air = viz.add(new Mesh(upright(R - 0.002), new MeshStandardMaterial({ roughness: 0.5, transparent: true, opacity: 0.45, depthWrite: false })));
    air.position.z = FOOT;
    const beads = viz.add(new InstancedMesh(new SphereGeometry(0.0042, 10, 8), new MeshStandardMaterial({ color: 0x4a86c5, roughness: 0.4 }), 30));
    beads.frustumCulled = false;
    const line = viz.line('goal', { width: 0.004 }), aim = viz.label('', 'goal'), now = viz.label('', 'signal'), adds = viz.label('', 'force');
    const gauge = hud.gauge({ label: 'Air pressure', unit: 'bar', min: 0, max: 7, digits: 1, color: 'force' });
    const at = v(0, 0, 0), to = v(0, 0, 0), spot = v(0, 0, 0), m = new Matrix4();
    let round = 0, state: 'ready' | 'run' | 'level' | 'lost' = 'ready', t = 0, ride = rides[0], pressure = EMPTY, amount = 0, calm = 0, from = 0;
    const best = { from: 0, line: 0, bar: 0 }; // the ride that sank furthest, to tell after a win
    lift.pos = 0.04;
    return {
      ready: () => state === 'ready' && t > 0.6,
      rides: () => round,
      ride: () => ride,
      step(dt) {
        t += dt;
        const robot = robots.get(ride.adds)!, deck = () => FOOT + ROD + lift.pos;
        if (state === 'ready') {
          lift.pos += clamp(controls.height.value / 100 - lift.pos, -0.16 * dt, 0.16 * dt);
          lift.vel = 0;
          pressure = EMPTY;
          amount = pressure * lift.pos;
          spot.set(WAIT, 0, deck());
          dock.place(at.set(-0.245, 0, deck()));
          floor.place(at.set(0.245, 0, FOOT + ROD + ride.line / 100));
          if (controls.close.value && t > 0.3) {
            lift.pos = from = controls.height.value / 100;
            amount = pressure * from;
            state = 'run';
            t = calm = 0;
            controls.height.enabled = controls.close.enabled = false;
            sfx('tap');
          }
        } else {
          // No air gets in or out: less space, more pressure.
          pressure = amount / lift.pos;
          const on = state === 'level' && t > 0.4 ? 1 : smoothstep(spot.x, -0.14, -0.04);
          lift.push((pressure - EMPTY - on * ride.adds * BAR) * AREA);
        }
        if (state === 'run') {
          spot.x = WAIT * (1 - smoothstep(t, 0.2, 1.3));
          spot.z = spot.x < -0.115 ? spot.z : deck();
          calm = t > 1.6 && Math.abs(lift.vel) < 0.006 ? calm + dt : 0;
          if (calm > 0.35 || t > 6) {
            const off = lift.pos - ride.line / 100;
            if (Math.abs(off) > LEVEL) {
              state = 'lost';
              fail(`It came to rest at ${(lift.pos * 100).toFixed(1)} cm of air, ${off > 0 ? 'above' : 'below'} the line. The robot cannot get off.`);
            } else {
              if (from - lift.pos > best.from - best.line) Object.assign(best, { from, line: lift.pos, bar: pressure });
              state = 'level';
              round++;
              t = 0;
              sfx('ding');
              viz.pop('Level!', at.set(0, -0.1, deck() + robot.tall + 0.05), 'goal');
            }
          }
        } else if (state === 'level') {
          spot.x = OFF * smoothstep(t, 0.3, 1.2);
          spot.z = spot.x < 0.115 ? deck() : FOOT + ROD + ride.line / 100;
          if (t > 1.8 && round < rides.length) {
            robot.body.place(robot.home);
            viz.puff(spot, undefined, { count: 8 });
            ride = rides[round];
            state = 'ready';
            t = 0;
            controls.height.enabled = controls.close.enabled = true;
            tell(`The next robot adds ${ride.adds} bar, and the line has moved.`);
            return;
          }
        }
        robot.body.place(spot);
      },
      progress: () => round / rides.length,
      live(n) {
        n.p = pressure;
        n.h = lift.pos;
        n.N = n.p * n.h;
        n.adds = ride.adds * BAR;
        n.best_from = best.from;
        n.best_line = best.line;
        n.best_p = best.bar;
      },
      frame() {
        const z = FOOT + ROD + ride.line / 100, h = lift.pos, robot = robots.get(ride.adds)!, time = 0.5 * sim.time;
        line.set(at.set(-0.12, -0.104, z), to.set(0.37, -0.104, z));
        aim.text = `line: ${ride.line} cm of air`;
        aim.at(at.set(0.27, -0.12, z - 0.05));
        now.text = `${(pressure / BAR).toFixed(1)} bar, ${(h * 100).toFixed(1)} cm`;
        now.at(at.set(0.02, -0.16, 0.03));
        adds.text = `adds ${ride.adds} bar`;
        adds.at(spot, robot.tall + 0.05);
        air.scale.z = h;
        air.material.color.setHex(heat((pressure - AROUND) / BAR / 6));
        for (let i = 0; i < 30; i++) {
          const a = i * 2.4, r = (R - 0.008) * (2 * bounce(i * 0.37 + time * (0.6 + 0.03 * i)) - 1);
          beads.setMatrixAt(i, m.makeTranslation(r * Math.cos(a), r * Math.sin(a), FOOT + 0.005 + (h - 0.01) * bounce(i * 0.61 + time * (1.1 - 0.02 * i))));
        }
        beads.instanceMatrix.needsUpdate = true;
        gauge.set(pressure / BAR);
        for (const { face } of robots.values()) face.mood = 'calm';
        robot.face.mood = state === 'level' ? 'happy' : state === 'lost' ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    for (let i = 0; i < RIDES.length; i++) {
      yield s.until(() => s.run.ready());
      const { line, adds } = s.run.ride(), after = 2 + adds;
      s.say(`With the robot: 2 + ${adds} = ${after} bar. ${after} × ${line} cm = ${after * line}, so start at ${after * line} / 2 = ${(after * line) / 2} cm.`);
      yield s.wait(0.8);
      yield s.set('height', (after * line) / 2, 1.2);
      yield s.wait(0.6);
      yield s.tap('close');
      yield s.until(() => s.run.rides() > i);
    }
  },
});
