import { bench, defineChallenge, v } from '@kit';

/** Half the size of each robot in metres. Robot 0 needs two strands, robot 4 needs all six. */
const SIZES = [0.055, 0.065, 0.075, 0.085, 0.095] as const;
const spot = (i: number) => (i - 2) * 0.2; // x of its place in the row behind the machine
const ROUNDS = [[2, 3], [0, 1], [3, 4]] as const; // robots to choose from: a heavy one, a light one that goes far up, a heavier one
const NEED = ROUNDS.length;
const BASKET = 2, HAND = 60, SCALE = 0.0012; // kilograms, newtons, metres of arrow per newton
const MOST = 6, GRIP = 0.36, STEP = 0.1, WHEEL = STEP / 2; // strands, x of the hand's rope, metres from strand to strand
const TOP = 1, BAR = 0.42, FLOOR = 0.03; // heights of the upper wheels, the lower wheels and the basket's floor
const START = 0.88, REACH = 0.78, SLACK = 0.01; // the hand's end of the rope: height, travel, looseness at rest
const strand = (i: number) => GRIP - i * STEP; // 0 is the hand's strand, 1 to 6 carry the basket
const range = Array.from({ length: MOST }, (_, i) => i + 1);

/** The one rope, from the hand over and under the wheels, with `n` strands on the basket. */
const rope = (n: number) => `<spatial name="rope${n}" group="3" limited="true" range="0 100" solreflimit=".004 1">
  <site site="grip"/>${range.slice(0, n).map((i) => `<site site="${i % 2 ? 'top' : 'low'}${i}a"/><site site="${i % 2 ? 'top' : 'low'}${i}b"/>`).join('')}
  <site site="${n % 2 ? 'low' : 'top'}_end${n}"/></spatial>`;
/** Wheel `i` leads the rope from strand `i - 1` to strand `i`. */
const wheel = (i: number, name: string, z: number) => `
  <geom class="ghost" type="cylinder" size="${WHEEL - 0.002} .012" euler="90 0 0" pos="${strand(i - 0.5)} 0 ${z}" mass=".01" material="brass"/>
  <geom class="ghost" type="cylinder" size=".012 .024" euler="90 0 0" pos="${strand(i - 0.5)} 0 ${z}" mass=".01" material="graphite"/>
  <site name="${name}${i}a" pos="${strand(i - 1)} 0 ${z}"/><site name="${name}${i}b" pos="${strand(i)} 0 ${z}"/>`;
const odd = range.filter((i) => i % 2), even = range.filter((i) => i % 2 === 0);

