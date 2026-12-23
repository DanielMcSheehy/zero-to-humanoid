import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { plate, polar, rim } from './l3a-motion-shapes.ts';

const DEG = Math.PI / 180, N = 6; // slots
const C = 0.42, CRANK = C * Math.sin(Math.PI / N), R = C * Math.cos(Math.PI / N); // metres: axle to axle, axle to pin, wheel
const PIN = 0.013, SLOT = 0.0142, LOCK = 0.15, LOOSE = 0.0012; // radius of pin, half slot, locking disc, play
const DRIVER = -0.27, WHEEL = DRIVER + C, Z = 0.1; // x of the axles, height of the wheel
const RING = 0.25, CUP = 0.044, CUP_Z = 0.125, TUBE = 0.35; // cups on the wheel, height of the ball that waits
const BALL = 0.02, MISSED = 0.5; // radius; seconds after which a ball must lie in a cup
/** Cups that ask for a ball, and the speed of the motor (turns per second). Cup `i` comes after `i` steps. */
const ROUNDS = [{ cups: [1, 2, 4], speed: 0.4 }, { cups: [0, 3, 5], speed: 0.75 }] as const;

/** Angle, seen from the wheel, of a point at distance `far` from it and `near` from the driver's axle. */
const seen = (far: number, near: number) => Math.acos((C * C + far * far - near * near) / (2 * C * far)) / DEG;

/** One of the six lobes, pointing along x: slot, tip, hollow arc for the locking disc, tip, slot. */
function lobe(): [number, number][] {
  const wall = (r: number) => polar(r, 30 - Math.asin(SLOT / r) / DEG), half: [number, number][] = [wall(0.185), wall(R)];
  const reach = LOCK + LOOSE;
  for (let r = R; r > C - reach + 0.001; r -= 0.008) half.push(polar(r, seen(r, reach)));
  half.push([C - reach, 0]);
  const other = half.slice(0, -1).reverse().map(([x, y]): [number, number] => [x, -y]);
  return [...half, ...other].reverse(); // counter-clockwise
}

const each = (part: (i: number) => string) => Array.from({ length: N }, (_, i) => part(i)).join('');
const BUMPER = 0.006, disc = Array.from({ length: 61 }, (_, i) => polar(LOCK, 60 + i * 4));
const crescent = [...disc, polar(0.05, 325), polar(0.05, 0), polar(0.05, 35)] as [number, number][];

