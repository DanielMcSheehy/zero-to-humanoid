import { CircleGeometry, Color, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, ShaderMaterial, SphereGeometry } from 'three';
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
/** How exact the hand must be in degrees, and the disc's radius in metres. As many rings as fit are just fine enough: 7, then 5, then 8. */
const ROUNDS = [{ exact: 2.4, disc: 0.15 }, { exact: 8, disc: 0.1125 }, { exact: 1.7, disc: 0.18 }] as const;
/** The robot must wake up this often with one disc: once where the player left the arm, then on two of these borders of the pattern. */
const WAKES = 3, BORDERS = [90, 180, 270, 360] as const;
/** So many misses in a row cost the disc before: guessing must not be cheaper than looking. */
const PATIENCE = 2;
/** The arm turns between these angles, so that it never swings through the glass. One dot for every few degrees. */
const FIRST = 80, LAST = 390, DOT = 5, DOTS = (LAST - FIRST) / DOT;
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
  goal: 'Fit three discs. After every power cut the hand must find the green.',
  why: 'Every angle has its own pattern, so a humanoid knows its pose the moment it powers on, without moving first.',
  hints: [
    'Drag the arm around before you switch on. At a red dot the robot would guess wrong.',
    'Big red dots: borders where many rings change at once. Only Gray code avoids them.',
    'Gray code on every disc, with as many rings as fit: 7, then 5, then 8.',
  ],
  simplified: 'Disc and eyes are a small light model with slightly crooked eyes. MuJoCo moves the arm, the hand and the glass.',
  camera: { from: [0.06, -1.78, 0.83], look: [0.06, 0, 0.58] },
  mat: { size: [1.3, 0.7] },
  controls: {
    hand: { type: 'handle', label: 'Arm', at: [X - L, 0, Z], x: [X - L, X + L], z: [Z - L, Z + L], geoms: ['hand', 'limb'], knob: false },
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
        <geom name="limb" class="look" type="capsule" size=".025" fromto="0 .02 0 ${L} .02 0" mass=".5" material="sky"/>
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

  start({ sim, controls, viz, tell, sfx, rng }) {
    const { hand: held, rings, code, wake } = controls;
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
    // What the player has found out by dragging the arm: small and green where the robot is right, red and larger the more it is wrong. In degrees.
    const dots = viz.add(new InstancedMesh(new SphereGeometry(0.009, 12, 8), new MeshBasicMaterial(), DOTS)), found = new Float32Array(DOTS).fill(NaN);
    dots.frustumCulled = false;
    const place = new Matrix4(), right = new Color(QUANTITY.goal), wrong = new Color(QUANTITY.danger);
    // The whole hand fits into the green when it is exact enough.
    const zones = ROUNDS.map(({ exact }) => viz.zone('ball', v(0.036 + L * exact * DEG, 0, 0), v(X + L * Math.cos(TARGET * DEG), 0, Z + L * Math.sin(TARGET * DEG))));
    const upright = new Quaternion(), at = v(0, 0, 0), hub = v(X, 0.03, Z);
    const bits = new Uint8Array(MOST);
    let turn = 0, phase: 'sleep' | 'cut' | 'move' | 'look' | 'lost' | 'back' = 'sleep', t = 0, goal = 0, began = 0, believed = 0, flicker = 0, noise = 0, mounted = 0, count = rings.value as number, fitted: string = code.value, hit = false, happy = 0;
    /** Angles of the next wake-ups in degrees, drawn anew for every disc. */
    const poses = [0, 0];
    let woken = 0, misses = 0;

    const round = () => ROUNDS[Math.min(turn, ROUNDS.length - 1)];
    /** Rings narrower than an eye: every eye sees two of them at once, cannot decide, and flickers. */
    const blurred = () => (round().disc - HUB) / rings.value < EYE;
    /** What the eyes make of the arm's angle, in degrees. */
    const read = (deg: number) => {
      const n = rings.value, blur = blurred(), gray = code.value === 'gray';
      let number = 0, last = 0;
      for (let k = 0; k < n; k++) {
        const s = Math.floor(((((deg + CROOKED[k]) % 360) + 360) % 360) / 360 * 2 ** (k + 1));
        bits[k] = blur ? (noise >> k) & 1 : (gray ? s + Math.floor(s / 2) : s) % 2;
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
      const n = rings.value, off = Math.abs(wrap(believed - began));
      viz.pop(text, hand.pos, 'danger');
      const why = blurred() ? 'The rings are narrower than an eye, so they blur together. Fewer rings.'
        : off > 360 / 2 ** n ? 'It woke up on a border: several rings change there at once, and one eye was late. A wild guess!'
          : `With ${n} rings the robot knows its angle only in steps of ${(360 / 2 ** n).toFixed(1)}°. Finer!`;
      tell(++misses === PATIENCE && turn > 0 ? `${why} Second miss: back to the last disc.` : why);
      sfx('thud', 0.6);
      go('lost');
    };
    /** Reads the disc once, then turns clockwise by what seems to be missing. */
    const wakeUp = () => {
      began = arm.pos / DEG;
      believed = read(began);
      goal = arm.pos - ((((believed - TARGET) % 360) + 360) % 360) * DEG;
      woken++;
      go('move');
      sfx('whoosh', 0.4);
    };
    /** Brings the arm to an angle counter-clockwise, away from the glass. */
    const turnTo = (deg: number) => { goal = arm.pos + ((((deg - arm.pos / DEG) % 360) + 360) % 360) * DEG; };
    /** Where the arm hangs before the first power cut: somewhere between two borders. */
    let rest = 0;
    const hang = () => { rest = 145 + 20 * rng.next(); };
    const letHang = () => {
      arm.pos = motor.ctrl = goal = rest * DEG;
      held.value.set(X + L * Math.cos(goal), 0, Z + L * Math.sin(goal));
    };
    hang();
    letHang();
    setTable();
    believed = read(rest);
    tell('No power: the arm hangs loose. Drag it around and see what the robot would think.');

    return {
      turn: () => turn,
      asleep: () => phase === 'sleep' && t > 0.3,
      ready: () => wake.enabled,
      step(dt) {
        t += dt;
        happy -= dt;
        flicker += dt;
        if (flicker > 0.18) { flicker = 0; noise = Math.floor(rng.next() * 256); }
        // A new disc has to be bolted on first.
        mounted += dt;
        if (rings.value !== count || code.value !== fitted) { count = rings.value; fitted = code.value; mounted = 0; found.fill(NaN); sfx('tap', 0.3); }
        const { exact } = round(), sleeping = phase === 'sleep';
        if (sleeping) {
          // The hand goes where the player pulls it, on its circle.
          let deg = Math.atan2(held.value.z - Z, held.value.x - X) / DEG;
          if (deg < (FIRST + LAST) / 2 - 180) deg += 360;
          deg = Math.max(FIRST, Math.min(LAST, deg));
          goal = deg * DEG;
        }
        const speed = phase === 'move' ? 3 : 4.5;
        motor.ctrl += Math.max(-speed * dt, Math.min(speed * dt, goal - motor.ctrl));
        const there = Math.abs(goal - motor.ctrl) < 1e-6, still = there && Math.abs(arm.vel) < 0.02, seen = sleeping ? goal : arm.pos;
        held.value.set(X + L * Math.cos(seen), 0, Z + L * Math.sin(seen));
        held.enabled = rings.enabled = code.enabled = sleeping && turn < ROUNDS.length;
        wake.enabled = sleeping && t > 0.3 && mounted > 0.8 && turn < ROUNDS.length;
        if (sleeping) {
          const deg = arm.pos / DEG, dot = Math.floor((deg - FIRST) / DOT);
          believed = read(deg);
          if (dot >= 0 && dot < DOTS) found[dot] = Math.max(found[dot] || 0, Math.abs(wrap(believed - deg)));
          if (wake.value && turn < ROUNDS.length) {
            woken = 0;
            const a = Math.floor(rng.next() * BORDERS.length), b = (a + 1 + Math.floor(rng.next() * (BORDERS.length - 1))) % BORDERS.length;
            poses[0] = BORDERS[a] + 0.5 * (rng.next() - 0.5);
            poses[1] = BORDERS[b] + 0.5 * (rng.next() - 0.5);
            wakeUp();
          }
          return;
        }
        if (phase === 'move' && !hit && sim.touching(hand, glass)) { hit = true; missed('Crash!'); goal = motor.ctrl - 0.25; return; }
        if (phase === 'cut' && still) wakeUp();
        else if (phase === 'move' && there) go('look');
        else if (phase === 'look' && still && t > 0.3) {
          if (Math.abs(wrap(arm.pos / DEG - TARGET)) > exact) return missed('Missed');
          viz.pop(`${woken} of ${WAKES}`, hand.pos, 'goal');
          sfx('ding');
          if (woken < WAKES) {
            if (woken === 1) tell('Right! Another power cut, and the arm drops somewhere else.');
            turnTo(poses[woken - 1]);
            return go('cut');
          }
          happy = 1.5;
          turn++;
          misses = 0;
          found.fill(NaN);
          go('back');
          if (turn === 1) tell('A smaller joint: a smaller disc, but the same eyes. The hand may be less exact here.');
          else if (turn === 2) tell('The hip: a big disc, and the whole leg hangs on it. Now it must be very exact.');
        } else if (phase === 'lost' && t > 1.6) {
          if (misses === PATIENCE) {
            misses = 0;
            turn = Math.max(0, turn - 1);
            found.fill(NaN);
          }
          go('back');
        } else if (phase === 'back' && turn < ROUNDS.length && t > 0.5) {
          if (t - dt <= 0.5) { hang(); turnTo(rest); }
          else if (there) {
            letHang();
            setTable();
            go('sleep');
            sfx('pop', 0.4);
          }
        }
      },
      progress: () => (turn + (phase === 'cut' || phase === 'move' || phase === 'look' ? Math.max(0, woken - 1) / WAKES : 0)) / ROUNDS.length,
      live(n) {
        n.N = rings.value;
        n.s = 360 / 2 ** rings.value;
        n.exact = round().exact;
      },
      frame() {
        const { disc: radius } = round(), n = rings.value, sleeping = phase === 'sleep', dark = sleeping || phase === 'cut', deg = arm.pos / DEG;
        uniforms.rings.value = n;
        uniforms.gray.value = code.value === 'gray' ? 1 : 0;
        uniforms.radius.value = radius - 0.004;
        disc.position.set(X, -0.042, Z);
        disc.rotation.set(Math.PI / 2, -arm.pos, 0);
        if (!sleeping) read(deg);
        for (let i = 0; i < DOTS; i++) {
          const a = (FIRST + (i + 0.5) * DOT) * DEG;
          const off = found[i], size = off >= 0 ? 0.8 + Math.min(1.6, off / 12) : 0.001;
          dots.setMatrixAt(i, place.makeScale(size, size, size).setPosition(X + (L + 0.075) * Math.cos(a), 0, Z + (L + 0.075) * Math.sin(a)));
          dots.setColorAt(i, off > round().exact ? wrong : right);
        }
        dots.visible = sleeping && turn < ROUNDS.length;
        dots.instanceMatrix.needsUpdate = dots.instanceColor!.needsUpdate = true;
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
        const guess = sleeping ? believed : phase === 'move' || phase === 'look' ? believed + deg - began : NaN, shown = guess === guess;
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
          const off = Math.abs(wrap(guess - deg));
          thinks.text = off < 1 ? 'Robot thinks: right' : `Robot thinks: ${off.toFixed(0)}° off`;
        }
        for (let i = 0; i < zones.length; i++) zones[i].visible = i === turn;
        face.visible = !dark || turn === ROUNDS.length;
        face.mood = turn === ROUNDS.length || happy > 0 ? 'happy' : phase === 'lost' ? 'dizzy' : 'calm';
      },
    };
  },

  *solution(s) {
    const armTo = (deg: number, seconds: number) => s.set('hand', [X + L * Math.cos(deg * DEG), 0, Z + L * Math.sin(deg * DEG)], seconds);
    s.say('Two rings: the robot only knows a quarter of a turn. Seven are fine enough, and still fit.');
    yield armTo(160, 0.6);
    yield s.set('rings', 7, 0.9);
    s.say('Turn the arm and look. Big red dots: borders where many rings change at once.');
    for (const deg of [180, 200, 235, 270, 285]) yield armTo(deg, 0.5);
    yield s.wait(0.6);
    s.say('In Gray code only one ring changes at a time: no wild guess is left.');
    yield s.set('code', 'gray', 0.4);
    for (const deg of [270, 235, 200, 180, 160]) yield armTo(deg, 0.4);
    yield s.until(() => s.run.ready());
    yield s.tap('wake');
    yield s.until(() => s.run.turn() > 0, 20);
    yield s.until(() => s.run.asleep());
    s.say('A small disc: seven rings would be narrower than the eyes. Five still fit.');
    yield s.wait(1.4);
    yield s.set('rings', 5, 0.4);
    for (const deg of [200, 235, 270]) yield armTo(deg, 0.4);
    yield s.until(() => s.run.ready());
    yield s.tap('wake');
    yield s.until(() => s.run.turn() > 1, 20);
    yield s.until(() => s.run.asleep());
    s.say('A big disc has room for all eight, and here it must be that exact.');
    yield s.wait(1.4);
    yield s.set('rings', 8, 0.4);
    yield s.until(() => s.run.ready());
    yield s.tap('wake');
    yield s.until(() => s.run.turn() > 2, 20);
  },
});
