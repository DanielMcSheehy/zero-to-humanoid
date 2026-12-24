import type { Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { aim, Gripper, openArm, parallelGripper, sixAxisArm } from '../../kits/arm/index.ts';

const FAR = 0.44; // the shoulders stand this far left and right of the middle
const POP = 16; // N that pull a plug out
const OWN = 3.7; // N that bottle and lamp resist with by themselves: weight, or friction on the table
const GRIP = 60; // N of each gripper: a quick pull must not slip off
const STIFF = 3280; // N/m of the seat of a plug, measured in this model
const ASKEW = Math.cos((35 * Math.PI) / 180), TIPPED = Math.cos((12 * Math.PI) / 180); // a plug jams when the pull, or the thing itself, leans more
/** Two things to open. `out` is the way the plug comes out, `park` where the thing waits before and after. */
const JOBS = [
  { thing: 'bottle', plug: 'cork', out: v(0, 0, 1), seat: v(0, 0, 0.215), park: v(-0.18, 0.27, 0) },
  { thing: 'lamp', plug: 'plug', out: v(1, 0, 0), seat: v(0.075, 0, 0.085), park: v(0.18, 0.27, 0) },
] as const;
const [left, right] = [
  sixAxisArm({ name: 'left', pos: [-FAR, 0, 0], tool: parallelGripper({ name: 'gripL', force: GRIP }) }),
  sixAxisArm({ name: 'right', pos: [FAR, 0, 0], yaw: 180, tool: parallelGripper({ name: 'gripR', force: GRIP }) }),
];
const at = (p: Vector3, q?: Vector3) => `${p.x + (q?.x ?? 0)} ${p.y + (q?.y ?? 0)} ${p.z + (q?.z ?? 0)}`;
const ORIGIN = v(0, 0, 0);

export default defineChallenge({
  hook: 'Try to open a bottle with one hand. Now try with two.',
  goal: 'Pull the cork out of the bottle, then the plug out of the lamp.',
  why: 'Most jobs at home need a second hand that holds still, so humanoids have two arms that work together.',
  hints: ['With one hand the whole bottle comes along. Something must hold it.', 'Left hand: grip the bottle low. Right hand: grip the cork from above and pull up.', 'The lamp: hold it with the left hand. Grip the plug from above and pull to the right.'],
  simplified: 'Cork and plug sit on a stiff spring that lets go after 0.15 s at 16 N. The hands keep their angle by themselves.',
  camera: { from: [0, -1.5, 0.62], look: [0, 0, 0.27] },
  mat: { size: [1, 0.6], grid: 0.1 },
  controls: {
    left: { type: 'handle', label: 'Left hand', at: [-0.24, 0, 0.16], x: [-0.36, 0.08], z: [0.05, 0.4] },
    right: { type: 'handle', label: 'Right hand', at: [0.16, 0, 0.42], x: [-0.15, 0.32], z: [0.14, 0.5] },
    gripL: { type: 'toggle', label: 'Left grip', key: 'KeyQ' },
    gripR: { type: 'toggle', label: 'Right grip', key: 'KeyE' },
  },
  mjcf: bench(`${left.xml}${right.xml}<default><default class="ghost"><geom contype="0" conaffinity="0"/></default><default class="thing"><geom friction=".5" solref=".006 1"/></default></default>
    <worldbody>
      <body name="head" pos="0 .2 .5"><geom class="ghost" type="box" size=".1 .06 .07" material="shell"/><geom class="ghost" type="capsule" size=".025" fromto="0 .01 -.06 0 .01 -.5" material="graphite"/>
        <geom class="ghost" type="capsule" size=".025" fromto="${-FAR} .01 -.36 ${FAR} .01 -.36" material="graphite"/></body>
      <body name="bottle" pos="${at(ORIGIN)}"><freejoint/>
        <geom class="thing" type="box" size=".031 .031 .07" pos="0 0 .07" mass=".35" material="mint"/><geom class="thing" type="cylinder" size=".014 .02" pos="0 0 .16" mass=".03" material="mint"/></body>
      <body name="cork" pos="${at(JOBS[0].seat)}"><freejoint/>
        <geom class="thing" type="box" size=".02 .017 .026" mass=".03" material="wood"/><geom class="ghost" type="cylinder" size=".009 .02" pos="0 0 -.04" mass=".005" material="wood"/></body>
      <body name="lamp" pos="${at(JOBS[1].park)}"><freejoint/>
        <geom class="thing" type="box" size=".045 .03 .055" pos="-.015 0 .055" mass=".35" material="rose"/><geom class="ghost" type="cylinder" size=".006 .04" pos="-.035 0 .15" mass=".01" material="steel"/><geom name="bulb" class="ghost" type="sphere" size=".03" pos="-.035 0 .205" mass=".01" material="glass"/></body>
      <body name="plug" pos="${at(JOBS[1].park, JOBS[1].seat)}"><freejoint/>
        <geom class="thing" type="box" size=".026 .017 .02" mass=".03" material="graphite"/><geom class="ghost" type="box" size=".014 .003 .003" pos="-.036 .008 0" mass=".002" material="brass"/><geom class="ghost" type="box" size=".014 .003 .003" pos="-.036 -.008 0" mass=".002" material="brass"/></body>
    </worldbody>
    <contact><exclude body1="bottle" body2="cork"/><exclude body1="lamp" body2="plug"/></contact>
    <equality><weld name="cork" body1="bottle" body2="cork" solref=".01 1" solimp=".9 .9 .001"/><weld name="plug" body1="lamp" body2="plug" solref=".01 1" solimp=".9 .9 .001"/></equality>`, { memory: '8M' }),
  start({ sim, viz, hud, controls, tell, sfx, hold }) {
    const arms = [openArm({ sim, viz }, left), openArm({ sim, viz }, right)], grips = [new Gripper(sim, 'gripL'), new Gripper(sim, 'gripR')];
    const knobs = [controls.left, controls.right], toggles = [controls.gripL, controls.gripR];
    // The left hand reaches in from the side, the right hand from above. Both close across the depth of the picture.
    const palms = [v(0.09, 0, 0), v(0, 0, -0.09)], aims = [v(0, 0, 0), v(0, 0, 0)]; // from each knob to the fingertips
    const turns = [aim(v(1, 0, 0), undefined, v(0, 0, 1)), aim(v(0, 0, -1), undefined, v(1, 0, 0))];
    arms.forEach((arm, i) => {
      arm.place(arm.solve(aims[i].addVectors(knobs[i].value, palms[i]), turns[i]).q.slice());
      arm.handSpeed = 0.45;
    });
    const jobs = JOBS.map((job) => ({ ...job, body: sim.body(job.thing), top: sim.body(job.plug), weld: sim.equality(job.plug) }));
    const upright = jobs[0].body.quat.clone(), face = viz.face(sim.body('head'), v(0, -0.062, 0), 0.07);
    const gauge = hud.gauge({ label: 'Pull on the cork or plug', unit: 'N', min: 0, max: 60, color: 'force', goal: [POP, 60] });
    const works = viz.arrow('force', { scale: 0.007, unit: 'N' }), holds = viz.arrow('force', { scale: 0.007 });
    const lines = arms.map(() => viz.line('danger', { width: 0.003 }));
    const loose = hold(0.15); // a knock is not enough
    const p = v(0, 0, 0), axis = v(0, 0, 0), arrow = v(0, 0, 0);
    let turn = 0, rest = 0, alone = 0, pull = 0, waits = 0, lost = 0, jammed = 0, tight = false, hands = 0, most = 0;
    const put = (job: (typeof jobs)[number], where: Vector3) => {
      job.body.place(where, upright);
      job.top.place(p.copy(where).add(job.seat), upright);
      viz.puff(p, undefined, { count: 8 });
      sfx('pop');
    };
    /** Both hands are well away from the middle, so that something can be put there. */
    const clear = () => arms.every((arm) => Math.hypot(arm.tip.pos.x, arm.tip.pos.z - 0.1) > 0.17);
    return {
      turn: () => turn,
      ready: () => rest === 0,
      holds: (i: 0 | 1) => turn < 2 && (grips[i].holds(jobs[turn].body) || grips[i].holds(jobs[turn].top)),
      pull: () => pull,
      step(dt) {
        for (let i = 0; i < 2; i++) {
          arms[i].toHand(aims[i].addVectors(knobs[i].value, palms[i]), turns[i]);
          arms[i].step();
          grips[i].target = toggles[i].value ? 0 : grips[i].width;
        }
        pull = 0;
        if (turn === jobs.length) return;
        const job = jobs[turn];
        if (rest > 0) { // the last thing is open: make room for the next one
          rest = Math.max(1e-6, rest - dt);
          if (rest > 1e-6) return;
          if (!clear()) {
            if ((waits += dt) > 1.5) {
              tell('Move both hands apart, to make room for the lamp.');
              waits = -4;
            }
            return;
          }
          put(jobs[turn - 1], jobs[turn - 1].park);
          put(job, ORIGIN);
          rest = 0;
          return;
        }
        const { body, top, weld } = job;
        axis.copy(job.out).applyQuaternion(body.quat);
        p.copy(job.seat).applyQuaternion(body.quat).add(body.pos).sub(top.pos);
        pull = Math.max(0, p.dot(axis) * -STIFF);
        const straight = pull > ASKEW * STIFF * p.length() && axis.dot(job.out) > TIPPED;
        const working = grips[0].holds(top) || grips[1].holds(top), holding = grips[0].holds(body) || grips[1].holds(body);
        hands = holding ? 2 : working ? 1 : 0;
        most = pull;
        jammed = working && holding && pull > POP && !straight ? jammed + dt : Math.min(0, jammed + dt);
        if (jammed > 0.3) {
          jammed = -5;
          sfx('thud', 0.4);
          tell(turn === 0 ? 'It tips and jams. Grip again and pull straight up, the way the cork sits.' : 'It tips and jams. Grip again and pull to the right, the way the pins point.');
        }
        if (loose(working && holding && straight && pull > POP) === 1) {
          loose(false);
          tight = false;
          weld.active = false;
          sfx('ding');
          viz.pop('Pop!', top.pos, 'goal');
          turn++;
          rest = 1.2;
          return;
        }
        if (working && holding && pull > POP / 2) tight = true;
        else if (!toggles[0].value || !toggles[1].value) tight = false;
        else if (tight && !(working && holding)) {
          tight = false;
          if (jammed >= 0) tell('A hand slipped off. Open it, grip again and pull more slowly.');
        }
        const moved = Math.hypot(body.pos.x, body.pos.z);
        alone = working && !holding && moved > 0.03 ? alone + dt : 0;
        if (alone > 0.25) {
          tell(turn === 0 ? 'The whole bottle comes along! Let the other hand hold it.' : 'The lamp just slides along! Let the other hand hold it.');
          alone = -6;
        }
        const gone = !working && !holding && (Math.abs(body.pos.y) > 0.05 || moved > 0.25 || p.set(0, 0, 1).applyQuaternion(body.quat).z < 0.9);
        lost = gone ? lost + dt : 0;
        if (lost > 2.5 && lost - dt <= 2.5) tell(`Knocked over. Move both hands away, and the ${job.thing} stands up again.`);
        if (lost > 0.7 && clear()) {
          put(job, ORIGIN);
          lost = 0;
        }
      },
      progress: () => turn / jobs.length,
      live(n) {
        // What no hand holds, the thing must hold by itself.
        n.F = pull;
        n.W = hands === 2 ? Math.min(pull, OWN) : pull;
        n.H = n.F - n.W;
        n.hands = rest > 0 ? 0 : hands;
        n.lamp = turn;
        n.most = most;
      },
      frame() {
        gauge.set(pull);
        works.visible = holds.visible = false;
        if (turn < jobs.length && pull > 1) {
          const { top, body } = jobs[turn];
          works.set(p.copy(top.pos).setY(-0.05), arrow.copy(axis).multiplyScalar(pull));
          if (grips[0].holds(body) || grips[1].holds(body)) holds.set(p.copy(body.pos).addScaledVector(axis, -0.02).setY(-0.05).setZ(turn === 0 ? body.pos.z + 0.13 : body.pos.z + 0.055), arrow.negate());
        }
        for (let i = 0; i < 2; i++) {
          if (arms[i].miss > 0.01) lines[i].set(arms[i].tip.pos, aims[i]);
          else lines[i].hide();
        }
        if (turn === jobs.length) viz.tint('bulb', 0x7c8796);
        face.mood = turn === jobs.length || rest > 0 ? 'happy' : alone > 0 || lost > 0 ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    // The knobs sit on the palms, 9 cm behind the fingertips.
    s.say('One hand alone: it grips the cork and pulls.');
    yield s.set('right', [0, 0, 0.41], 0.8);
    yield s.set('right', [0, 0, 0.305], 0.7);
    yield s.set('gripR', true);
    yield s.wait(0.4);
    yield s.set('right', [0, 0, 0.41], 1);
    yield s.wait(0.6);
    s.say('Everything comes along. So put it back, and hold it with the other hand.');
    yield s.set('right', [0, 0, 0.307], 1);
    yield s.wait(0.3);
    yield s.set('left', [-0.21, 0, 0.075], 0.8);
    yield s.set('left', [-0.09, 0, 0.075], 0.8);
    yield s.wait(0.3);
    yield s.set('gripL', true);
    yield s.wait(0.5);
    yield s.set('right', [0, 0, 0.45], 1);
    yield s.until(() => s.run.turn() > 0);
    s.say('Open the hands and make room.');
    yield s.all(s.set('gripL', false), s.set('gripR', false, 0.4));
    yield s.all(s.set('left', [-0.31, 0, 0.09], 0.9), s.set('right', [0.2, 0, 0.39], 0.9));
    yield s.until(() => s.run.ready());
    s.say('This plug comes out sideways. Again one hand holds and the other pulls.');
    yield s.all(s.set('left', [-0.11, 0, 0.06], 1.2), s.set('right', [0.08, 0, 0.29], 0.9));
    yield s.set('right', [0.08, 0, 0.177], 0.7);
    yield s.wait(0.4);
    yield s.all(s.set('gripL', true), s.set('gripR', true));
    yield s.wait(0.5);
    yield s.set('right', [0.25, 0, 0.177], 1.2);
    yield s.until(() => s.run.turn() > 1);
  },
});
