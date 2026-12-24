import { bench, defineChallenge } from '@kit';
import { GHOST, pin, rod, v, ZERO } from './l3a-linkages-rods.ts';

const HAND = 100; // N
const SCALE = 0.0007; // m per N, the same for hand and press
const TOP = 0.62, L = 0.2; // height of the upper pivot, length of each link
const BEND = 30, DEG = Math.PI / 180;
const RAM = 0.06; // height of the ram
const LOW = TOP - 2 * L - RAM; // the ram's face when the links are straight
const TABLE = 80; // mm, start height of the table
const PAD = 25000; // N/m, the stiff spring under the table's plate
const NUTS = [
  { name: 'a', r: 0.03, crack: 250 },
  { name: 'b', r: 0.021, crack: 250 },
  { name: 'c', r: 0.036, crack: 270 },
] as const;

const KNEE = { x: L * Math.sin(BEND * DEG), z: TOP - L * Math.cos(BEND * DEG) };
const RAM_TOP = TOP - 2 * L * Math.cos(BEND * DEG);
const shelf = (i: number) => ({ x: 0.27 + 0.09 * i, y: 0.12 });

/** Two half shells, held together by a weld until the nut cracks. A hidden box gives each a flat top and bottom. */
const half = (name: string, r: number, side: 1 | -1, x: number, y: number) => `
  <body name="${name}${side > 0 ? 'r' : 'l'}" pos="${x} ${y} ${0.05 + r}">
    <freejoint/>
    <geom type="ellipsoid" size="${0.8 * r} ${0.9 * r} ${r}" pos="${side * 0.35 * r} 0 0" mass=".02" material="wood"/>
    <geom type="box" size="${0.4 * r} ${0.6 * r} ${r}" pos="${side * 0.45 * r} 0 0" mass=".1" group="3" contype="1" conaffinity="1" solref=".004 1" solimp=".99 .999 .0005"/>
  </body>`;

