import { Mesh, MeshBasicMaterial, RingGeometry, Vector3 } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { Dots } from './l2-estimate-parts.ts';

const COUNT = 1000; // guesses
const HALF_X = 0.85, HALF_Y = 0.5; // the lawn
const EVERY = 0.2; // seconds between two readings
const NOISE = 0.03, DOUBT = 0.045; // spread of the sensor, and the slightly larger one the filter assumes
const REACH = 0.12, SMALL = 0.12, TRIES = 3; // m: how far a dig reaches, and the cloud that is small enough
/** Where each mole hides, how fast it digs, and how far the guesses spread per reading to keep up with it. */
const MOLES = [{ x: 0.52, y: 0.27, speed: 0, blur: 0.006 }, { x: -0.55, y: -0.24, speed: 0.07, blur: 0.02 }] as const;
const STONES = [[0.02, -0.02, 0.06], [0.36, -0.36, 0.05], [-0.7, 0.32, 0.045]] as const;

export default defineChallenge({
  hook: 'Two moles hide under the lawn. You only hear how far away.',
  goal: 'Find each mole with the cloud of guesses, drive there and dig.',
  why: 'Robots track people and lost objects like this: guess often, keep the guesses that fit the sensor.',
  hints: ['Every dot is a guess. A reading keeps the dots on its ring.', 'Two clouds left? Turn: from a new side only one of them still fits.', 'Dig in the middle of the last small cloud. The second mole keeps moving.'],
  simplified: 'The sensor is a true distance plus a random error. The mole under the lawn is a moving point until you dig it out.',
  camera: { from: [0, -1.55, 1.55], look: [0, -0.02, 0] },
  mat: { size: [1.8, 1.1] },
  controls: { drive: { type: 'pad', label: 'Drive', keys: 'arrows' }, dig: { type: 'tap', label: 'Dig', key: 'Space' } },
  mjcf: bench(`<worldbody>
    ${[-1, 1].map((s) => `<geom type="box" size="${HALF_X + 0.03} .012 .03" pos="0 ${s * (HALF_Y + 0.012)} .03" material="wood"/><geom type="box" size=".012 ${HALF_Y} .03" pos="${s * (HALF_X + 0.018)} 0 .03" material="wood"/>`).join('')}
    ${STONES.map(([x, y, r]) => `<geom type="ellipsoid" size="${r} ${r * 0.85} ${r * 0.8}" pos="${x} ${y} .01" material="stone"/>`).join('')}
    <body name="rover" pos="-.55 -.3 .05"><joint name="x" type="slide" axis="1 0 0"/><joint name="y" type="slide" axis="0 1 0"/>
      <geom type="cylinder" size=".055 .02" pos="0 0 -.015" mass="1.2" material="graphite" friction="0" condim="1"/><geom type="cylinder" size=".045 .025" pos="0 0 .03" mass=".5" material="shell"/>
      <geom type="capsule" size=".004" fromto="0 0 .05 0 0 .1" mass=".01" material="steel"/><geom name="lamp" type="sphere" size=".012" pos="0 0 .105" mass=".01" material="glass"/></body>
    ${MOLES.map((_, i) => `<body name="mole_${i}" pos="${i} -6 .04"><joint type="free" damping=".001"/><geom type="ellipsoid" size=".042 .036 .046" mass=".1" material="graphite"/>
      <geom type="sphere" size=".012" pos="0 -.036 .0" mass=".002" material="rose"/></body>`).join('')}
  </worldbody>
  <actuator><velocity name="x" joint="x" kv="14"/><velocity name="y" joint="y" kv="14"/></actuator>`),

  start({ sim, controls, viz, hud, rng, tell, fail, sfx }) {
    const rover = sim.body('rover'), motorX = sim.actuator('x'), motorY = sim.actuator('y'), bodies = MOLES.map((_, i) => sim.body(`mole_${i}`));
    const face = viz.face(rover, v(0, -0.046, 0.03), 0.034), moleFaces = bodies.map((b) => viz.face(b, v(0, -0.034, 0.022), 0.022));
    const dots = viz.add(new Dots(COUNT, 0.0065, 'signal', { flat: true, opacity: 0.75 }));
    const ring = viz.add(new Mesh(new RingGeometry(0.991, 1.009, 96), new MeshBasicMaterial({ color: QUANTITY.player, transparent: true, opacity: 0.9, depthWrite: false })));
    const size = hud.gauge({ label: 'Size of the cloud', unit: 'cm', min: 0, max: 60, color: 'signal', goal: [0, SMALL * 100] });
    const distance = hud.gauge({ label: 'Sensor: distance', unit: 'cm', min: 0, max: 180, color: 'signal' });
    const tries = viz.label('', 'player');
    // Guesses (px, py), their weights, and room for the next generation.
    const px = new Float64Array(COUNT), py = new Float64Array(COUNT), weight = new Float64Array(COUNT), nx = new Float64Array(COUNT), ny = new Float64Array(COUNT);
    const at = new Vector3(), mole = { x: 0, y: 0, way: 0 }, middle = { x: 0, y: 0 };
    const sizes = [0, 0]; // of the clouds in which the moles were found, for the lesson
    let missed = 0; // how badly a guess in the middle of the cloud fits the last reading
    let turn = 0, wait = 0.6, left = TRIES, rest = 0, reading = 0, spread = 1, up = 0, lamp = 0;

    const scatter = () => {
      for (let i = 0; i < COUNT; i++) {
        px[i] = rng.range(-HALF_X, HALF_X);
        py[i] = rng.range(-HALF_Y, HALF_Y);
      }
      ({ x: mole.x, y: mole.y } = MOLES[turn]);
      mole.way = 0.4;
      spread = 1;
      wait = 1;
    };
    scatter();

    /** One round of the filter: move every guess a little, weigh it with the reading, then draw the next generation. */
    const update = () => {
      const { x, y } = rover.pos, { blur } = MOLES[turn];
      reading = Math.max(0, Math.hypot(mole.x - x, mole.y - y) + rng.gauss(0, NOISE));
      let total = 0;
      for (let i = 0; i < COUNT; i++) {
        px[i] += rng.gauss(0, blur);
        py[i] += rng.gauss(0, blur);
        const off = (Math.hypot(px[i] - x, py[i] - y) - reading) / DOUBT, inside = Math.abs(px[i]) < HALF_X && Math.abs(py[i]) < HALF_Y;
        total += weight[i] = inside ? Math.exp(-0.5 * off * off) + 1e-9 : 1e-12;
      }
      // Even strides through the weights: heavy guesses are copied, light ones die out.
      const stride = total / COUNT;
      let sum = weight[0], from = 0, mark = rng.next() * stride;
      middle.x = middle.y = 0;
      for (let i = 0; i < COUNT; i++, mark += stride) {
        while (sum < mark && from < COUNT - 1) sum += weight[++from];
        middle.x += (nx[i] = px[from]) / COUNT;
        middle.y += (ny[i] = py[from]) / COUNT;
      }
      px.set(nx);
      py.set(ny);
      missed = Math.abs(Math.hypot(middle.x - x, middle.y - y) - reading);
      let squares = 0;
      for (let i = 0; i < COUNT; i++) squares += (px[i] - middle.x) ** 2 + (py[i] - middle.y) ** 2;
      spread = Math.sqrt(squares / COUNT);
      lamp = 0.08;
    };

    return {
      turn: () => turn,
      middle,
      spread: () => spread,
      step(dt) {
        const { x: right, y: ahead } = controls.drive.value, fast = 0.45 / Math.max(1, Math.hypot(right, ahead));
        motorX.ctrl = right * fast;
        motorY.ctrl = ahead * fast;
        rest -= dt;
        lamp -= dt;
        if (up > 0) {
          // Pull the mole out: it pops up beside the hole and drops onto the lawn.
          up -= dt;
          if (up <= 0 && ++turn < MOLES.length) {
            tell('The next mole is digging. Its cloud must move too.');
            scatter();
          }
          return;
        }
        if (turn === MOLES.length) return;
        const { speed } = MOLES[turn];
        mole.way += rng.gauss(0, 1.2) * Math.sqrt(dt);
        mole.x += Math.cos(mole.way) * speed * dt;
        mole.y += Math.sin(mole.way) * speed * dt;
        if (Math.abs(mole.x) > HALF_X - 0.12) mole.way = mole.x > 0 ? Math.PI : 0;
        if (Math.abs(mole.y) > HALF_Y - 0.1) mole.way = mole.y > 0 ? -Math.PI / 2 : Math.PI / 2;
        if ((wait -= dt) <= 0) {
          wait += EVERY;
          update();
        }
        if (!controls.dig.value || rest > 0) return;
        rest = 0.6;
        const { x, y } = rover.pos;
        viz.puff(at.set(x, y, 0.03), undefined, { count: 12, size: 0.03, spread: 0.6 });
        if (Math.hypot(mole.x - x, mole.y - y) < REACH) {
          const body = bodies[turn];
          body.place(at.set(x + (x > 0.5 ? -0.12 : 0.12), y, 0.05));
          body.push(at.set(0, 0, (body.mass * 1.6) / dt));
          sizes[turn] = spread;
          moleFaces[turn].mood = 'dizzy';
          viz.pop('Got it!', at.set(x, y, 0.3), 'goal');
          sfx('ding');
          up = 1;
          left = TRIES;
        } else if (--left === 0) fail(spread > SMALL ? 'Three empty holes. Wait until the cloud is small.' : 'Three empty holes. Dig where the cloud is small and the distance is near 0.');
        else {
          sfx('thud');
          tell(spread > SMALL ? 'Empty hole. The cloud is still too big to know.' : `Empty hole. The sensor still hears it ${Math.round(reading * 100)} cm away. Step aside and look again.`);
        }
      },
      live(n) {
        n.e = missed;
        n.s = DOUBT;
        n.w = Math.exp(-0.5 * (missed / DOUBT) ** 2);
        n.size = spread;
        n.reading = reading;
        n.first = sizes[0];
        n.second = sizes[1];
      },
      progress: () => (up > 0 ? turn + 0.99 : turn + 0.8 * Math.max(0, 1 - spread / 0.6)) / MOLES.length,
      frame() {
        dots.visible = ring.visible = turn < MOLES.length && up <= 0;
        if (dots.visible) for (let i = 0; i < COUNT; i++) dots.put(i, px[i], py[i], 0.004);
        ring.position.set(rover.pos.x, rover.pos.y, 0.006);
        ring.scale.setScalar(Math.max(0.01, reading));
        ring.visible &&= lamp > -0.12;
        size.set(Math.min(60, spread * 100));
        distance.set(reading * 100);
        viz.tint('lamp', lamp > 0 ? QUANTITY.player : 0xcfe4f5, lamp > 0 ? 1 : 0);
        tries.number(left, left === 1 ? 'dig left' : 'digs left').at(rover.pos, 0.19);
        face.mood = turn === MOLES.length || up > 0 ? 'happy' : 'calm';
      },
    };
  },

  *solution(s) {
    const rover = s.sim.body('rover'), { middle } = s.run;
    /** One short push of the stick towards a point. */
    const towards = (x: number, y: number) => {
      const dx = x - rover.pos.x, dy = y - rover.pos.y, k = Math.min(1, Math.hypot(dx, dy) * 6) / (Math.hypot(dx, dy) || 1);
      return s.all(s.set('drive', { x: dx * k, y: dy * k }), s.wait(0.1));
    };
    for (let turn = 0; turn < MOLES.length; turn++) {
      s.say(turn === 0 ? 'Each reading keeps the guesses on one ring.' : 'New mole: guesses everywhere. This one moves.');
      yield s.wait(turn === 0 ? 2.5 : 1.8);
      s.say('A look from another side leaves one small cloud.');
      const side = rover.pos.y < 0 ? 0.25 : -0.25;
      for (let i = 0; i < 22 && s.run.spread() > 0.06; i++) yield towards(turn === 0 ? -0.35 : 0.1, side);
      s.say('Drive into the cloud. Dig when it is small and right under the robot.');
      while (s.run.turn() === turn) {
        const dx = middle.x - rover.pos.x, dy = middle.y - rover.pos.y;
        if (Math.hypot(dx, dy) > 0.05) yield towards(middle.x, middle.y);
        else if (s.run.spread() > 0.065) {
          // Sitting on the wrong half of a mirrored cloud: a step aside tells the halves apart.
          for (let i = 0; i < 4; i++) yield towards(rover.pos.x, rover.pos.y + (rover.pos.y < 0 ? 0.2 : -0.2));
        } else {
          yield s.set('drive', { x: 0, y: 0 });
          yield s.tap('dig');
          yield s.wait(1.2);
        }
      }
    }
  },
});
