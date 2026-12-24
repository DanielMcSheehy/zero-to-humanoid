import { bench, defineChallenge, Quaternion } from '@kit';
import { GHOST, pin, rod, v, ZERO } from './l3a-linkages-rods.ts';

const HAND = 100; // N
const SCALE = 0.0007; // m per N, the same for hand and press
const TOP = 0.62, L = 0.2; // height of the upper pivot, length of each link
const BEND = 30, DEG = Math.PI / 180;
const RAM = 0.06; // height of the ram
const LOW = TOP - 2 * L - RAM; // the ram's face when the links are straight
const TABLE = 80; // mm, start height of the table
const PAD = 80000; // N/m, the stiff spring under the table's plate
const CRACK = 250; // N, for every nut
const NUTS = [0.031, 0.025, 0.037, 0.022, 0.034, 0.028].map((r, i) => ({ name: `nut_${i}_`, r })); // half their heights
const FIRST = 0, TO_CRACK = 3;

const KNEE = { x: L * Math.sin(BEND * DEG), z: TOP - L * Math.cos(BEND * DEG) };
const RAM_TOP = TOP - 2 * L * Math.cos(BEND * DEG);
const shelf = (i: number) => ({ x: 0.265 + 0.087 * (i % 3), y: i < 3 ? 0.075 : 0.175 });

/** Two half shells, held together by a weld until the nut cracks. A hidden box gives each a flat top and bottom. */
const half = (name: string, r: number, side: 1 | -1, x: number, y: number) => `
  <body name="${name}${side > 0 ? 'r' : 'l'}" pos="${x} ${y} ${0.05 + r}">
    <freejoint/>
    <geom type="ellipsoid" size="${0.8 * r} ${0.9 * r} ${r}" pos="${side * 0.35 * r} 0 0" mass=".02" material="wood"/>
    <geom type="box" size="${0.4 * r} ${0.6 * r} ${r}" pos="${side * 0.45 * r} 0 0" mass=".1" group="3" contype="1" conaffinity="1" solref=".004 1" solimp=".99 .999 .0005"/>
  </body>`;