export default defineChallenge({
  hook: `You push with ${HAND} N. The nut needs 250 N.`,
  goal: 'Set the table height, then push the knee straight. Crack all three nuts.',
  why: 'Clamps and grippers use this: a small motor holds with a huge force, but only at the end of the stroke.',
  hints: ['The press is only strong when the links are almost straight.', 'The nut should meet the ram just before the knee is straight.', 'Set the top of the nut about 14 mm above the dark line.'],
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
      <geom type="box" size=".14 .05 .025" pos=".36 .12 .025" material="stone" contype="1" conaffinity="1"/>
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
          <joint name="pad" type="slide" axis="0 0 1" stiffness="${PAD}" damping="250"/>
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

  start({ sim, controls, viz, hud, tell, sfx }) {
    const hand = controls.hand.value, knee = sim.joint('knee'), ram = sim.body('ram'), servo = sim.actuator('table'), pad = sim.geom('pad'), faceSite = sim.site('face');
    const nuts = NUTS.map((nut) => ({ ...nut, left: sim.body(`${nut.name}l`), right: sim.body(`${nut.name}r`), shell: sim.equality(nut.name) }));
    const face = viz.face(sim.body('frame'), v(0, -0.012, TOP + 0.055), 0.05);
    const press = viz.arrow('force', { scale: SCALE, unit: 'N', labelAt: 'tail' });
    const stop = viz.line('signal', { width: 0.004 }), stopText = viz.label('Ram stops here');
    const stopA = v(-0.12, -0.05, LOW), stopB = v(0.12, -0.05, LOW), textAt = v(-0.3, -0.05, LOW);
    const gauge = hud.gauge({ label: 'Press force', unit: 'N', min: 0, max: 400, color: 'force', goal: [250, 400] });
    const seat = v(0, 0, 0), down = v(0, 0, 0), from = v(0, 0, 0), kick = v(0, 0, 0);
    let turn = 0, loaded = false, force = 0, over = 0, idle = 0.4, stuck = 0, burst = 0;
    let met = 0, crackAt = 0, crackForce = 0; // angles of the links when the ram met the nut, when it cracked

    return {
      turn: () => turn,
      loaded: () => loaded,
      step(dt) {
        controls.table.enabled = hand.body === null; // first set up, then press
        hand.target.setY(hand.point.y).setZ(hand.point.z); // a push straight at the knee
        if (knee.vel > 0) knee.push(-3.5 * knee.vel); // a one-way damper: no slamming, but a quick way back
        const goal = (controls.table.value - TABLE) / 1000;
        servo.ctrl += Math.max(-0.08 * dt, Math.min(0.08 * dt, goal - servo.ctrl));

        // The two shells of a cracked nut fly off the table.
        if (burst > 0) {
          burst -= dt;
          kick.x = 2.5;
          nuts[turn - 1].right.push(kick);
          kick.x = -2.5;
          nuts[turn - 1].left.push(kick);
        }
        if (turn === nuts.length) return;
        const { left, right, r, crack, shell } = nuts[turn];
        const open = hand.body === null && knee.pos < 3 * DEG && Math.abs(knee.vel) < 0.1 && ram.pos.z > RAM_TOP - 0.01;
        idle = loaded || !open ? 0.4 : idle - dt;
        if (idle <= 0) {
          seat.x = 0;
          seat.y = 0;
          seat.z = pad.pos.z + 0.007 + r;
          left.place(seat);
          right.place(seat);
          loaded = true;
          sfx('pop');
          viz.puff(seat, undefined, { count: 6 });
        }
        force = loaded ? sim.contactForce(ram, left) + sim.contactForce(ram, right) : 0;
        if (loaded && force > 5 && met === 0) met = BEND * DEG - knee.pos;
        if (hand.body === null) met = 0;
        over = force > crack ? over + dt : 0;
        if (over > 0.04) {
          shell.active = false;
          burst = 0.05;
          seat.copy(left.pos).x = -0.05; // out from under the ram, which still presses
          left.place(seat);
          seat.x = 0.05;
          right.place(seat);
          viz.puff(faceSite.pos, undefined, { count: 12, size: 0.02, spread: 0.5 });
          viz.pop(`Crack! ${Math.round(force)} N`, v(-0.15, 0, LOW + 0.05), 'goal');
          sfx('pop');
          sfx('ding');
          crackAt = BEND * DEG - knee.pos;
          crackForce = force;
          loaded = false;
          over = force = stuck = 0;
          turn++;
          if (turn < nuts.length) tell(turn === 1 ? 'Let go. A smaller nut: set the table again.' : 'Let go. A big, harder nut: 270 N.');
          return;
        }
        const pushing = loaded && hand.body !== null && Math.abs(knee.vel) < 0.05 && hand.force.length() > 20;
        stuck = pushing ? stuck + dt : Math.min(0, stuck + dt);
        if (stuck > 0.6) {
          stuck = -4;
          tell(force < 5 ? 'Straight, but the ram never touches the nut. Raise the table.'
            : knee.pos < (BEND - 2) * DEG ? `Stuck with bent links: only ${Math.round(force)} N. Lower the table.`
            : `Straight, but only ${Math.round(force)} N of squeeze. Raise the table a little.`);
        }
      },
      progress: () => turn / nuts.length,
      live(n) {
        n.a = Math.max(BEND * DEG - knee.pos, DEG); // at the straight line itself the formula has no end
        n.F = HAND;
        n.P = n.F / (2 * Math.tan(n.a));
        n.need = turn < NUTS.length ? NUTS[turn].crack : 0;
        n.met = met;
        n.at = crackAt;
        n.force = crackForce;
      },
      frame() {
        gauge.set(force);
        down.z = -force;
        from.copy(faceSite.pos).setX(0.1).z += force * SCALE;
        press.set(from, down);
        stop.set(stopA, stopB);
        stopText.at(textAt);
        face.mood = burst > 0 || !loaded ? 'happy' : stuck !== 0 ? 'worried' : 'calm';
      },
    };
  },

  *solution(s) {
    s.say('The table is low: the links go straight and nothing happens.');
    yield s.until(() => s.run.loaded());
    yield s.drag('hand', 'knee', [-0.15, 0, KNEE.z], 1.5);
    yield s.wait(1.5);
    yield s.drop('hand');
    for (const [i, text] of ['Meet the nut just before the links are straight.', 'Smaller nut, higher table.', 'Big nut, lower table. Same trick.'].entries()) {
      s.say(text);
      yield s.set('table', Math.round((LOW + 0.014 - 2 * NUTS[i].r) * 1000), 1.5);
      yield s.until(() => s.run.loaded());
      yield s.wait(0.6);
      yield s.drag('hand', 'knee', [-0.15, 0, KNEE.z], 1.5);
      yield s.until(() => s.run.turn() > i);
      yield s.wait(0.6);
      yield s.drop('hand');
    }
  },
});
