import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial, SphereGeometry, Vector3 } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';

const G = 9.81, RAD = Math.PI / 180;
const MUZZLE = v(-0.78, 0, 0.16); // where the ball leaves
const BALL = 0.024, FAST = 3.7, SLOW = 2; // m, m/s
const BAR = 0.014; // m, radius of the red bars
/** Height of the lowest red bar for each round (its middle), and the share of the best distance that counts. */
const ROUNDS = [{ bar: 0.62, enough: 0.97 }, { bar: 0.37, enough: 0.965 }] as const;
const STEEP = 80, FLAT = 5; // degrees
const MAP = { x: 0.05, y: 0.42, z: 0.9, w: 0.42, h: 0.17 }; // the map on the wall: middle and half sizes
const COLS = 60, ROWS = 24;

/** Where a throw lands (m from the muzzle), and how high it gets above the floor. */
const flight = (deg: number, speed: number, out: { far: number; top: number }) => {
  const vx = speed * Math.cos(deg * RAD), vz = speed * Math.sin(deg * RAD), drop = MUZZLE.z - BALL;
  out.far = (vx * (vz + Math.sqrt(vz * vz + 2 * G * drop))) / G;
  out.top = MUZZLE.z + (vz * vz) / (2 * G);
  return out;
};
const allowed = (top: number, bar: number) => top < bar - BAR - BALL;

