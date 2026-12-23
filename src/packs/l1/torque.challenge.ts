import { Vector3 } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';

/** Bolts in the order they come: the torque (N·m) that makes them tight, and the size of the head. */
const BOLTS = [
  { x: -0.42, need: 12, r: 0.034 },
  { x: -0.16, need: 24, r: 0.045 },
  { x: 0.1, need: 4, r: 0.022 },
] as const;
const SNAP = 1.6; // times `need`: more than this breaks the bolt
const HAND = 60; // N
const RINGS = { near: 0.12, middle: 0.3, end: 0.5 } as const; // m from the bolt
const TURN = 45 / 57.3; // from loose to tight
const DECK = 0.14, LIFT = 0.12;
const LEVEL = DECK + 0.1; // height of the wrench when it is on a bolt

export default defineChallenge({
  hook: 'One hand, three bolts. The big one does not care how hard you pull.',
  goal: 'Drag a yellow ring to turn each bolt until it clicks, then let go.',
  why: 'A motor gives torque. The same motor pushes hard close to the joint and weakly at the end of a long arm.',
  hints: ['Pull a yellow ring clockwise, across the wrench, not along it.', 'Bolt will not move? Torque is force times distance: hold the wrench further out.', 'Big bolt: the end ring. Tiny bolt: the ring closest to it.'],
  camera: { from: [-0.05, -0.92, 1.6], look: [-0.06, 0, 0.1] },
  mat: { size: [1.5, 0.9] },
  controls: {
    hand: { type: 'grab', label: 'Pull', bodies: { end: 'End ring', middle: 'Middle ring', near: 'Near ring' }, maxForce: HAND, plane: 'level', arrowScale: 0.004 },
  },
  mjcf: bench(`
    <default><geom contype="0" conaffinity="0"/></default>
    <worldbody>
      <body name="robot" pos="${BOLTS[1].x} .02 ${DECK / 2}">
        <geom type="box" size=".38 .17 ${DECK / 2 - 0.01}" material="shell"/>
        <geom type="box" size=".35 .14 .012" pos="0 0 ${DECK / 2 - 0.01}" material="mint"/>
        <geom type="cylinder" size=".03 .04" pos="-.4 0 0" euler="0 90 0" material="graphite"/>
        <geom type="box" size=".09 .1 .085" pos="-.52 0 .02" material="shell"/>
        <geom type="capsule" size=".028" fromto="-.25 .2 0 .2 .26 0" material="sky"/>
        <geom type="capsule" size=".028" fromto="-.25 -.2 -.03 .2 -.24 -.03" material="sky"/>
      </body>
      ${BOLTS.map(({ x, r }, i) => `<body name="bolt_${i}" pos="${x} 0 ${DECK + 0.02}">
        <joint name="bolt_${i}" axis="0 0 -1" armature=".002" damping=".02"/>
        <geom type="cylinder" size="${r * 1.5} .005" pos="0 0 -.012" mass=".02" material="steel"/>
        ${[0, 60, 120].map((a) => `<geom name="hex_${i}_${a}" type="box" size="${r} ${r * 0.577} .018" euler="0 0 ${a}" mass=".02" material="brass"/>`).join('')}
      </body>`).join('')}
      <body name="tool" pos="${BOLTS[0].x} 0 ${DECK + 0.05}">
        <joint name="across" type="slide" axis="1 0 0" armature="50"/>
        <joint name="up" type="slide" axis="0 0 1" armature="50"/>
        <geom type="cylinder" size=".02 .03" pos="0 0 .03" mass=".1" material="graphite"/>
        <body name="wrench" pos="0 0 .05" euler="0 0 35">
          <joint name="wrench" axis="0 0 -1" armature=".25" damping=".6" frictionloss=".5" range="-3 80"/>
          <geom type="cylinder" size=".045 .016" mass=".1" material="steel"/>
          <geom type="capsule" size=".013" fromto="0 0 0 .53 0 0" mass=".2" material="steel"/>
          ${Object.entries(RINGS).map(([name, r]) => `<body name="${name}" pos="${r} 0 0">
            <geom type="cylinder" size=".034 .02" mass=".03" material="player"/>
          </body>`).join('')}
        </body>
      </body>
    </worldbody>
    <equality>${BOLTS.map((_, i) => `<joint name="socket_${i}" joint1="bolt_${i}" joint2="wrench" polycoef="0 1 0 0 0" active="false" solref=".004 1"/>`).join('')}</equality>
    <actuator><position name="across" joint="across" kp="20000" dampratio="1"/><position name="up" joint="up" kp="20000" dampratio="1"/></actuator>`),

  start({ sim, controls, viz, hud, tell, fail, sfx }) {
    const hand = controls.hand.value, wrench = sim.joint('wrench'), arm = sim.body('wrench');
    const across = sim.actuator('across'), up = sim.actuator('up');
    const bolts = BOLTS.map((b, i) => ({ ...b, label: `Needs ${b.need} N·m`, front: v(b.x, -0.24, DECK - 0.04), body: sim.body(`bolt_${i}`), socket: sim.equality(`socket_${i}`) }));
    const dof = sim.model.jnt_dofadr[wrench.id];

    const face = viz.face(sim.body('robot'), v(-0.52, -0.102, 0.02), 0.07);
    const twist = viz.twist('torque', { full: 32, radius: 0.11 }), reach = viz.line('signal', { measure: true });
    const need = viz.label('', 'torque');
    const gauge = hud.gauge({ label: 'Your torque', unit: 'N·m', min: 0, max: 32, digits: 1, color: 'torque' });
    const from = new Vector3(), to = new Vector3(), axis = new Vector3();
    const reaches = [0, 0, 0]; // m from the bolt, when each one clicked
    let turn = 0, tight = 0, torque = 0, clicked = false, moving = 0, stuck = 0;
    bolts[0].socket.active = true;

    return {
      turn: () => turn,
      clicked: () => clicked,
      step(dt) {
        torque = hand.body ? -((hand.point.x - arm.pos.x) * hand.force.y - (hand.point.y - arm.pos.y) * hand.force.x) : 0;

        if (moving > 0) { // up, across to the next bolt, down
          moving -= dt;
          const goal = turn < bolts.length ? bolts[turn].x - BOLTS[0].x : across.ctrl;
          up.ctrl += Math.max(-0.5 * dt, Math.min(0.5 * dt, (moving > 0.45 || turn === bolts.length ? LIFT : 0) - up.ctrl));
          if (moving < 1.1) across.ctrl += Math.max(-0.5 * dt, Math.min(0.5 * dt, goal - across.ctrl));
          wrench.push(-20 * wrench.pos - 4 * wrench.vel);
          if (moving > 0 || turn === bolts.length) return;
          controls.hand.enabled = true;
          bolts[turn].socket.active = true;
          tight = 0;
        }
        if (turn === bolts.length) return;

        // A bolt gets harder to turn the tighter it is. MuJoCo holds the wrench with this much dry friction.
        const { need, body } = bolts[turn];
        tight = Math.max(tight, need * Math.max(0, wrench.pos / TURN));
        sim.model.dof_frictionloss[dof] = 0.5 + tight;
        if (tight > need * SNAP) {
          sfx('pop');
          viz.puff(body.pos, undefined, { count: 10 });
          return fail('Snap! Too much torque. Let go at the click, or hold closer to the bolt.');
        }
        if (!clicked && tight >= need) {
          clicked = true;
          reaches[turn] = Math.hypot(hand.point.x - arm.pos.x, hand.point.y - arm.pos.y);
          sfx('ding');
          viz.pop('Click!', body.pos, 'goal');
          for (const a of [0, 60, 120]) viz.tint(`hex_${turn}_${a}`, QUANTITY.goal);
          tell('Click! Now let go.');
        }
        stuck = !clicked && hand.force.length() > 0.9 * HAND && Math.abs(wrench.vel) < 0.03 ? stuck + dt : Math.min(0, stuck + dt);
        if (stuck > 0.7) {
          stuck = -4;
          tell(HAND * Math.hypot(hand.point.x - arm.pos.x, hand.point.y - arm.pos.y) < need * 1.05 ? 'Stuck: full force, but little torque. Hold it further out.' : 'Stuck: pull across the wrench, not along it.');
        }
        if (clicked && !hand.body) {
          bolts[turn].socket.active = false;
          sim.model.dof_frictionloss[dof] = 0.1;
          controls.hand.enabled = false;
          clicked = false;
          moving = 1.5;
          turn++;
        }
      },
      progress: () => turn / bolts.length,
      live(n) {
        n.r = hand.body ? Math.hypot(hand.point.x - arm.pos.x, hand.point.y - arm.pos.y) : 0;
        n.T = Math.max(0, torque);
        n.F = n.r > 0.01 ? n.T / n.r : 0; // the part of the pull that goes across the wrench
        n.need = bolts[Math.min(turn, 2)].need;
        n.left = bolts.length - turn;
        n.far = reaches[1];
        n.near = reaches[2];
      },
      frame() {
        face.mood = clicked || turn === bolts.length ? 'happy' : stuck > 0 ? 'worried' : 'calm';
        gauge.set(Math.max(0, torque));
        need.visible = moving <= 0 && !clicked && turn < bolts.length;
        if (need.visible) need.at(bolts[turn].front).text = bolts[turn].label;
        reach.visible = twist.visible = hand.body !== null;
        if (!hand.body) return;
        from.copy(arm.pos).z += 0.035;
        reach.set(from, to.copy(hand.point).setZ(from.z));
        twist.set(from, axis.set(0, 0, -torque));
      },
    };
  },

  *solution(s) {
    s.say('60 N on the near ring: only 7 N·m. The bolt stays loose.');
    yield s.drag('hand', 'near', [-0.3, -0.4, LEVEL], 1);
    yield s.wait(1.2);
    yield s.drop('hand');
    for (const [ring, far, text] of [
      ['middle', 0.42, 'Further out, the same hand gives more torque.'],
      ['end', 0.62, 'A bigger bolt: hold the very end.'],
      ['near', 0.17, 'A tiny bolt: close by, so it cannot snap.'],
    ] as const) {
      const now = s.run.turn(), at = BOLTS[now].x;
      s.say(text);
      yield s.wait(0.3);
      yield s.drag('hand', ring, [at + far * 0.95, -far * 0.1, LEVEL], 0.8);
      yield s.drag('hand', ring, [at + far * 0.6, -far * 0.9, LEVEL], 1.8);
      yield s.until(() => s.run.clicked());
      yield s.drop('hand');
      yield s.wait(1.7);
    }
  },
});