export default defineChallenge({
  hook: 'You can pull with 60 N. Some of these robots weigh five times as much.',
  goal: 'Choose the strands, then lift the robot to the green line. Three robots.',
  why: 'Cable robots use the same trick: a small motor lifts a big load, but must wind in more rope.',
  hints: ['Every strand on the basket pulls up as hard as your hand pulls down.', 'It does not move? Let go, and hang it on more strands.', 'More strands are lighter to pull, but eat more rope. Try one strand less when it runs out.'],
  simplified: 'The rope has no weight and the wheels no friction. Real pulleys lose a little force at every wheel.',
  camera: { from: [0.03, -1.8, 0.77], look: [0.03, 0, 0.52] },
  mat: { size: [1.1, 0.9] },
  controls: {
    hand: { type: 'grab', label: 'Pull the rope', bodies: { grip: 'Rope' }, maxForce: HAND, arrowScale: SCALE },
    strands: { type: 'slider', label: 'Strands', min: 1, max: MOST, value: 1, step: 1, keys: ['KeyA', 'KeyD'] },
  },

  // Armature (inertia without weight) gives the light handle a firm grip for the hand.
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <geom class="ghost" type="box" size=".41 .03 .014" pos=".03 .02 ${TOP + 0.07}" material="shell"/>
      ${[-0.36, 0.42].map((x) => `<geom class="ghost" type="box" size=".014 .03 ${TOP / 2 + 0.035}" pos="${x} .05 ${TOP / 2 + 0.035}" material="shell"/>`).join('')}
      ${odd.map((i) => wheel(i, 'top', TOP)
        + `<geom class="ghost" type="box" size=".008 .004 .035" pos="${strand(i - 0.5)} .02 ${TOP + 0.035}" material="graphite"/>`).join('')}
      ${even.map((i) => `<site name="top_end${i}" pos="${strand(i)} 0 ${TOP + 0.06}"/>`).join('')}
      <body name="basket">
        <joint name="lift" type="slide" axis="0 0 1" range="0 .5" solreflimit=".004 1" damping="90"/>
        <geom class="ghost" type="box" size=".28 .02 .012" pos="0 .02 ${BAR - 0.06}" mass=".5" material="sky"/>
        ${[-1, 1].map((side) => `<geom class="ghost" type="box" size=".01 .02 ${(BAR - 0.06 - FLOOR) / 2}" pos="${side * 0.27} .02 ${(BAR - 0.06 + FLOOR) / 2}" mass=".2" material="sky"/>`).join('')}
        <geom type="box" size=".28 .1 .01" pos="0 0 ${FLOOR - 0.01}" mass="${BASKET - 0.96}" material="wood" solref=".006 1"/>
        ${even.map((i) => wheel(i, 'low', BAR)
          + `<geom class="ghost" type="box" size=".008 .004 .035" pos="${strand(i - 0.5)} .02 ${BAR - 0.03}" mass="0" material="graphite"/>`).join('')}
        ${odd.map((i) => `<site name="low_end${i}" pos="${strand(i)} 0 ${BAR - 0.05}"/>`).join('')}
      </body>
      <body name="grip" pos="${GRIP} 0 ${START}" gravcomp="1">
        <joint name="grip" type="slide" axis="0 0 -1" range="0 ${REACH}" armature="1.5" damping="4"/>
        <geom class="ghost" type="capsule" size=".014" fromto="-.045 0 -.012 .045 0 -.012" mass=".1" material="player"/>
        <geom class="ghost" type="sphere" size=".02" mass=".05" material="player"/>
        <site name="grip"/>
      </body>
      ${SIZES.map((half, i) => `<body name="robot${i}" pos="${spot(i)} .36 ${half}"><freejoint/>
        <geom type="box" size="${half} ${half * 0.8} ${half}" mass="${5 + 6 * i}" material="shell" solref=".006 1"/>
        <geom class="ghost" type="box" size="${half * 0.6} ${half * 0.5} .006" pos="0 0 ${half}" mass=".001" material="graphite"/></body>`).join('')}
    </worldbody>
    <tendon>${range.map(rope).join('')}</tendon>
    <sensor>${range.map((n) => `<tendonlimitfrc name="pull${n}" tendon="rope${n}"/>`).join('')}</sensor>`),

  start({ sim, controls, rng, viz, hud, tell, sfx, hold }) {
    const hand = controls.hand.value, grip = sim.body('grip'), pulled = sim.joint('grip'), lift = sim.joint('lift');
    const robots = SIZES.map((half, i) => ({ half, body: sim.body(`robot${i}`) }));
    const faces = robots.map(({ body, half }) => viz.face(body, v(0, -half * 0.8 - 0.002, half * 0.15), half * 0.7));
    const ropes = range.map((n) => sim.tendon(`rope${n}`)), tight = ropes.map((r) => r.length), pull = range.map((n) => sim.sensor(`pull${n}`));
    const lines = Array.from({ length: MOST + 1 }, () => viz.line('signal', { width: 0.0045 }));
    const ups = range.map(() => viz.arrow('force', { scale: SCALE })), up = v(0, 0, 0);
    const weight = viz.arrow('force', { scale: SCALE, unit: 'N', labelAt: 'tail' }), down = v(0, 0, 0), from = v(-0.225, -0.05, 0);
    const goal = viz.zone('box', v(0.3, 0.02, 0.006), v(0, 0, 0)), high = viz.label('', 'goal'), side = v(0.3, 0, 0), steady = hold(1);
    const paid = viz.line('signal', { width: 0.003 }), won = viz.line('signal', { width: 0.003 }), paidCm = viz.label('', 'signal'), wonCm = viz.label('', 'signal');
    const gauge = hud.gauge({ label: 'Pull in the rope', unit: 'N', min: 0, max: 70, digits: 0, color: 'force' });
    const a = v(0, 0, 0), b = v(0, 0, 0), seat = v(0, 0, 0), middle = v(0, 0, 0), over = v(0, 0, BAR + 0.2);
    let done = 0, n = 1, stuck = 0;
    let who = -1, load = 0, height = 0; // the robot whose turn it is, newtons with the basket, metres to lift it
    let loaded = false; // in the basket
    let shared = 0; // strands that lifted the last robot
    const choose = () => {
      for (let i = 0; i < MOST; i++) sim.model.tendon_range[2 * ropes[i].id + 1] = i + 1 === n ? tight[i] + SLACK : 100;
    };
    choose();
    /** The robot whose turn it is goes back to its place, and the next one is another one. */
    const leave = () => {
      const { body, half } = robots[who];
      seat.x = spot(who);
      seat.y = 0.36;
      seat.z = half + 0.002;
      body.place(seat);
      loaded = false;
    };
    /** Another robot, weight and height. One number of strands fits, and never the one that is set now: with one less it is too heavy, with one more the rope runs out. */
    const enter = () => {
      const last = who, now = controls.strands.value;
      do who = rng.pick(ROUNDS[done]);
      while (who === last || who + 2 === now);
      const { body, half } = robots[who], strands = who + 2;
      load = HAND * strands - rng.range(25, 38);
      height = (REACH * rng.range(0.96, 0.98)) / (strands + 0.45);
      sim.model.body_mass[body.id] = load / 9.81 - BASKET;
      seat.x = seat.y = 0;
      seat.z = FLOOR + half + 0.002;
      body.place(seat);
      viz.puff(seat, undefined, { count: 8 });
      sfx('pop');
      high.text = `${(height * 100).toFixed(0)} cm`;
      loaded = true;
    };
    return {
      done: () => done, ready: () => loaded && lift.pos < 0.005, weight: () => load,
      step(dt) {
        hand.target.x = hand.point.x;
        hand.target.y = hand.point.y;
        const parked = lift.pos < 0.005 && hand.body === null && pulled.pos < 0.05;
        if (parked && !loaded && done < NEED) enter();
        controls.strands.enabled = parked;
        if (controls.strands.enabled && controls.strands.value !== n) {
          n = controls.strands.value;
          choose();
          sfx('tap');
        }
        if (!loaded) return;
        const trouble = lift.pos >= height || Math.abs(pulled.vel) > 0.02 || hand.body === null ? ''
          : pulled.pos > REACH - 0.01 ? 'All your rope is pulled in, and it still hangs too low. Each strand eats rope.'
            : hand.force.length() > 0.97 * HAND ? (n === 1 ? 'It does not move. One strand must carry it all.' : `It does not move. ${n} strands are not enough to share this load.`) : '';
        stuck = trouble ? stuck + dt : 0;
        if (stuck < 0.7) return;
        stuck = -4;
        tell(trouble);
        sfx('thud');
      },
      live(numbers) {
        numbers.n = n;
        numbers.h = Math.max(0, lift.pos);
        numbers.s = n * numbers.h;
        numbers.W = load;
        numbers.shared = shared;
        numbers.left = NEED - done;
      },
      progress() {
        if (done === NEED) return 1;
        const held = steady(loaded && lift.pos >= height);
        goal.fill = held;
        if (held < 1) return (done + held * 0.95) / NEED;
        viz.pop(`${load.toFixed(0)} N up!`, over, 'goal');
        sfx('ding');
        shared = n;
        done++;
        if (done < NEED) {
          leave();
          tell('Let go: another robot is next.');
        }
        return done / NEED;
      },
      frame() {
        const z = BAR + lift.pos, tension = Math.abs(pull[n - 1].value);
        for (let i = 0; i <= MOST; i++) {
          lines[i].visible = i <= n;
          if (i > n) continue;
          a.x = b.x = strand(i);
          a.z = i === 0 ? grip.pos.z : i === n && n % 2 ? z - 0.05 : z;
          b.z = i === n && n % 2 === 0 ? TOP + 0.06 : TOP;
          lines[i].set(a, b);
        }
        up.z = tension;
        for (let i = 1; i <= MOST; i++) {
          const arrow = ups[i - 1];
          arrow.visible = i <= n && tension > 1;
          if (!arrow.visible) continue;
          from.x = strand(i);
          from.z = z + 0.06;
          arrow.set(from, up);
        }
        from.x = -0.2; // beside the robot, so that its face stays visible
        from.z = z - 0.06;
        down.z = -(loaded ? load : 9.81 * BASKET);
        from.y = -0.13;
        weight.set(from, down);
        from.y = -0.05;
        gauge.set(tension);

        a.x = b.x = GRIP + 0.14;
        a.z = START;
        b.z = grip.pos.z;
        paid.visible = paidCm.visible = pulled.pos > 0.02;
        if (paid.visible) paid.set(a, b);
        paidCm.number(100 * pulled.pos, 'cm').at(middle.lerpVectors(a, b, 0.5), 0);
        a.x = b.x = -0.42;
        a.z = FLOOR;
        b.z = FLOOR + lift.pos;
        won.visible = wonCm.visible = lift.pos > 0.02;
        if (won.visible) won.set(a, b);
        wonCm.number(100 * lift.pos, 'cm').at(middle.lerpVectors(a, b, 0.5), 0);
        goal.visible = high.visible = loaded;
        goal.pos.z = side.z = FLOOR - 0.01 + height;
        high.at(side, 0);
        for (let i = 0; i < faces.length; i++) faces[i].mood = i !== who || !loaded ? 'calm' : stuck !== 0 ? 'worried' : lift.pos > 0.02 ? 'happy' : 'calm';
      },
    };
  },

  *solution(s) {
    s.say('One strand: your hand must carry all the weight.');
    yield s.until(() => s.run.ready());
    yield s.drag('hand', 'grip', [GRIP, 0, 0.6], 1);
    yield s.wait(1);
    yield s.drop('hand');
    for (const text of ['More strands share it. Now it is light, but the way is long.', 'A light robot, far up: fewer strands, or the rope runs out.', 'The heaviest: many strands, and rope for a small lift.']) {
      const before = s.run.done();
      yield s.until(() => s.run.ready() && s.controls.strands.enabled);
      s.say(text);
      yield s.set('strands', Math.ceil(s.run.weight() / HAND), 0.6);
      yield s.wait(0.6);
      yield s.drag('hand', 'grip', [GRIP, 0, 0.01], 2.2);
      yield s.until(() => s.run.done() > before);
      yield s.drop('hand');
    }
  },
});
