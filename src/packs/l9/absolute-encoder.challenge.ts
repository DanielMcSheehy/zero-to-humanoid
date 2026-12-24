import { CircleGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, ShaderMaterial, SphereGeometry } from 'three';
import { bench, defineChallenge, QUANTITY, Quaternion, v } from '@kit';

const X = 0.1, Z = 0.62, L = 0.36; // the shoulder, shoulder to hand, metres
const DEG = Math.PI / 180;
const TARGET = 66; // degrees, counter-clockwise from the right as the viewer sees it
const EYE = 0.0133; // m, width of the spot that one light eye sees
const EYES = -90; // degrees: the eyes sit in a row below the shoulder
const HUB = 0.045; // m, where the innermost ring begins
/** No two eyes sit exactly in line: degrees that each one looks ahead or behind. */
const CROOKED = [0.5, -0.4, 0.3, -0.5, 0.4, -0.3, 0.45, -0.45];
const MOST = CROOKED.length;
/** Where the power went out, how exact the hand must be, both in degrees, and the disc's radius in metres. */
const ROUNDS = [
  { rest: 181, exact: 4, disc: 0.15 },
  { rest: 270, exact: 4, disc: 0.15 },
  { rest: 147, exact: 8, disc: 0.1125 },
] as const;
const GLASS = { r: 0.028, h: 0.045, z: 0.925 };
const wrap = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;

const DISC_VERTEX = 'varying vec2 p; void main() { p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
/** Ring 0 is the innermost. Dark means 0, light means 1. */
const DISC_FRAGMENT = `uniform float rings, gray, hub, radius, eyes; varying vec2 p;
  void main() {
    float r = length(p), turn = fract((eyes - atan(p.y, p.x)) / 6.2831853);
    float ring = (r - hub) / (radius - hub) * rings, k = floor(ring);
    float s = floor(turn * pow(2., k + 1.));
    float bit = mod(gray > .5 ? s + floor(s / 2.) : s, 2.);
    vec3 paint = mix(vec3(.09, .11, .2), vec3(.93, .95, .98), bit);
    float line = abs(fract(ring + .5) - .5) / fwidth(ring);
    paint = mix(vec3(.45, .5, .6), paint, smoothstep(.5, 1.2, line));
    if (r < hub || r > radius) paint = vec3(.45, .5, .6);
    gl_FragColor = vec4(paint, 1.);
    #include <colorspace_fragment>
  }`;

