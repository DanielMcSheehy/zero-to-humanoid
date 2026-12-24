import { Mesh, MeshBasicMaterial, RingGeometry, Vector3 } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { Dots } from './l2-estimate-parts.ts';

const COUNT = 1000; // guesses
const HALF_X = 0.85, HALF_Y = 0.5; // the lawn
const EVERY = 0.2; // seconds between two steps of the guesses, which drift like the mole
const NOISE = 0.03, DOUBT = 0.045; // spread of the sensor, and the slightly larger one the filter assumes
const REACH = 0.12, SMALL = 0.12, PINGS = 4; // m: how far a dig reaches, and the cloud that is small enough; readings for each mole
/** How fast each mole digs, and how far the guesses drift in one step to keep up with it. */
const MOLES = [{ speed: 0, blur: 0 }, { speed: 0, blur: 0 }, { speed: 0.02, blur: 0.006 }] as const;
const START = { x: -0.55, y: -0.3 }, NEAR = 0.5; // the rover's first place, and how close to the rover a new mole may hide

export default defineChallenge({
  hook: 'Three moles hide under the lawn. You only hear how far away.',
  goal: 'Find each mole. You can listen 4 times, but dig only once.',
  why: 'Robots track people and lost objects like this: guess often, keep the guesses that fit the sensor.',
  hints: ['Every dot is a guess. Listening keeps the dots on the ring.', 'Listen from places that do not lie on one straight line.', 'Dig when only one small cloud is left, in the middle of it. The last mole moves.'],
  simplified: 'The sensor is a true distance plus a random error. The mole under the lawn is a moving point until you dig it out.',
  camera: { from: [0, -1.55, 1.55], look: [0, -0.02, 0] },
  mat: { size: [1.8, 1.1] },
  controls: { drive: { type: 'pad', label: 'Drive', keys: 'arrows' }, listen: { type: 'tap', label: 'Listen', key: 'Space' }, dig: { type: 'tap', label: 'Dig', key: 'Enter' } },
  mjcf: bench(`<worldbody>
    ${[-1, 1].map((s) => `<geom type="box" size="${HALF_X + 0.03} .012 .03" pos="0 ${s * (HALF_Y + 0.012)} .03" material="wood"/><geom type="box" size=".012 ${HALF_Y} .03" pos="${s * (HALF_X + 0.018)} 0 .03" material="wood"/>`).join('')}
    <body name="rover" pos="${START.x} ${START.y} .05"><joint name="x" type="slide" axis="1 0 0"/><joint name="y" type="slide" axis="0 1 0"/>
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
    const ring = viz.add(new Mesh(new RingGeometry(0.991, 1.009, 96), new MeshBasicMaterial({ color: QUANTITY.signal, transparent: true, opacity: 0.9, depthWrite: false })));
    const size = hud.gauge({ label: 'Size of the cloud', unit: 'cm', min: 0, max: 60, color: 'signal', goal: [0, SMALL * 100] });
    const distance = hud.gauge({ label: 'Last ring: distance', unit: 'cm', min: 0, max: 180, color: 'signal' });
    const tries = viz.label('', 'player');
    // Guesses (px, py), their weights, and room for the next generation.
    const px = new Float64Array(COUNT), py = new Float64Array(COUNT), weight = new Float64Array(COUNT), nx = new Float64Array(COUNT), ny = new Float64Array(COUNT);
    const at = new Vector3(), mole = { x: 0, y: 0, way: 0 }, middle = { x: 0, y: 0 }, heard = { x: 0, y: 0 }; // `heard`: where the last ring started
    const sizes = MOLES.map(() => 0), used = MOLES.map(() => 0); // clouds in which the moles were found, and readings, for the lesson
    let missed = 0; // how badly a guess in the middle of the cloud fits the last reading
    let turn = 0, wait = EVERY, left = PINGS, reading = 0, spread = 1, up = 0, lamp = 0;

    const measure = () => {
      middle.x = middle.y = 0;
      for (let i = 0; i < COUNT; i++) {
        middle.x += px[i] / COUNT;
        middle.y += py[i] / COUNT;
      }
      let squares = 0;
      for (let i = 0; i < COUNT; i++) squares += (px[i] - middle.x) ** 2 + (py[i] - middle.y) ** 2;
      spread = Math.sqrt(squares / COUNT);
    };
    const hide = () => {
      for (let i = 0; i < COUNT; i++) {
        px[i] = rng.range(-HALF_X, HALF_X);
        py[i] = rng.range(-HALF_Y, HALF_Y);
      }
      const { x, y } = turn === 0 ? START : rover.pos;
      do {
        mole.x = rng.range(-HALF_X + 0.12, HALF_X - 0.12);
        mole.y = rng.range(-HALF_Y + 0.1, HALF_Y - 0.1);
      } while (Math.hypot(mole.x - x, mole.y - y) < NEAR);
      mole.way = rng.range(-Math.PI, Math.PI);
      left = PINGS;
      reading = 0;
      measure();
    };
    hide();

    /** The mole moves, nobody knows which way: every guess takes a small random step. */
    const drift = (blur: number) => {
      for (let i = 0; i < COUNT; i++) {
        px[i] += rng.gauss(0, blur);
        py[i] += rng.gauss(0, blur);
      }
      measure();
    };
    /** One round of the filter: weigh every guess with the reading, then draw the next generation. */
    const listen = () => {
      const { x, y } = rover.pos;
      heard.x = x;
      heard.y = y;
      reading = Math.max(0, Math.hypot(mole.x - x, mole.y - y) + rng.gauss(0, NOISE));
      let total = 0;
      for (let i = 0; i < COUNT; i++) {
        const off = (Math.hypot(px[i] - x, py[i] - y) - reading) / DOUBT, inside = Math.abs(px[i]) < HALF_X && Math.abs(py[i]) < HALF_Y;
        total += weight[i] = inside ? Math.exp(-0.5 * off * off) + 1e-9 : 1e-12;
      }
      // Even strides through the weights: heavy guesses are copied, light ones die out. Copies lie a little apart, so that all can be seen.
      const stride = total / COUNT;
      let sum = weight[0], from = 0, mark = rng.next() * stride;
      for (let i = 0; i < COUNT; i++, mark += stride) {
        while (sum < mark && from < COUNT - 1) sum += weight[++from];
        nx[i] = px[from] + rng.gauss(0, 0.012);
        ny[i] = py[from] + rng.gauss(0, 0.012);
      }
      px.set(nx);
      py.set(ny);
      measure();
      missed = Math.abs(Math.hypot(middle.x - x, middle.y - y) - reading);
      lamp = 0.5;
    };

    return {
      turn: () => turn,
      ready: () => turn < MOLES.length && up <= 0,
      left: () => left,
      guesses: { x: px, y: py },
      middle,
      spread: () => spread,
      step(dt) {
        const { x: right, y: ahead } = controls.drive.value, fast = 0.45 / Math.max(1, Math.hypot(right, ahead));
        motorX.ctrl = right * fast;
        motorY.ctrl = ahead * fast;
        lamp -= dt;
        controls.dig.enabled = up <= 0;
        controls.listen.enabled = up <= 0 && left > 0;
        if (up > 0) {
          // Pull the mole out: it pops up beside the hole and drops onto the lawn.
          up -= dt;
          if (up <= 0 && ++turn < MOLES.length) {
            tell(MOLES[turn].speed > 0 ? 'The last mole is digging. Its cloud grows while you wait.' : 'The next mole. The guesses start again.');
            hide();
          }
          return;
        }
        if (turn === MOLES.length) return;
        const { speed, blur } = MOLES[turn];
        if (speed > 0) {
          mole.way += rng.gauss(0, 1.2) * Math.sqrt(dt);
          mole.x += Math.cos(mole.way) * speed * dt;
          mole.y += Math.sin(mole.way) * speed * dt;
          if (Math.abs(mole.x) > HALF_X - 0.12) mole.way = mole.x > 0 ? Math.PI : 0;
          if (Math.abs(mole.y) > HALF_Y - 0.1) mole.way = mole.y > 0 ? -Math.PI / 2 : Math.PI / 2;
          if (left < PINGS && (wait -= dt) <= 0) {
            wait = EVERY;
            drift(blur);
          }
        }
        if (controls.listen.value && left > 0) {
          left--;
          used[turn]++;
          listen();
          sfx('pop', 0.6);
          if (left === 0 && spread > SMALL) tell('That was the last ring, and more than one place still fits.');
          return;
        }
        if (!controls.dig.value) return;
        const { x, y } = rover.pos;
        viz.puff(at.set(x, y, 0.03), undefined, { count: 12, size: 0.03, spread: 0.6 });
        if (Math.hypot(mole.x - x, mole.y - y) > REACH) {
          fail(left === PINGS ? 'An empty hole. Listen first: every ring removes wrong guesses.' : spread > SMALL ? 'An empty hole. Too many places still fitted your rings.' : 'An empty hole. The cloud was small, but you were not in the middle of it.');
          return;
        }
        const body = bodies[turn];
        body.place(at.set(x + (x > 0.5 ? -0.12 : 0.12), y, 0.05));
        body.push(at.set(0, 0, (body.mass * 1.6) / dt));
        sizes[turn] = spread;
        moleFaces[turn].mood = 'dizzy';
        viz.pop('Got it!', at.set(x, y, 0.3), 'goal');
        sfx('ding');
        up = 1;
      },
      live(n) {
        n.e = missed;
        n.s = DOUBT;
        n.w = Math.exp(-0.5 * (missed / DOUBT) ** 2);
        n.size = spread;
        n.rings = used.reduce((a, b) => a + b, 0);
        n.widest = Math.max(...sizes);
        n.fresh = left === PINGS ? 1 : 0;
      },
      progress: () => (up > 0 ? turn + 0.99 : Math.min(turn + 0.8 * Math.max(0, 1 - spread / 0.6), MOLES.length)) / MOLES.length,
      frame() {
        dots.visible = ring.visible = turn < MOLES.length && up <= 0;
        if (dots.visible) for (let i = 0; i < COUNT; i++) dots.put(i, px[i], py[i], 0.004);
        ring.position.set(heard.x, heard.y, 0.006);
        // The ring runs out from the rover, then stays as a thin trace.
        ring.scale.setScalar(Math.max(0.01, reading * Math.min(1, (0.5 - lamp) / 0.35)));
        ring.visible &&= reading > 0;
        (ring.material as MeshBasicMaterial).opacity = lamp > 0 ? 0.9 : 0.35;
        size.set(Math.min(60, spread * 100));
        distance.set(reading > 0 ? reading * 100 : Infinity);
        viz.tint('lamp', lamp > 0 ? QUANTITY.player : 0xcfe4f5, lamp > 0 ? 1 : 0);
        tries.number(left, left === 1 ? 'ring left' : 'rings left').at(rover.pos, 0.19);
        face.mood = turn === MOLES.length || up > 0 ? 'happy' : 'calm';
      },
    };
  },

  *solution(s) {
    const rover = s.sim.body('rover'), { middle } = s.run;
    function* go(x: number, y: number, near = 0.03) {
      for (let i = 0; i < 60 && Math.hypot(x - rover.pos.x, y - rover.pos.y) > near; i++) {
        const dx = x - rover.pos.x, dy = y - rover.pos.y, k = Math.min(1, Math.hypot(dx, dy) * 6) / Math.hypot(dx, dy);
        yield s.all(s.set('drive', { x: dx * k, y: dy * k }), s.wait(0.1));
      }
      yield s.set('drive', { x: 0, y: 0 });
    }
    for (let turn = 0; turn < MOLES.length; turn++) {
      yield s.until(() => s.run.turn() === turn && s.run.ready());
      s.say(turn === 0 ? 'The first ring keeps the guesses at one distance.' : turn === 1 ? 'The next mole. A ring first.' : 'This one moves, so be quick.');
      yield s.wait(0.5);
      yield s.tap('listen');
      yield s.wait(1);
      const { x, y } = rover.pos, side = y < 0 ? 1 : -1;
      s.say('A second ring from the side. Look which clouds are left.');
      yield* go(x > 0 ? x - 0.2 : x + 0.2, y + 0.45 * side);
      yield s.tap('listen');
      yield s.wait(0.8);
      if (s.run.spread() > 0.1) {
        s.say('Still too many places. Leave the line, and listen again.');
        yield* go(x > 0 ? x - 0.55 : x + 0.55, y + 0.15 * side);
        yield s.tap('listen');
        yield s.wait(0.8);
      }
      s.say('One small cloud. Its middle is the best place to dig.');
      yield* go(middle.x, middle.y, 0.1);
      if (s.run.left() > 0) yield s.tap('listen');
      yield s.wait(0.2);
      yield* go(middle.x, middle.y);
      yield s.tap('dig');
      yield s.wait(0.2);
    }
    yield s.until(() => s.run.turn() === MOLES.length);
  },
});
