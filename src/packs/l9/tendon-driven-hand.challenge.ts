import { bench, defineChallenge, Quaternion, v } from '@kit';

const W = 0.43; // height of the wrist, metres
const DEG = Math.PI / 180;
const EGG = 0.155; // wrist to egg
const DRUM = 0.018; // radius of the cable drums in the forearm
const LOOSE = 0.03; // m of slack in the cable at the start
const BESIDE = 0.028, ABOVE = 0.022; // m, from the middle of the wrist to the holes that the cables pass through
const HOLD = 2.5, CRACK = 9; // N on the thumb: the post trusts the hand, the egg breaks
/** Soft rubber on which an egg stays upright: friction against rolling. */
const CUP = 'condim="6" friction="1 .02 .02" priority="2"';
/** Where the second egg waits. */
const RACK = [0.36, 0.1, 0.09] as const;
const BEND = 55, REACHED = 46; // degrees of the wrist: the most, and enough to be above a nest
const NEST = { x: 0.17, z: 0.13 };
/** Which way each egg must go. Left bends towards the palm. */
const SIDES = [-1, 1] as const;
const FINGERS = [['near', -0.019], ['far', 0.019]] as const;

const finger = ([name, y]: (typeof FINGERS)[number]) => `
  <body name="${name}_1" pos=".047 ${y} -.085" gravcomp="1">
    <joint name="${name}_1" axis="0 1 0" range="-22 80" stiffness=".09" springref="-30" damping=".012" armature=".0002"/>
    <geom class="look" type="cylinder" size=".011 .013" euler="90 0 0" material="graphite"/>
    <geom class="pad" type="capsule" size=".009" fromto="0 0 -.012 0 0 -.046" material="shell"/>
    <site name="${name}_a" pos="-.0145 0 -.012" size=".003"/><site name="${name}_b" pos="-.0125 0 -.042" size=".003"/>
    <body name="${name}_2" pos="0 0 -.054" gravcomp="1">
      <joint name="${name}_2" axis="0 1 0" range="0 50" stiffness=".06" springref="-20" damping=".008" armature=".0001"/>
      <geom class="look" type="cylinder" size=".0095 .012" euler="90 0 0" material="graphite"/>
      <geom class="pad" type="capsule" size=".009" fromto="0 0 -.01 0 0 -.04" material="mint"/>
      <site name="${name}_c" pos="-.0075 0 -.013" size=".003"/><site name="${name}_d" pos="-.0075 0 -.034" size=".003"/>
    </body>
  </body>`;

const nest = (x: number) => `
  <geom class="look" type="cylinder" size=".03 ${(NEST.z - 0.03) / 2}" pos="${x} 0 ${(NEST.z - 0.03) / 2}" material="wood"/>
  <geom type="cylinder" size=".07 .012" pos="${x} 0 ${NEST.z - 0.025}" material="card" solref=".03 1.5" priority="3" friction="1 .02 .01"/>
  ${Array.from({ length: 14 }, (_, i) => {
    const a = (i / 14) * 2 * Math.PI, dx = Math.cos(a), dy = Math.sin(a);
    return `<geom type="capsule" size=".013" fromto="${x + 0.066 * dx - 0.02 * dy} ${0.066 * dy + 0.02 * dx} ${NEST.z} ${x + 0.066 * dx + 0.02 * dy} ${0.066 * dy - 0.02 * dx} ${NEST.z + 0.012}" material="wood" solref=".03 1.5" priority="3" friction=".3"/>`;
  }).join('')}`;