export default defineChallenge({
  hook: 'The motor never stops. The cups must.',
  goal: 'Drop one ball into every green cup, and into no other.',
  why: 'Film projectors and filling machines need steps: a Geneva drive makes them from a motor that just spins.',
  hints: ['The wheel turns only while the pin is in a slot.', 'Drop just after the wheel stops. The ball needs time to fall.', 'Wait for green. Drop once when the pin leaves the slot.'],
  camera: { from: [0.02, -1.05, 1.2], look: [0.02, -0.02, 0.1] },
  mat: { size: [1.25, 0.9] },
  controls: { drop: { type: 'tap', label: 'Drop', key: 'Space' } },

  mjcf: bench(`
    <asset>${plate('lobe', lobe(), 0.012, [0.23, 0])}${plate('disc', crescent, 0.012)}</asset>
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default>
      <default class="cup"><geom contype="1" conaffinity="1" mass=".004" solref=".006 1" friction=".6"/></default></default>
    <worldbody>
      <geom class="ghost" type="cylinder" size=".03 .035" pos="${DRIVER} 0 .035" material="graphite"/>
      <geom class="ghost" type="cylinder" size=".05 .04" pos="${WHEEL} 0 .04" material="graphite"/>
      <body name="driver" pos="${DRIVER} 0 ${Z}">
        <joint name="driver" axis="0 0 1" armature=".02"/>
        <geom class="ghost" type="mesh" mesh="disc" mass=".3" material="brass"/>
        <geom class="ghost" type="cylinder" size=".02 .02" mass=".05" material="graphite"/>
        <geom class="ghost" type="box" size="${CRANK / 2 + 0.01} .018 .006" pos="${CRANK / 2} 0 -.024" mass=".1" material="brass"/>
        <geom type="capsule" size="${PIN}" fromto="${CRANK} 0 -.024 ${CRANK} 0 .012" mass=".05" material="graphite" contype="2" conaffinity="0" condim="1" solref=".004 1"/>
        ${rim(disc, 0.004, 'contype="4" conaffinity="0" condim="1" solref=".004 1"', false)}
      </body>
      <body name="wheel" pos="${WHEEL} 0 ${Z}">
        <joint name="wheel" axis="0 0 1" armature=".003" damping=".004" frictionloss=".02"/>
        <geom class="ghost" type="cylinder" size=".19 .0115" mass=".3" material="sky"/>
        <geom class="ghost" type="cylinder" size=".025 .02" mass=".05" material="graphite"/>
        ${each((i) => `<geom class="ghost" type="mesh" mesh="lobe" euler="0 0 ${i * 60}" mass=".06" material="sky"/>`)}
        ${each((i) => [-1, 1].map((side) => {
          const [ux, uy] = polar(1, 30 + 60 * i), off = side * (SLOT + BUMPER);
          return `<geom type="capsule" group="3" size="${BUMPER}" mass="0" contype="0" conaffinity="2" condim="1"
            fromto="${ux * 0.185 - uy * off} ${uy * 0.185 + ux * off} 0 ${ux * (R - BUMPER) - uy * off} ${uy * (R - BUMPER) + ux * off} 0"/>`;
        }).join(''))}
        ${each((i) => [58, 44, 30, 16, -16, -30, -44, -58].map((deg) => {
          // On the hollow arc, which has the driver's axle as its middle.
          const [x, y] = polar(LOCK + LOOSE + BUMPER, 180 + deg), far = Math.hypot(C + x, y), at = Math.atan2(y, C + x) / DEG;
          const [px, py] = polar(far, at + 60 * i);
          return `<geom type="capsule" group="3" size="${BUMPER}" mass="0" contype="0" conaffinity="4" condim="1" fromto="${px} ${py} -.006 ${px} ${py} .006"/>`;
        }).join(''))}
        ${each((i) => `<body name="cup${i}" pos="${polar(RING, 60 * i).join(' ')} ${CUP_Z - Z}" euler="0 0 ${60 * i}">
          <geom name="base${i}" class="cup" type="cylinder" size="${CUP + 0.004} .006" material="stone"/>
          ${Array.from({ length: 10 }, (_, k) => `<geom name="wall${i}_${k}" class="cup" type="box" size=".004 ${CUP * 0.335} .024" pos="${polar(CUP, 36 * k).join(' ')} .024" euler="0 0 ${36 * k}" material="stone"/>`).join('')}
        </body>`)}
      </body>
      <body name="robot" pos="${WHEEL + RING} .13 .33">
        <geom class="ghost" type="box" size=".05 .035 .045" material="shell"/>
        <geom class="ghost" type="capsule" size=".014" fromto="0 .03 -.33 0 .03 0" material="steel"/>
        <geom class="ghost" type="box" size=".012 .05 .008" pos="0 -.08 -.02" material="graphite"/>
        <geom class="ghost" type="cylinder" size=".026 .03" pos="0 -.13 .02" material="glass"/>
      </body>
      ${each((i) => `<body name="ball${i}" pos="${WHEEL + RING} 0 ${TUBE + 0.045 * i}"><freejoint/>
        <geom type="sphere" size="${BALL}" mass=".02" material="rose" friction=".6" solref=".006 1"/></body>`)}
    </worldbody>
    <actuator><velocity name="motor" joint="driver" kv="6"/></actuator>`),

  start({ sim, controls, viz, hud, tell, fail, sfx }) {
    const driver = sim.joint('driver'), wheel = sim.joint('wheel'), motor = sim.actuator('motor');
    const cups = Array.from({ length: N }, (_, i) => sim.body(`cup${i}`)), balls = cups.map((_, i) => sim.body(`ball${i}`));
    const full = cups.map(() => false), seat = v(WHEEL + RING, 0, TUBE), over = v(WHEEL + RING, -0.02, 0.24);
    const face = viz.face(sim.body('robot'), v(0, -0.036, 0.004), 0.038);
    const turning = viz.twist('velocity', { full: 6, radius: 0.09 }), axis = v(0, 0, 0), hub = v(DRIVER, 0, Z + 0.03);
    const plot = hud.plot({ label: 'Turns per second', min: 0, max: 1, seconds: 6, lines: [{ label: 'Motor', color: 'velocity' }, { label: 'Wheel', color: 'signal' }] });
    driver.pos = Math.PI;
    let round = 0, dropped = 0, landed = 0, fall = 0;
    let rested = 0, waited = 0; // seconds since the wheel stopped; the same, added up over all drops
    const wants = (i: number) => !full[i] && (ROUNDS[round].cups as readonly number[]).includes(i);
    const paint = () => {
      for (let i = 0; i < N; i++) {
        const color = wants(i) ? QUANTITY.goal : full[i] ? 0xe8b4b8 : 0x8d93a3;
        viz.tint(`base${i}`, color);
        for (let k = 0; k < 10; k++) viz.tint(`wall${i}_${k}`, color, wants(i) ? 0.25 : 0);
      }
    };
    paint();
    /** The cup under the tube, if it is green. */
    const ready = () => cups.some((cup, i) => wants(i) && Math.hypot(cup.pos.x - seat.x, cup.pos.y) < 0.01);
    return {
      landed: () => landed, still: () => Math.abs(wheel.vel) < 0.05, ready,
      step(dt) {
        const goal = ROUNDS[round].speed * 2 * Math.PI;
        motor.ctrl += Math.min(3 * dt, Math.max(-3 * dt, goal - motor.ctrl));
        plot.push(driver.vel / 2 / Math.PI, Math.abs(wheel.vel) / 2 / Math.PI);

        const flying = dropped > landed;
        rested = Math.abs(wheel.vel) < 0.05 ? rested + dt : 0;
        controls.drop.enabled = !flying && dropped < N;
        if (controls.drop.value && !flying && dropped < N) {
          dropped++;
          waited += rested;
          fall = 0;
          sfx('pop');
        }
        for (let i = dropped; i < N; i++) {
          seat.z = TUBE + 0.045 * (i - dropped);
          balls[i].place(seat);
        }
        if (!flying || (fall += dt) < MISSED) return;
        const at = balls[landed].pos;
        let cup = -1;
        for (let i = 0; i < N; i++) if (Math.hypot(cups[i].pos.x - at.x, cups[i].pos.y - at.y) < CUP && at.z > CUP_Z) cup = i;
        if (cup < 0) return fail('The wheel was moving, so the ball missed. Drop it while the wheel rests.');
        if (!wants(cup)) return fail(full[cup] ? 'That cup had a ball already.' : 'That cup is not green. Wait for the next step.');
        full[cup] = true;
        landed++;
        viz.pop('In!', over, 'goal');
        sfx('ding');
        if (landed === ROUNDS[0].cups.length) {
          round = 1;
          tell('Three more green cups. Now the motor runs faster!');
        }
        paint();
      },
      progress: () => landed / N,
      live(n) {
        n.t_turn = 1 / ROUNDS[round].speed;
        n.t_wait = (2 / 3) * n.t_turn; // six slots: the pin is out of them for 240 of 360 degrees
        n.turning = rested === 0 ? 1 : 0;
        n.after = dropped > 0 ? waited / dropped : 0;
      },
      frame() {
        axis.z = driver.vel;
        turning.set(hub, axis);
        face.mood = landed === N ? 'happy' : dropped > landed ? 'worried' : 'calm';
      },
    };
  },

  *solution(s) {
    s.say('The pin turns the wheel one step, then the round disc locks it.');
    yield s.wait(3);
    for (let i = 0; i < N; i++) {
      if (i === 1) s.say('It rests for two thirds of every turn: time to drop.');
      if (i === 3) s.say('Faster: drop as soon as the wheel stops.');
      yield s.until(() => !s.run.still());
      yield s.until(() => s.run.still() && s.run.ready());
      yield s.tap('drop');
      yield s.until(() => s.run.landed() > i);
    }
    yield s.wait(0.5);
  },
});