export default defineChallenge({
  hook: 'Throw as far as you can. But never touch the red bars.',
  goal: 'Land in the green strip, once under each ceiling. It starts near the best throw.',
  why: 'A robot plans like this: the fastest step or longest reach that still respects its motors, joints and walls.',
  hints: ['Each throw uncovers part of the board: green is far, red is forbidden.', 'With room above, about 42 degrees is best. Speed is best at its own limit.', 'Under the low ceiling the best throw nearly brushes the bars: full speed, 29 degrees.'],
  simplified: 'The launcher sets the speed of the ball directly, and the board uses a formula without air drag. The flight is simulated.',
  camera: { from: [0, -2.4, 0.95], look: [0, 0, 0.32] },
  mat: { size: [1.9, 0.7] },
  controls: {
    angle: { type: 'slider', label: 'Angle', min: FLAT, max: STEEP, value: 60, step: 1, unit: '°', keys: ['ArrowDown', 'ArrowUp'] },
    speed: { type: 'slider', label: 'Speed', min: SLOW, max: FAST, value: 3, step: 0.05, unit: 'm/s', keys: ['ArrowLeft', 'ArrowRight'] },
    launch: { type: 'tap', label: 'Throw', key: 'Space' },
  },
  mjcf: bench(`<worldbody>
    <body name="ceiling" mocap="true" pos="0 0 ${ROUNDS[0].bar}">
      ${[-0.7, -0.5, -0.3, -0.1, 0.1, 0.3].map((x) => `<geom type="capsule" size="${BAR}" fromto="${x} -.14 0 ${x} .14 0" rgba="${[0xd8, 0x1f, 0x45].map((c) => (c / 255).toFixed(3)).join(' ')} 1"/>`).join('')}
      <geom type="box" size=".53 .006 .006" pos="-.2 .146 0" material="graphite"/><geom type="box" size=".53 .006 .006" pos="-.2 -.146 0" material="graphite"/>
    </body>
    ${[-0.54, 0.34].map((x) => `<geom type="cylinder" size=".009 .33" pos="${x} .16 .33" material="graphite"/>`).join('')}
    <body name="robot" pos="${MUZZLE.x} 0 0">
      <geom type="box" size=".07 .06 .035" pos="-.03 0 .035" material="shell" contype="0" conaffinity="0"/>
      <geom type="box" size=".02 .02 .05" pos="0 .05 .11" material="mint" contype="0" conaffinity="0"/>
      <body name="barrel" pos="0 0 ${MUZZLE.z}"><joint name="aim" axis="0 -1 0" range="0 90" damping=".5" armature=".02"/>
        <geom type="cylinder" size=".034 .05" pos="-.055 0 0" euler="0 90 0" mass=".1" material="sky" contype="0" conaffinity="0"/>
        <geom type="cylinder" size=".018 .036" pos="0 .05 0" euler="90 0 0" mass=".1" material="graphite" contype="0" conaffinity="0"/></body>
    </body>
    <body name="ball" pos="${MUZZLE.x} 0 ${MUZZLE.z}"><freejoint/><geom name="ball" type="sphere" size="${BALL}" mass=".05" condim="4" friction=".8 .01 .002" material="brass"/></body>
  </worldbody><actuator><position name="aim" joint="aim" kp="30" kv="3"/></actuator>`),
  start({ sim, viz, hud, controls, tell, sfx }) {
    const ball = sim.body('ball'), ceiling = sim.body('ceiling'), aim = sim.actuator('aim'), barrel = sim.joint('aim'), floor = sim.geom('floor');
    const face = viz.face(sim.body('robot'), v(-0.03, -0.063, 0.038), 0.035);
    const strip = viz.zone('box', v(0.1, 0.16, 0.02), v(0, 0, 0.02)), trail = viz.trail('velocity', { beads: 60, every: 0.02, size: 0.007 }), push = viz.arrow('velocity', { scale: 0.06, unit: 'm/s', digits: 2 });
    const best = hud.gauge({ label: 'Longest allowed throw', unit: 'm', min: 0, max: 1.6, digits: 2, color: 'goal' });
    const roof = new Vector3(0, 0, ROUNDS[0].bar), muzzle = new Vector3(MUZZLE.x, 0, MUZZLE.z), dir = new Vector3(), at = new Vector3();
    const throwing = { far: 0, top: 0 };

    // The map: one corner of the grid per pair of settings, coloured by how far that throw goes.
    const count = (COLS + 1) * (ROWS + 1), shades = new Float32Array(3 * count), seen = new Uint8Array(count), place: number[] = [], index: number[] = [];
    for (let r = 0; r <= ROWS; r++) {
      for (let c = 0; c <= COLS; c++) {
        place.push(MAP.x + (2 * c / COLS - 1) * MAP.w, MAP.y, MAP.z + (2 * r / ROWS - 1) * MAP.h);
        if (r === ROWS || c === COLS) continue;
        const i = r * (COLS + 1) + c;
        index.push(i, i + 1, i + COLS + 1, i + 1, i + COLS + 2, i + COLS + 1);
      }
    }
    const geometry = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(place, 3)).setAttribute('color', new Float32BufferAttribute(shades, 3)).setIndex(index);
    viz.add(new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })));
    const shade = new Color(), far = new Color(QUANTITY.goal), near = new Color(0xffffff), no = new Color(QUANTITY.danger), fog = new Color(0xb9bfd0);
    const paint = () => {
      const { bar } = ROUNDS[Math.min(round, 1)], color = geometry.attributes.color;
      for (let r = 0; r <= ROWS; r++) {
        for (let c = 0; c <= COLS; c++) {
          const i = r * (COLS + 1) + c;
          flight(FLAT + ((STEEP - FLAT) * c) / COLS, SLOW + ((FAST - SLOW) * r) / ROWS, throwing);
          if (!seen[i]) shade.copy(fog);
          else if (!allowed(throwing.top, bar)) shade.copy(no);
          else shade.copy(near).lerp(far, Math.floor(10 * Math.max(0, throwing.far / 1.55)) / 9);
          color.setXYZ(i, shade.r, shade.g, shade.b);
        }
      }
      color.needsUpdate = true;
    };
    /** Uncovers the map around one throw. */
    const uncover = (deg: number, speed: number) => {
      const c0 = ((deg - FLAT) / (STEEP - FLAT)) * COLS, r0 = ((speed - SLOW) / (FAST - SLOW)) * ROWS;
      for (let r = 0; r <= ROWS; r++) for (let c = 0; c <= COLS; c++) if (Math.hypot(c - c0, r - r0) < 9) seen[r * (COLS + 1) + c] = 1;
      paint();
    };
    const dot = viz.add(new Mesh(new SphereGeometry(0.017, 20, 14), new MeshBasicMaterial({ color: QUANTITY.player })));
    const onMap = (deg: number, speed: number, out: Vector3) => out.set(MAP.x + ((2 * (deg - FLAT)) / (STEEP - FLAT) - 1) * MAP.w, MAP.y - 0.02, MAP.z + ((2 * (speed - SLOW)) / (FAST - SLOW) - 1) * MAP.h);
    viz.label('Angle →').at(at.set(MAP.x, MAP.y, MAP.z - MAP.h - 0.05));
    viz.label('Speed ↑').at(at.set(MAP.x - MAP.w - 0.06, MAP.y, MAP.z + MAP.h + 0.05));

    const won = [0, 0]; // angles that worked, for the lesson
    let round = 0, state: 'aim' | 'fly' | 'landed' = 'aim', clock = 0, fault = false, record = 0, from = 0, thrown = 0, peak = 0, under = 0;
    /** The best allowed throw of this round, found by trying all settings. */
    const target = () => {
      const { bar, enough } = ROUNDS[round];
      let top = 0;
      for (let a = FLAT; a <= STEEP; a += 0.25) {
        flight(a, FAST, throwing);
        if (allowed(throwing.top, bar)) top = Math.max(top, throwing.far);
      }
      from = enough * top;
      strip.pos.x = MUZZLE.x + from + 0.1;
      record = 0;
      seen.fill(0);
      paint();
    };
    target();

    return {
      round: () => round,
      ready: () => state === 'aim' && Math.abs(roof.z - ROUNDS[Math.min(round, 1)].bar) < 1e-4,
      step(dt) {
        clock += dt;
        const { bar } = ROUNDS[Math.min(round, 1)], angle = controls.angle.value * RAD;
        roof.z += Math.max(-0.4 * dt, Math.min(0.4 * dt, bar - roof.z));
        ceiling.place(roof);
        aim.ctrl = angle;
        if (state === 'aim') {
          ball.place(muzzle);
          if (round === 2 || !controls.launch.value || Math.abs(bar - roof.z) > 1e-4) return;
          const { qvel } = sim.data, k = sim.model.jnt_dofadr[sim.model.body_jntadr[ball.id]], speed = controls.speed.value;
          qvel[k] = speed * Math.cos(angle);
          qvel[k + 2] = speed * Math.sin(angle);
          thrown = controls.angle.value;
          peak = 0;
          state = 'fly';
          clock = 0;
          fault = false;
          trail.clear();
          sfx('whoosh');
          uncover(controls.angle.value, speed);
          return;
        }
        const { pos } = ball;
        if (state === 'fly') {
          trail.add(pos, dt);
          peak = Math.max(peak, pos.z);
          if (!fault && (pos.z > roof.z || sim.touching(ball, ceiling))) { // over the bars is no way round them
            fault = true;
            sfx('fail', 0.4);
            viz.pop('Not allowed', pos, 'danger');
          }
          if (!sim.touching(ball, floor) && clock < 2) return;
          state = 'landed';
          clock = 0;
          sfx('thud');
          const far = pos.x - MUZZLE.x;
          if (fault) return tell('It must stay below the red bars. That throw does not count.');
          record = Math.max(record, far);
          viz.pop(`${far.toFixed(2)} m`, pos, far >= from ? 'goal' : 'signal');
          if (far < from) return;
          won[round] = thrown;
          under = bar - BAR - BALL - peak;
          round++;
          sfx('ding');
          if (round < 2) {
            tell('Best throw found! Now the ceiling comes down.');
            target();
          } else {
            seen.fill(1);
            paint();
          }
        } else if (clock > 0.5 && round < 2) state = 'aim';
      },
      live(n) {
        flight(controls.angle.value, controls.speed.value, throwing);
        n.h = throwing.top + BALL; // the upper edge of the ball
        n.c = ROUNDS[Math.min(round, 1)].bar - BAR; // the lower edge of the bars
        n.first = won[0];
        n.last = won[1];
        n.under = under;
      },
      progress: () => round / 2,
      frame() {
        const angle = barrel.pos;
        dir.set(Math.cos(angle), 0, Math.sin(angle)).multiplyScalar(controls.speed.value);
        if (state === 'aim') push.set(muzzle, dir);
        else push.hide();
        onMap(controls.angle.value, controls.speed.value, dot.position);
        best.set(record);
        face.mood = round === 2 ? 'happy' : fault && state !== 'aim' ? 'dizzy' : 'calm';
      },
    };
  },
  *solution(s) {
    const shoot = function* (angle: number, speed: number) {
      yield s.all(s.set('angle', angle, 0.8), s.set('speed', speed, 0.8));
      yield s.until(() => s.run.ready());
      yield s.wait(0.4);
      yield s.tap('launch');
      yield s.wait(0.2);
      yield s.until(() => s.run.ready() || s.run.round() === 2);
      yield s.wait(0.4);
    };
    s.say('A first try, to learn something about the map.');
    yield* shoot(60, 3.2);
    s.say('Faster is farther, and a flatter angle too. Full speed, 42 degrees.');
    yield* shoot(42, FAST);
    s.say('Under a low ceiling: forbidden.');
    yield* shoot(42, FAST);
    s.say('Slower fits below, but it falls short.');
    yield* shoot(42, 2.6);
    s.say('Full speed, and just flat enough to slip below the bars.');
    yield* shoot(29, FAST);
  },
});