export default defineChallenge({
  hook: `You push with ${HAND} N. A nut needs ${CRACK} N.`,
  goal: 'Set the table for the nut, then push the knee. One push per nut: crack three.',
  why: 'Clamps and grippers use this: a small motor holds with a huge force, but only at the end of the stroke.',
  hints: ['The press is only strong when the links are almost straight.', 'Table height plus nut height: that is where the top of the nut stands.', 'The ram stops at 160 mm. The top of the nut belongs 5 to 9 mm above that.'],
  camera: { from: [0.08, -1.6, 0.6], look: [0.08, 0, 0.34] },
  mat: { size: [1.2, 0.8] },
  controls: {
    hand: { type: 'grab', label: 'Push', bodies: { knee: 'Knee' }, maxForce: HAND, arrowScale: SCALE },
    table: { type: 'slider', label: 'Table height', min: 80, max: 140, value: TABLE, step: 1, unit: 'mm', keys: ['ArrowDown', 'ArrowUp'] },
  },
  mjcf: bench(`${GHOST}
    <worldbody>
      <body name="frame">
        <geom type="box" size=".13 .06 .012" pos="0 .03 .012" material="iron"/>
        <geom type="box" size=".03 .02 .34" pos="0 .11 .34" material="iron"/>
        <geom type="box" size=".07 .07 .05" pos="0 .06 ${TOP + 0.05}" material="shell"/>
      </body>
      <geom type="box" size=".13 .1 .025" pos=".352 .125 .025" material="stone" contype="1" conaffinity="1"/>
      <body name="knee" pos="${KNEE.x} 0 ${KNEE.z}" gravcomp="1">
        <joint name="knee" axis="0 1 0" pos="${-KNEE.x} 0 ${TOP - KNEE.z}" range="-2 ${BEND + 1}" damping="1.5" stiffness="4" armature=".02"/>
        ${rod(ZERO, { x: -KNEE.x, z: TOP - KNEE.z }, 0.012, 'steel', 0.2, 0.016)}
        ${pin({ x: -KNEE.x, z: TOP - KNEE.z }, 0, 0.035, 'graphite', 0.02)}
        <geom type="sphere" size=".032" pos="0 -.03 0" mass=".1" material="player"/>
        ${pin(ZERO, 0, 0.035, 'graphite', 0.02)}
        <body name="lower" gravcomp="1">
          <joint axis="0 1 0" damping=".02"/>
          ${rod(ZERO, { x: -KNEE.x, z: RAM_TOP - KNEE.z }, -0.012, 'steel', 0.2, 0.016)}
          <site name="low" pos="${-KNEE.x} 0 ${RAM_TOP - KNEE.z}"/>
        </body>
      </body>
      <body name="ram" pos="0 0 ${RAM_TOP}" gravcomp="1">
        <joint name="ram" type="slide" axis="0 0 1" damping="20" armature="2"/>
        ${pin(ZERO, 0, 0.035, 'graphite', 0.02)}
        <geom name="ram" type="box" size=".045 .04 .02" pos="0 0 ${0.02 - RAM}" mass=".5" material="sky" contype="1" conaffinity="1" solref=".004 1" solimp=".99 .999 .0005"/>
        <geom type="box" size=".022 .025 .02" pos="0 0 -.02" mass=".1" material="sky"/>
        <site name="ram"/><site name="face" pos="0 0 ${-RAM}"/>
      </body>
      <body name="table" pos="0 0 ${TABLE / 1000}" gravcomp="1">
        <joint name="table" type="slide" axis="0 0 1"/>
        <geom type="box" size=".07 .05 .008" pos="0 0 -.03" mass="4" material="player"/>
        <body name="pad" gravcomp="1">
          <joint name="pad" type="slide" axis="0 0 1" stiffness="${PAD}" damping="500"/>
          <geom name="pad" type="box" size=".06 .045 .006" pos="0 0 -.006" mass="1" material="graphite" contype="1" conaffinity="1" friction="1.5" solref=".004 1" solimp=".99 .999 .0005"/>
        </body>
      </body>
      ${NUTS.map(({ name, r }, i) => half(name, r, -1, shelf(i).x, shelf(i).y) + half(name, r, 1, shelf(i).x, shelf(i).y)).join('')}
    </worldbody>
    <contact>${NUTS.map(({ name }) => `<exclude body1="${name}l" body2="${name}r"/>`).join('')}</contact>
    <equality>
      <connect site1="low" site2="ram" solref=".004 1" solimp=".99 .999 .0005"/>
      ${NUTS.map(({ name }) => `<weld name="${name}" body1="${name}l" body2="${name}r" solref=".004 1" solimp=".99 .999 .0005"/>`).join('')}
    </equality>
    <actuator><position name="table" joint="table" kp="600000" dampratio="1"/></actuator>`),

  start({ sim, controls, viz, hud, rng, tell, sfx }) {
    const hand = controls.hand.value, knee = sim.joint('knee'), ram = sim.body('ram'), servo = sim.actuator('table'), pad = sim.geom('pad'), faceSite = sim.site('face');
    const nuts = NUTS.map((nut) => ({ ...nut, left: sim.body(`${nut.name}l`), right: sim.body(`${nut.name}r`), shell: sim.equality(nut.name) }));
    const face = viz.face(sim.body('frame'), v(0, -0.012, TOP + 0.055), 0.05);
    const press = viz.arrow('force', { scale: SCALE, unit: 'N', labelAt: 'tail' });
    const stop = viz.line('signal', { width: 0.004 }), stopText = viz.label(`Ram stops: ${Math.round(1000 * LOW)} mm`), size = viz.label('');
    const stopA = v(-0.12, -0.05, LOW), stopB = v(0.12, -0.05, LOW), textAt = v(-0.3, -0.05, LOW), sizeAt = v(0, -0.05, 0);
    const gauge = hud.gauge({ label: 'Press force', unit: 'N', min: 0, max: 400, color: 'force', goal: [CRACK, 400] });
    const seat = v(0, 0, 0), down = v(0, 0, 0), from = v(0, 0, 0), kick = v(0, 0, 0), whole = new Quaternion(); // both shells upright: a cracked nut may come back as a new one
    let which = FIRST, cracked = 0, pushes = 0, loaded = false, idle = 0.4, burst = 0;
    let pushed = false, judged = false, still = 0, force = 0, steady = 0, most = 0, over = 0; // the one push that every nut gets
    let met = 0, crackAt = 0, crackForce = 0; // angles of the links when the ram met the nut, and when it cracked

    /** This nut is done: cracked, or back on the shelf. The next one differs by 12 mm or more, so the same table never fits twice. */
    const next = () => {
      loaded = pushed = judged = false;
      still = force = steady = most = over = 0;
      which = rng.pick(NUTS.map((_, i) => i).filter((i) => Math.abs(NUTS[i].r - NUTS[which].r) > 0.0055));
    };
    const judge = () => {
      judged = true;
      cracked = Math.max(0, cracked - 1);
      sfx('thud');
      tell(most < 5 ? 'The links were straight before the ram touched the nut. Let go: another nut comes.'
        : knee.pos < (BEND - 2) * DEG ? `The ram met the nut with bent links: only ${Math.round(most)} N. Let go: another nut comes.`
        : `The ram met the nut too late to squeeze it: only ${Math.round(most)} N. Let go: another nut comes.`);
    };

    return {
      size: () => 2 * NUTS[which].r,
      cracked: () => cracked,
      loaded: () => loaded && !pushed,
      step(dt) {
        controls.table.enabled = !pushed; // first set up, then press
        hand.target.setY(hand.point.y).setZ(hand.point.z); // a push straight at the knee
        if (knee.vel > 0) knee.push(-3.5 * knee.vel); // a one-way damper: no slamming, but a quick way back
        const goal = (controls.table.value - TABLE) / 1000;
        servo.ctrl += Math.max(-0.12 * dt, Math.min(0.12 * dt, goal - servo.ctrl));

        const { left, right, r, shell } = nuts[which];
        // The two shells of a cracked nut fly off the table. Only then comes the next one.
        if (burst > 0) {
          burst -= dt;
          kick.x = 2.5;
          right.push(kick);
          kick.x = -2.5;
          left.push(kick);
          if (burst <= 0) next();
          return;
        }
        if (cracked === TO_CRACK) return;
        const open = hand.body === null && knee.pos < 3 * DEG && Math.abs(knee.vel) < 0.1 && ram.pos.z > RAM_TOP - 0.01;
        idle = loaded || !open ? 0.4 : idle - dt;
        if (idle <= 0) {
          seat.x = 0;
          seat.y = 0;
          seat.z = pad.pos.z + 0.007 + r;
          left.place(seat, whole);
          right.place(seat, whole);
          shell.active = true;
          loaded = true;
          met = 0;
          sfx('pop');
          viz.puff(seat, undefined, { count: 6 });
        }
        if (!loaded) return;

        force = sim.contactForce(ram, left) + sim.contactForce(ram, right);
        steady += (force - steady) * Math.min(1, dt / 0.15); // the first bump does not count as squeezing
        most = Math.max(most, steady);
        if (force > 5 && met === 0) met = BEND * DEG - knee.pos;
        if (!pushed && hand.body !== null && knee.pos > 5 * DEG) {
          pushed = true;
          pushes++;
        }
        over = force > CRACK ? over + dt : 0;
        if (over > 0.04 && !judged) {
          shell.active = false;
          burst = 0.05;
          crackAt = BEND * DEG - knee.pos;
          crackForce = force;
          seat.copy(left.pos).x = -0.05; // out from under the ram, which still presses
          left.place(seat);
          seat.x = 0.05;
          right.place(seat);
          viz.puff(faceSite.pos, undefined, { count: 12, size: 0.02, spread: 0.5 });
          viz.pop(`Crack! ${Math.round(force)} N`, v(-0.15, 0, LOW + 0.05), 'goal');
          sfx('pop');
          sfx('ding');
          cracked++;
          force = 0;
          if (cracked < TO_CRACK) tell('Let go. The next nut has another size.');
          return;
        }
        if (!pushed) return;
        still = Math.abs(knee.vel) < 0.05 ? still + dt : 0;
        if (!judged && (still > 0.6 || hand.body === null)) judge();
        if (!judged || !open) return;
        seat.set(shelf(which).x, shelf(which).y, 0.052 + r);
        left.place(seat);
        right.place(seat);
        next();
      },
      progress: () => cracked / TO_CRACK,
      live(n) {
        n.a = Math.max(BEND * DEG - knee.pos, DEG); // at the straight line itself the formula has no end
        n.F = HAND;
        n.P = n.F / (2 * Math.tan(n.a));
        n.need = CRACK;
        n.met = met;
        n.at = crackAt;
        n.force = crackForce;
        n.pushes = pushes;
      },
      frame() {
        gauge.set(force);
        down.z = -force;
        from.copy(faceSite.pos).setX(0.1).z += force * SCALE;
        press.set(from, down);
        stop.set(stopA, stopB);
        stopText.at(textAt);
        size.visible = loaded && !pushed;
        size.number(2000 * NUTS[which].r, 'mm nut');
        sizeAt.set(0.17, -0.05, pad.pos.z + 0.007 + NUTS[which].r);
        size.at(sizeAt);
        face.mood = burst > 0 || cracked === TO_CRACK ? 'happy' : judged ? 'worried' : 'calm';
      },
    };
  },

  *solution(s) {
    const why = ['Table plus nut: its top must end a little above the place where the ram stops.', 'Another size, another table. The ram should touch when the links are almost straight.', 'Same sum again.'];
    for (let i = 0; i < TO_CRACK; i++) {
      s.say(why[i]);
      yield s.until(() => s.run.loaded());
      yield s.set('table', Math.round((LOW + 0.007 - s.run.size()) * 1000), 1);
      yield s.wait(0.6);
      yield s.drag('hand', 'knee', [-0.15, 0, KNEE.z], 1.5);
      yield s.until(() => s.run.cracked() > i);
      yield s.wait(0.5);
      yield s.drop('hand');
    }
  },
});