export default defineChallenge({
  hook: 'Power cut! The robot wakes up. Where is its arm?',
  goal: 'Wake it three times. The hand must stop in the green, not in the glass.',
  why: 'Every angle has its own pattern, so a humanoid knows its pose the moment it powers on, without moving first.',
  hints: [
    'The blue arm is where the robot thinks it is. More rings: a finer guess.',
    'Far off? Several rings changed at once and one eye was late. Gray code changes only one.',
    'Rings narrower than an eye blur together. The small disc can only carry 5.',
  ],
  simplified: 'Disc and eyes are a small light model with slightly crooked eyes. MuJoCo moves the arm, the hand and the glass.',
  camera: { from: [0.06, -1.78, 0.83], look: [0.06, 0, 0.58] },
  mat: { size: [1.3, 0.7] },
  controls: {
    rings: { type: 'slider', label: 'Rings on the disc', min: 2, max: MOST, value: 2, step: 1, keys: ['ArrowLeft', 'ArrowRight'] },
    code: { type: 'choice', label: 'Pattern', options: { binary: 'Binary', gray: 'Gray code' }, value: 'binary' },
    wake: { type: 'tap', label: 'Power on', key: 'Space' },
  },
  mjcf: bench(`
    <default>
      <default class="look"><geom contype="0" conaffinity="0"/></default>
      <default class="hits"><geom contype="2" conaffinity="2"/></default>
    </default>
    <worldbody>
      <body name="robot" pos="${X - 0.2} .13 0">
        <geom class="look" type="box" size=".1 .07 .17" pos="0 0 .17" material="graphite"/>
        <geom class="look" type="box" size=".13 .07 .17" pos="0 0 .53" material="shell"/>
        <geom class="look" type="cylinder" size=".03 .03" pos="0 0 .73" material="graphite"/>
        <geom class="look" type="box" size=".09 .065 .068" pos="0 0 .82" material="shell"/>
        <geom class="look" type="box" size=".056 .004 .035" pos="0 -.067 .82" material="graphite"/>
        <geom class="look" type="cylinder" size=".06 .05" pos=".2 -.05 ${Z}" euler="90 0 0" material="graphite"/>
      </body>
      <body name="arm" pos="${X} 0 ${Z}" gravcomp="1">
        <joint name="arm" axis="0 -1 0" armature=".05" damping=".3"/>
        <geom class="look" type="capsule" size=".025" fromto="0 .02 0 ${L} .02 0" mass=".5" material="sky"/>
        <geom name="hand" class="hits" type="sphere" size=".036" pos="${L} 0 0" mass=".15" material="mint"/>
      </body>
      <body name="stand" mocap="true" pos="0 0 0">
        <geom type="box" size=".045 .045 .008" pos="0 0 ${GLASS.z - GLASS.h - 0.009}" material="wood"/>
        <geom class="look" type="cylinder" size=".01 ${(GLASS.z - GLASS.h - 0.017) / 2}" pos=".02 0 ${(GLASS.z - GLASS.h - 0.017) / 2}" material="steel"/>
      </body>
      <body name="glass" pos=".4 0 ${GLASS.z}"><freejoint/>
        <geom name="glass" type="cylinder" size="${GLASS.r} ${GLASS.h}" mass=".12" contype="3" conaffinity="3" material="glass" friction=".6"/>
        <geom class="look" type="cylinder" size="${GLASS.r - 0.004} ${GLASS.h * 0.6}" pos="0 0 ${-GLASS.h * 0.35}" mass=".01" material="rose"/>
      </body>
    </worldbody>
    <actuator><position name="arm" joint="arm" kp="400" dampratio="1"/></actuator>`),

  start({ sim, controls, viz, hud, tell, sfx, rng }) {
    const { rings, code, wake } = controls;
    const arm = sim.joint('arm'), motor = sim.actuator('arm'), hand = sim.geom('hand'), glass = sim.body('glass'), stand = sim.body('stand');
    const face = viz.face(sim.body('robot'), v(0, -0.07, 0.82), 0.06);
    const uniforms = { rings: { value: 1 }, gray: { value: 0 }, hub: { value: HUB }, radius: { value: ROUNDS[0].disc as number }, eyes: { value: EYES * DEG } };
    const disc = viz.add(new Mesh(new CircleGeometry(ROUNDS[0].disc, 96), new ShaderMaterial({ uniforms, vertexShader: DISC_VERTEX, fragmentShader: DISC_FRAGMENT })));
    disc.rotation.order = 'YXZ';
    const eyeBall = new SphereGeometry(EYE / 2, 14, 10);
    const eyes = CROOKED.map(() => viz.add(new Mesh(eyeBall, new MeshStandardMaterial({ roughness: 0.3 }))));
    // Everything the robot can think the angle is: one see-through slice for each number of rings.
    const slices = CROOKED.map((_, i) => {
      const width = (2 * Math.PI) / 2 ** (i + 1);
      const mesh = viz.add(new Mesh(new CircleGeometry(L + 0.05, Math.max(2, Math.ceil(64 / 2 ** (i + 1))), -width / 2, width), new MeshBasicMaterial({ color: QUANTITY.signal, transparent: true, opacity: 0.22, depthWrite: false })));
      mesh.rotation.order = 'YXZ';
      mesh.position.set(X, 0.045, Z);
      return mesh;
    });
    const ghost = viz.line('signal', { width: 0.012, shadow: false }), thinks = viz.label('Robot thinks', 'signal');
    const zone = viz.zone('ball', v(0.05, 0, 0), v(X + L * Math.cos(TARGET * DEG), 0, Z + L * Math.sin(TARGET * DEG)));
    const wrongBy = hud.gauge({ label: 'Robot is wrong by', unit: '°', min: 0, max: 45, digits: 1, color: 'danger' });
    const step = hud.gauge({ label: 'One step', unit: '°', min: 0, max: 90, digits: 1, color: 'signal' });
    const upright = new Quaternion(), at = v(0, 0, 0), hub = v(X, 0.03, Z);
    const bits = new Uint8Array(MOST);
    let turn = 0, phase: 'sleep' | 'move' | 'look' | 'park' | 'lost' = 'sleep', t = 0, goal = 0, believed = 0, flicker = 0, noise = 0, mounted = 0, count = rings.value as number, fitted: string = code.value, hit = false, happy = 0;

    const round = () => ROUNDS[Math.min(turn, ROUNDS.length - 1)];
    /** Rings narrower than an eye: every eye also sees the ring beside its own. */
    const blurred = () => (round().disc - HUB) / rings.value < EYE;
    /** What the eyes make of the arm's angle, in degrees. */
    const read = (deg: number) => {
      const n = rings.value, blur = blurred(), gray = code.value === 'gray';
      let number = 0, last = 0;
      for (let k = 0; k < n; k++) {
        const ring = blur && (noise >> k) & 1 ? (k > 0 ? k - 1 : k + 1) : k; // the neighbour shines through
        const s = Math.floor(((((deg + CROOKED[k]) % 360) + 360) % 360) / 360 * 2 ** (ring + 1));
        bits[k] = (gray ? s + Math.floor(s / 2) : s) % 2;
        last = gray ? bits[k] ^ last : bits[k];
        number = 2 * number + last;
      }
      return ((number + 0.5) * 360) / 2 ** n;
    };
    const setTable = () => {
      const { exact } = round(), angle = (TARGET - exact * 1.15) * DEG;
      at.set(X + L * Math.cos(angle) + 0.036 + GLASS.r, 0, GLASS.z);
      glass.place(at, upright);
      stand.place(at.setZ(0));
      hit = false;
    };
    const go = (next: typeof phase) => { phase = next; t = 0; };
    const missed = (text: string) => {
      const n = rings.value, off = Math.abs(wrap(believed - round().rest));
      viz.pop(text, hand.pos, 'danger');
      tell(blurred() ? 'The rings are narrower than an eye, so they blur together. Fewer rings.'
        : off > 360 / 2 ** n ? 'Two rings changed at the same spot and one eye was late: a wild guess. Try Gray code.'
          : `With ${n} rings the robot knows its angle only in steps of ${(360 / 2 ** n).toFixed(0)}°. Finer!`);
      sfx('thud', 0.6);
      go('lost');
    };
    arm.pos = motor.ctrl = goal = ROUNDS[0].rest * DEG;
    setTable();
    believed = read(ROUNDS[0].rest);

    return {
      turn: () => turn,
      asleep: () => phase === 'sleep' && t > 0.3,
      ready: () => wake.enabled,
      step(dt) {
        t += dt;
        happy -= dt;
        flicker += dt;
        if (flicker > 0.18) { flicker = 0; noise = Math.floor(rng.next() * 128) * 2 + 1; }
        // A new disc has to be bolted on first.
        mounted += dt;
        if (rings.value !== count || code.value !== fitted) { count = rings.value; fitted = code.value; mounted = 0; sfx('tap', 0.3); }
        const { rest, exact } = round();
        const speed = phase === 'move' ? 2 : 3.2;
        motor.ctrl += Math.max(-speed * dt, Math.min(speed * dt, goal - motor.ctrl));
        const there = Math.abs(goal - motor.ctrl) < 1e-6;
        rings.enabled = code.enabled = phase === 'sleep';
        wake.enabled = phase === 'sleep' && t > 0.3 && mounted > 0.8 && turn < ROUNDS.length;
        if (phase === 'sleep') {
          believed = read(arm.pos / DEG);
          if (wake.value && turn < ROUNDS.length) {
            // It turns clockwise by what it thinks is missing.
            goal = motor.ctrl - ((((believed - TARGET) % 360) + 360) % 360) * DEG;
            go('move');
            sfx('whoosh', 0.4);
          }
          return;
        }
        if (phase === 'move' && !hit && sim.touching(hand, glass)) { hit = true; missed('Crash!'); goal = motor.ctrl - 0.25; return; }
        if (phase === 'move' && there) go('look');
        else if (phase === 'look' && t > 0.6) {
          const off = wrap(arm.pos / DEG - TARGET);
          if (Math.abs(off) > exact) return missed('Missed');
          viz.pop('Spot on!', hand.pos, 'goal');
          sfx('ding');
          happy = 1.5;
          turn++;
          if (turn === ROUNDS.length) return go('park');
          go('park');
          tell(turn === 1 ? 'Another power cut. This time the arm stops right on a border of the pattern.' : 'A smaller joint: a smaller disc, but the same eyes. The hand may be less exact here.');
        } else if (phase === 'lost' && t > 1.8) go('park');
        else if (phase === 'park' && turn < ROUNDS.length) {
          if (t < 0.7) return;
          if (t - dt < 0.7) goal = arm.pos + wrap(rest - arm.pos / DEG) * DEG + (wrap(rest - arm.pos / DEG) < 0 ? 2 * Math.PI : 0); // back the way it came
          if (there && t > 0.8) { setTable(); go('sleep'); sfx('pop', 0.4); }
        }
      },
      progress: () => turn / ROUNDS.length,
      live(n) {
        n.N = rings.value;
        n.s = 360 / 2 ** rings.value;
        n.exact = round().exact;
      },
      frame() {
        const { disc: radius } = round(), n = rings.value, sleeping = phase === 'sleep', deg = arm.pos / DEG;
        uniforms.rings.value = n;
        uniforms.gray.value = code.value === 'gray' ? 1 : 0;
        uniforms.radius.value = radius - 0.004;
        disc.position.set(X, -0.042, Z);
        disc.rotation.set(Math.PI / 2, -arm.pos, 0);
        if (!sleeping) read(deg);
        for (let k = 0; k < MOST; k++) {
          eyes[k].visible = k < n;
          if (k >= n) continue;
          const r = HUB + ((k + 0.5) / n) * (radius - HUB), a = (EYES + CROOKED[k]) * DEG;
          eyes[k].position.set(X + r * Math.cos(a), -0.046, Z + r * Math.sin(a));
          const paint = eyes[k].material;
          paint.color.setHex(bits[k] ? QUANTITY.electric : QUANTITY.danger);
          paint.emissive.setHex(bits[k] ? QUANTITY.electric : QUANTITY.danger);
          paint.emissiveIntensity = 0.6;
        }
        // Once awake it counts on from its first guess, so the error travels along.
        const guess = sleeping ? believed : phase === 'move' || phase === 'look' ? believed + deg - round().rest : NaN, shown = guess === guess;
        for (let i = 0; i < MOST; i++) {
          slices[i].visible = shown && sleeping && i === n - 1;
          if (slices[i].visible) slices[i].rotation.set(Math.PI / 2, -guess * DEG, 0);
        }
        thinks.visible = shown;
        ghost.visible = false;
        if (shown) {
          at.set(X + (L + 0.05) * Math.cos(guess * DEG), 0.03, Z + (L + 0.05) * Math.sin(guess * DEG));
          ghost.set(hub, at);
          thinks.at(at.set(X + (L + 0.12) * Math.cos(guess * DEG), 0.03, Z + (L + 0.12) * Math.sin(guess * DEG)));
          wrongBy.set(Math.abs(wrap(guess - deg)));
        } else wrongBy.set(0);
        step.set(360 / 2 ** n);
        zone.visible = turn < ROUNDS.length;
        face.visible = !sleeping || turn === ROUNDS.length;
        face.mood = turn === ROUNDS.length || happy > 0 ? 'happy' : phase === 'lost' ? 'dizzy' : 'calm';
      },
    };
  },

  *solution(s) {
    s.say('Three rings: the robot knows its angle only in steps of 45 degrees.');
    yield s.set('rings', 3, 0.4);
    yield s.wait(1.2);
    yield s.until(() => s.run.ready());
    yield s.tap('wake');
    yield s.wait(2);
    s.say('Every ring halves the step. Six are fine enough.');
    yield s.until(() => s.run.asleep());
    yield s.set('rings', 6, 0.8);
    yield s.wait(0.6);
    yield s.until(() => s.run.ready());
    yield s.tap('wake');
    yield s.until(() => s.run.turn() > 0);
    yield s.until(() => s.run.asleep());
    s.say('On a border several rings change at once, and the binary guess is wild. Gray code changes one ring only.');
    yield s.wait(1.8);
    yield s.set('code', 'gray', 0.4);
    yield s.wait(1);
    yield s.until(() => s.run.ready());
    yield s.tap('wake');
    yield s.until(() => s.run.turn() > 1);
    yield s.until(() => s.run.asleep());
    s.say('A small disc: six rings are narrower than the eyes. Five still work.');
    yield s.wait(1.6);
    yield s.set('rings', 5, 0.4);
    yield s.wait(0.8);
    yield s.until(() => s.run.ready());
    yield s.tap('wake');
    yield s.until(() => s.run.turn() > 2);
  },
});