export default defineChallenge({
  hook: 'No motor in this hand. The cables come from the forearm.',
  goal: 'Lay an egg in each green nest. Bending the wrist pulls on the fingers too!',
  why: 'Motors in the forearm keep a hand slim and light. But the wrist bends the cables, so the motors must make up for it.',
  hints: [
    'Wind the cable in until both sides hold the egg. The post then sinks away.',
    'Bending left slackens the cable: wind in more. Bending right tightens it: let some out.',
    'Bend a little, correct the cable, bend a little more. Watch the grip gauge.',
  ],
  camera: { from: [0, -1.35, 0.66], look: [0, 0, 0.42] },
  mat: { size: [1, 0.6] },
  controls: {
    cable: { type: 'slider', label: 'Cable wound in', min: 0, max: 90, value: 0, step: 0.5, unit: 'mm', keys: ['KeyA', 'KeyD'] },
    wrist: { type: 'slider', label: 'Wrist', min: -BEND, max: BEND, value: 0, step: 1, unit: '°', keys: ['ArrowLeft', 'ArrowRight'] },
  },
  mjcf: bench(`
    <option cone="elliptic" impratio="10"/>
    <default>
      <default class="look"><geom contype="0" conaffinity="0" mass=".005"/></default>
      <default class="pad"><geom contype="0" conaffinity="1" friction="1.1 .02 .002" condim="4" solref=".006 1" mass=".015" priority="1"/></default>
    </default>
    <worldbody>
      <body name="robot" pos="-.4 .12 0">
        <geom class="look" type="box" size=".1 .07 .15" pos="0 0 .15" material="graphite"/>
        <geom class="look" type="box" size=".11 .07 .17" pos="0 0 .49" material="shell"/>
        <geom class="look" type="cylinder" size=".03 .03" pos="0 0 .69" material="graphite"/>
        <geom class="look" type="box" size=".08 .06 .062" pos="0 0 .77" material="shell"/>
        <geom class="look" type="sphere" size=".05" pos=".12 -.03 .6" material="graphite"/>
      </body>
      <geom class="look" type="capsule" size=".034" fromto="-.27 .09 .6 -.02 .06 ${W + 0.3}" material="sky"/>
      <geom class="look" type="sphere" size=".045" pos="0 .05 ${W + 0.3}" material="graphite"/>
      <geom class="look" type="box" size=".046 .01 .125" pos="0 .045 ${W + 0.165}" material="shell"/>
      <geom class="look" type="cylinder" size=".02 .035" pos="0 0 ${W}" euler="90 0 0" material="graphite"/>
      ${FINGERS.map(([name, y], i) => `
        <body name="${name}_drum" pos="${-0.028 + DRUM} ${y} ${W + 0.2 - i * 0.075}">
          <joint name="${name}_drum" axis="0 1 0" armature=".0001" damping=".001"/>
          <geom class="look" type="cylinder" size="${DRUM} .009" euler="90 0 0" material="brass"/>
          <geom class="look" type="box" size=".014 .0095 .003" material="player"/>
        </body>
        <site name="${name}_motor" pos="-.028 ${y} ${W + 0.2 - i * 0.075}" size=".002"/>
        <site name="${name}_up" pos="-.028 ${y} ${W + 0.022}" size=".004"/>`).join('')}
      <body name="hand" pos="0 0 ${W}" gravcomp="1">
        <joint name="wrist" axis="0 -1 0" range="-65 65" armature=".02"/>
        <geom class="look" type="box" size=".052 .034 .032" pos="0 .004 -.052" mass=".15" material="shell"/>
        ${FINGERS.map(([name, y]) => `<site name="${name}_down" pos="-.028 ${y} -.022" size=".004"/>`).join('')}
        <geom class="look" type="capsule" size=".013" fromto="-.045 0 -.075 -.05 0 -.12" material="graphite"/>
        <geom name="thumb" class="pad" type="box" size=".007 .02 .03" pos="-.036 0 -.15" material="mint"/>
        <geom class="look" type="capsule" size=".01" fromto="-.05 0 -.12 -.045 0 -.165" material="shell"/>
        ${FINGERS.map(finger).join('')}
      </body>
      <body name="post" mocap="true" pos="0 0 ${W - EGG - 0.04}">
        <geom name="post" type="cylinder" size=".02 .006" material="steel" ${CUP}/>
        <geom class="look" type="cylinder" size=".008 .15" pos="0 0 -.15" material="steel"/>
      </body>
      ${SIDES.map((_, i) => `<body name="egg${i}" pos="${i === 0 ? `0 0 ${W - EGG}` : RACK.join(' ')}"><freejoint/>
        <geom name="egg${i}" type="ellipsoid" size=".026 .026 .033" mass=".06" condim="4" friction="1 .01 .002" rgba=".97 .88 .76 1"/>
      </body>`).join('')}
      <geom type="cylinder" size=".024 .028" pos="${RACK[0]} ${RACK[1]} .028" material="steel" ${CUP}/>
      ${nest(-NEST.x)}${nest(NEST.x)}
    </worldbody>
    <tendon>${FINGERS.map(([name]) => `
      <spatial name="${name}" width=".0022" rgba=".95 .55 .1 1">${['motor', 'up', 'down', 'a', 'b', 'c', 'd'].map((s) => `<site site="${name}_${s}"/>`).join('')}</spatial>`).join('')}
    </tendon>
    <actuator>
      <position name="wrist" joint="wrist" kp="60" dampratio="1"/>
      ${FINGERS.map(([name]) => `
        <position name="${name}" tendon="${name}" kp="1900" kv="12" ctrllimited="false" forcelimited="true" forcerange="-70 0"/>
        <position name="${name}_drum" joint="${name}_drum" kp=".05" dampratio="1"/>`).join('')}
    </actuator>`, { timestep: 0.001 }),

  start({ sim, controls, viz, hud, tell, sfx }) {
    const { cable, wrist } = controls;
    const eggs = SIDES.map((_, i) => ({ body: sim.body(`egg${i}`), shell: sim.geom(`egg${i}`) }));
    const post = sim.body('post'), thumb = sim.geom('thumb'), hinge = sim.joint('wrist'), bend = sim.actuator('wrist');
    const lines = FINGERS.map(([name]) => ({ winch: sim.actuator(name), tendon: sim.tendon(name), drum: sim.actuator(`${name}_drum`), tip: sim.body(`${name}_1`) }));
    const rest = lines.map((l) => l.tendon.length);
    const face = viz.face(sim.body('robot'), v(0, -0.062, 0.77), 0.056);
    const zone = viz.zone('disc', v(0.075, 0, 0.035), v(0, 0, NEST.z + 0.03));
    const grip = hud.gauge({ label: 'Grip', unit: 'N', min: 0, max: 12, digits: 1, color: 'force', goal: [HOLD, 7] });
    const plot = hud.plot({ label: 'Cable', unit: 'N', min: 0, max: 60, seconds: 8, lines: [{ label: 'pull', color: 'force' }] });
    const squeeze = [viz.arrow('force', { scale: 0.012 }), viz.arrow('force', { scale: 0.012 })];
    const says = viz.label('', 'signal'), wristAt = v(0.22, 0, W + 0.12), at = v(0, 0, 0), dir = v(0, 0, 0), place = v(0, 0, 0), upright = new Quaternion();
    let turn = 0, phase: 'offer' | 'carry' | 'gone' = 'offer', t = 0, wound = 0, force = 0, tension = 0, high = 0, held = 0, landed = 0, letGo = 0, happy = 0;
    /** For each egg in millimetres: the cable wound in when it was lifted, then what the wrist gave back and how much was wound in since. */
    const carried = SIDES.map(() => ({ start: 0, back: 0, more: 0 }));
    /** Millimetres of cable that the bent wrist gives back: how much closer its two holes are. */
    const givenBack = () => 2000 * (ABOVE - Math.hypot(BESIDE, ABOVE) * Math.sin(Math.max(0, Math.atan2(ABOVE, BESIDE) + hinge.pos / 2)));

    const offer = () => { phase = 'offer'; t = high = held = landed = letGo = 0; };
    const lost = (text: string, why: string) => {
      phase = 'gone';
      t = 0;
      viz.pop(text, eggs[turn].body.pos, 'danger');
      viz.puff(eggs[turn].body.pos, undefined, { count: 8, size: 0.016, spread: 0.4 });
      tell(why);
      sfx('thud', 0.6);
    };
    return {
      turn: () => turn,
      force: () => force,
      tension: () => tension,
      phase: () => phase,
      step(dt) {
        t += dt;
        happy -= dt;
        bend.ctrl += Math.max(-1.1 * dt, Math.min(1.1 * dt, wrist.value * DEG - bend.ctrl));
        wound += Math.max(-0.06 * dt, Math.min(0.06 * dt, cable.value / 1000 - wound));
        tension = 0;
        for (let i = 0; i < 2; i++) {
          lines[i].winch.ctrl = rest[i] + LOOSE - wound;
          lines[i].drum.ctrl = wound / DRUM;
          tension -= lines[i].winch.force;
        }
        plot.push(tension);
        const { body: egg, shell } = eggs[Math.min(turn, 1)];
        const touch = sim.contactForce(thumb, shell);
        force += (touch - force) * Math.min(1, dt / 0.03);
        // The post follows the egg up, and sinks away once the hand holds it.
        const top = W - EGG - 0.04;
        at.set(0, 0, post.pos.z);
        at.z += Math.max(-0.25 * dt, Math.min(0.25 * dt, (phase === 'offer' && turn < SIDES.length ? top : 0.1) - at.z));
        post.place(at);
        if (turn === SIDES.length) return;
        if (phase === 'gone') {
          if (t < 1) return;
          if (Math.abs(hinge.pos) > 0.05 || wound > LOOSE + 0.012) { if (t > 5) { t = 1; tell('Wrist straight and cable out, then the next egg comes.'); } return; }
          offer();
          at.set(0, 0, top);
          post.place(at);
          place.set(0, 0, W - EGG);
          egg.place(place, upright);
          sfx('pop', 0.5);
          return;
        }
        const both = force > HOLD && sim.contactForce(lines[0].tip, shell) + sim.contactForce(lines[1].tip, shell) > 0.8;
        if (force > 0.5) letGo = hinge.pos * SIDES[turn];
        if (phase === 'offer') {
          held = both ? held + dt : 0;
          if (held > 0.5) { phase = 'carry'; t = 0; carried[turn].start = 1000 * wound; tell(turn === 0 ? 'Got it. Now bend the wrist to the left nest.' : 'This one goes right.'); }
        }
        if (force > CRACK) return lost('Crack!', Math.abs(hinge.pos) > 0.1 ? 'Bending this way pulled the cable tighter. Let some out as you bend.' : 'Squeezed too hard. Wind in less.');
        const { pos } = egg, side = SIDES[turn];
        if (Math.hypot(pos.x - side * NEST.x, pos.y) < 0.065 && pos.z < NEST.z + 0.05) {
          landed = egg.vel.length() < 0.25 ? landed + dt : 0;
          if (landed > 0.4 && letGo < REACHED * DEG) lost('Slipped!', turn === 0 ? 'It slid out on the way. Bending left slackens the cable: wind in as you bend.' : 'It slid out on the way. Let out a little less cable.');
          else if (landed > 0.4) {
            viz.pop('Safe!', pos, 'goal');
            sfx('ding');
            happy = 2;
            turn++;
            phase = 'gone';
            t = 0;
            if (turn < SIDES.length) tell('Wrist straight and cable out. The next egg goes right.');
          }
        } else if (pos.z < 0.05 || (t > 0.3 && Math.hypot(pos.x + side * NEST.x, pos.y) < 0.065 && pos.z < NEST.z + 0.05)) {
          lost('Splat!', high > 0.12 && hinge.pos < 0 ? 'Bending left slackened the cable and the fingers opened. Wind in as you bend.' : 'Dropped. Keep hold until the hand is above the green nest.');
        }
        if (phase === 'carry') {
          high = Math.max(high, Math.abs(hinge.pos));
          if (both && turn < SIDES.length) {
            carried[turn].back = givenBack();
            carried[turn].more = 1000 * wound - carried[turn].start;
          }
        }
      },
      progress: () => turn / SIDES.length,
      live(n) {
        // Whole millimetres, so that the sum on the screen adds up.
        n.w = Math.round(1000 * wound);
        n.x = Math.round(givenBack());
        n.g = n.w - n.x;
        n.left = carried[0].back;
        n.more = carried[0].more;
        n.right = -carried[1].back;
        n.less = -carried[1].more;
      },
      frame() {
        const busy = turn < SIDES.length, egg = eggs[busy ? turn : 1].body;
        zone.visible = busy;
        zone.pos.x = SIDES[busy ? turn : 0] * NEST.x;
        grip.set(force);
        dir.set(Math.cos(hinge.pos), 0, Math.sin(hinge.pos));
        at.copy(egg.pos).addScaledVector(dir, 0.034 + 0.012 * force).setY(-0.05);
        squeeze[0].set(at, place.copy(dir).multiplyScalar(-force));
        at.copy(egg.pos).addScaledVector(dir, -0.034 - 0.012 * force).setY(-0.05);
        squeeze[1].set(at, place.copy(dir).multiplyScalar(force));
        says.text = hinge.pos < -0.12 ? 'Cable goes slack' : hinge.pos > 0.12 ? 'Cable goes tight' : '';
        says.visible = Math.abs(hinge.pos) > 0.12 && phase === 'carry';
        says.at(wristAt);
        face.mood = !busy || happy > 0 ? 'happy' : phase === 'gone' ? 'dizzy' : force > 6 || (phase === 'carry' && force < 1.5) ? 'worried' : 'calm';
      },
    };
  },

  *solution(s) {
    /** Winds in or out until the grip is right. */
    const correct = function* () {
      for (let i = 0; i < 12 && s.run.phase() === 'carry'; i++) {
        const force = s.run.force();
        if (force > 3.6 && force < 5.2) return;
        yield s.set('cable', s.controls.cable.value + (force < 4.4 ? 1 : -1), 0.08);
      }
    };
    for (const [turn, side] of SIDES.entries()) {
      s.say(turn === 0 ? 'Wind the cables in until the hand holds the egg.' : 'Now the other way.');
      yield s.set('cable', 36, 1);
      while (s.run.phase() === 'offer') yield s.set('cable', s.controls.cable.value + 0.5, 0.25);
      s.say(side < 0 ? 'Bending left slackens the cables: wind in more.' : 'Bending right pulls them tight: let some out.');
      for (let deg = 5; deg <= BEND; deg += 5) {
        yield s.set('wrist', side * deg, 0.25);
        yield* correct();
      }
      yield s.wait(0.6);
      yield s.set('cable', 0, 0.6);
      yield s.until(() => s.run.turn() > turn, 5);
      yield s.set('wrist', 0, 0.8);
      yield s.wait(turn === 0 ? 1.2 : 0.1);
    }
  },
});
