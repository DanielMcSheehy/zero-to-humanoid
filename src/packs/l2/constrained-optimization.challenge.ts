import { Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';

const G = 9.81, RAD = Math.PI / 180;
const MUZZLE = v(-0.78, 0, 0.16); // where the balls leave
const BALL = 0.024, FAST = 3.7; // m, m/s
const BAR = 0.014; // m, radius of the red bars
/** The red bars, part by part: how high they hang (their middle), and how far they drift up and down meanwhile. */
const PARTS = [{ bar: 0.68, drift: 0 }, { bar: 0.33, drift: 0.02 }, { bar: 0.47, drift: 0.03 }, { bar: 0.3, drift: 0.015 }, { bar: 0.7, drift: 0 }] as const;
const NEED = 10; // balls in the green for each part
const ENOUGH = 0.91; // share of the longest allowed distance that counts
const FALL = 0.22, EVERY = 0.2, BALLS = 9; // m/s of the bars, seconds between two balls, balls in the stream
const STEEP = 75, FLAT = 5; // degrees

/** Where a throw lands (m from the muzzle), and how high its middle gets above the floor. */
const flight = (deg: number, out: { far: number; top: number }) => {
  const vx = FAST * Math.cos(deg * RAD), vz = FAST * Math.sin(deg * RAD), drop = MUZZLE.z - BALL;
  out.far = (vx * (vz + Math.sqrt(vz * vz + 2 * G * drop))) / G;
  out.top = MUZZLE.z + (vz * vz) / (2 * G);
  return out;
};
/** The angle that goes furthest without any bars: a little below 45, because the balls start above the floor. */
const FREE = Math.atan(FAST / Math.sqrt(FAST ** 2 + 2 * G * (MUZZLE.z - BALL))) / RAD;
/** Steepest angle that stays below bars at this height. */
const steepest = (bar: number) => Math.asin(Math.min(1, Math.sqrt(2 * G * Math.max(0, bar - BAR - BALL - MUZZLE.z)) / FAST)) / RAD;

export default defineChallenge({
  hook: 'A stream of balls, and red bars that come down on it.',
  goal: 'Keep the stream in the green, as far out as the bars allow. Never touch them!',
  why: 'A robot plans like this: the fastest step or longest reach that still respects its motors, joints and walls.',
  hints: ['Bars coming down? Tilt down with them, but no more than you must: flat throws fall short.', 'Bars going up? Follow them up again. The green goes out with them.', 'Bars far up are not in the way. Then the best throw is a little below 45°, not steeper.'],
  simplified: 'The launcher sets the speed of each ball directly. The flight is simulated.',
  camera: { from: [0, -2.4, 0.95], look: [0, 0, 0.32] },
  mat: { size: [1.9, 0.7] },
  controls: {
    angle: { type: 'slider', label: 'Tilt the launcher', min: FLAT, max: STEEP, value: 70, step: 1, unit: '°', keys: ['ArrowDown', 'ArrowUp'] },
  },
  mjcf: bench(`<worldbody>
    <body name="ceiling" mocap="true" pos="0 0 ${PARTS[0].bar}">
      ${[-0.7, -0.5, -0.3, -0.1, 0.1, 0.3].map((x) => `<geom type="capsule" size="${BAR}" fromto="${x} -.14 0 ${x} .14 0" rgba="${[0xd8, 0x1f, 0x45].map((c) => (c / 255).toFixed(3)).join(' ')} 1"/>`).join('')}
      <geom type="box" size=".53 .006 .006" pos="-.2 .146 0" material="graphite"/><geom type="box" size=".53 .006 .006" pos="-.2 -.146 0" material="graphite"/>
    </body>
    ${[-0.54, 0.34].map((x) => `<geom type="cylinder" size=".009 .38" pos="${x} .16 .38" material="graphite"/>`).join('')}
    <body name="robot" pos="${MUZZLE.x} 0 0">
      <geom type="box" size=".07 .06 .035" pos="-.03 0 .035" material="shell" contype="0" conaffinity="0"/>
      <geom type="box" size=".02 .02 .05" pos="0 .05 .11" material="mint" contype="0" conaffinity="0"/>
      <body name="barrel" pos="0 0 ${MUZZLE.z}"><joint name="aim" axis="0 -1 0" range="0 90" damping=".5" armature=".02"/>
        <geom type="cylinder" size=".034 .05" pos="-.055 0 0" euler="0 90 0" mass=".1" material="player" contype="0" conaffinity="0"/>
        <geom type="cylinder" size=".018 .036" pos="0 .05 0" euler="90 0 0" mass=".1" material="graphite" contype="0" conaffinity="0"/></body>
    </body>
    ${Array.from({ length: BALLS }, (_, i) => `<body name="ball_${i}" pos="${0.2 * i} -6 ${BALL}"><freejoint/><geom type="sphere" size="${BALL}" mass=".05" condim="1" contype="2" conaffinity="1" material="brass"/></body>`).join('')}
  </worldbody><actuator><position name="aim" joint="aim" kp="30" kv="3"/></actuator>`),

  start({ sim, viz, hud, controls, tell, sfx }) {
    const balls = Array.from({ length: BALLS }, (_, i) => sim.body(`ball_${i}`)), ceiling = sim.body('ceiling'), aim = sim.actuator('aim'), barrel = sim.joint('aim');
    const face = viz.face(sim.body('robot'), v(-0.03, -0.063, 0.038), 0.035);
    const strip = viz.zone('box', v(0.1, 0.16, 0.02), v(0, 0, 0.02)), limit = viz.label('', 'danger'), green = viz.label('', 'goal');
    const high = hud.gauge({ label: 'Top of this throw', unit: 'm', min: 0, max: 0.9, digits: 2, color: 'signal' });
    const roof = new Vector3(0, 0, PARTS[0].bar), at = new Vector3(), throwing = { far: 0, top: 0 };
    const flying = balls.map(() => false), age = balls.map(() => 0), touched = balls.map(() => false);
    const tilt = balls.map(() => 0), room = balls.map(() => 0); // of each throw: degrees, and metres that its top stayed below the bars
    const angles = PARTS.map(() => 0); // of the last good ball in each part, for the lesson
    let part = 0, hits = 0, wait = 1, next = 0, clock = 0, sore = 0, under = 0, from = 0, told = 0, moving = false;

    const bar = () => roof.z;
    return {
      /** The best allowed angle right now, for the solution. */
      best: () => Math.min(FREE, steepest(bar())),
      step(dt) {
        clock += dt;
        sore = Math.max(0, sore - dt);
        told -= dt;
        const over = part === PARTS.length, { bar: middle, drift } = PARTS[Math.min(part, PARTS.length - 1)];
        const wish = middle + drift * Math.sin(1.1 * clock);
        moving = Math.abs(wish - roof.z) > 0.04;
        roof.z += Math.max(-FALL * dt, Math.min(FALL * dt, wish - roof.z));
        ceiling.place(roof);
        aim.ctrl = controls.angle.value * RAD;
        from = ENOUGH * flight(Math.min(FREE, steepest(bar())), throwing).far;
        strip.pos.x = MUZZLE.x + from + 0.1;

        if (!over && (wait -= dt) <= 0) {
          wait += EVERY;
          const ball = balls[next], a = barrel.pos;
          ball.place(at.copy(MUZZLE as Vector3));
          ball.push(at.set(Math.cos(a), 0, Math.sin(a)).multiplyScalar((ball.mass * FAST) / dt));
          flying[next] = true;
          age[next] = 0;
          touched[next] = false;
          tilt[next] = a / RAD;
          room[next] = bar() - BAR - BALL - flight(tilt[next], throwing).top;
          next = (next + 1) % BALLS;
          sfx('tap', 0.2);
        }
        for (let i = 0; i < BALLS; i++) {
          if (!flying[i] || (age[i] += dt) < 0.05) continue; // a placed ball reads its new place only after a step
          const { pos } = balls[i];
          if (!touched[i] && (sim.touching(balls[i], ceiling) || (pos.z > roof.z && pos.x < 0.35))) {
            touched[i] = true;
            if (room[i] > 0) continue; // it was thrown low enough, then the bars came down on it: not the player's mistake
            sore = 0.5;
            hits = Math.max(0, hits - 1);
            sfx('fail', 0.25);
            if (told <= 0) {
              told = 6;
              tell('The stream touches the bars. Tilt it down until it just slips below.');
            }
          }
          if (pos.z > BALL + 0.004 && pos.x < 1.2) continue;
          const far = pos.x - MUZZLE.x, good = !touched[i] && far >= from && !over;
          viz.puff(pos, undefined, { count: good ? 3 : 1, size: 0.015 });
          flying[i] = false;
          balls[i].place(at.set(0.2 * i, -6, BALL));
          if (!good) {
            if (!touched[i] && !over && told <= 0 && !moving) {
              told = 6;
              tell(controls.angle.value > FREE + 3 ? 'Too steep: it goes up instead of out.' : 'Too flat: there is still room below the bars.');
            }
            continue;
          }
          hits++;
          sfx('pop', 0.35);
          angles[part] = tilt[i];
          if (part === 3) under = Math.max(0, room[i]);
          if (hits < NEED) continue;
          hits = 0;
          viz.pop('Full!', at.set(strip.pos.x, 0, 0.2), 'goal');
          sfx('ding');
          if (++part < PARTS.length) tell(PARTS[part].bar < PARTS[part - 1].bar ? 'The bars come down. Stay just below them.' : 'The bars go up. Is there more to gain?');
        }
      },
      progress: () => (part + Math.min(1, hits / NEED)) / PARTS.length,
      live(n) {
        n.h = flight(controls.angle.value, throwing).top + BALL; // the upper edge of the balls
        n.c = bar() - BAR; // the lower edge of the bars
        n.first = angles[0];
        n.last = angles[3];
        n.under = under;
      },
      frame() {
        high.set(flight(controls.angle.value, throwing).top + BALL);
        limit.number(bar() - BAR, 'm', 2).at(at.set(0.44, -0.14, roof.z));
        green.visible = part < PARTS.length;
        green.text = `${hits} of ${NEED}`;
        green.at(at.copy(strip.pos), 0.09);
        strip.fill = hits / NEED;
        face.mood = part === PARTS.length ? 'happy' : sore > 0 ? 'dizzy' : hits > 0 ? 'happy' : 'calm';
      },
    };
  },

  *solution(s) {
    s.say('The bars are far up, not in the way: the best throw of all, 42 degrees.');
    let part = 0;
    const says = ['', 'They come down: tilt down with them, and stay just below.', 'More room again: follow them up.', 'Low bars. As steep as still fits.', 'Far up once more: back to 42, and no steeper.'];
    while (s.run.progress() < 1) {
      const now = Math.min(4, Math.floor(s.run.progress() * 5 + 1e-9));
      if (now > part) s.say(says[(part = now)]);
      yield s.set('angle', Math.floor(s.run.best() - 0.8), 0.1);
    }
  },
});
