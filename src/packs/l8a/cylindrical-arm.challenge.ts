import { DoubleSide, Mesh, MeshBasicMaterial, RingGeometry } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';
import type { JointRef } from '@kit';

const RAD = Math.PI / 180;
const NEAREST = 0.19, FARTHEST = 0.38, SLOT = 0.36; // metres from the post to the middle of the fork
const LEVELS = [0.14, 0.27, 0.4]; // top of the ledges
const RACKS = [180, 60, 0]; // degrees around the post
const KNOB = 0.08; // the yellow knob floats this far above the fork, so that it does not hide the tray
const HALF = 0.045, THIN = 0.004; // half sizes of a tray
/** Where the trays start and where they should go: rack, level. */
const FROM = [[0, 0], [0, 2]] as const, GOALS = [[1, 2], [2, 0]] as const;
const slot = (rack: number, level: number, up = 0) => v(SLOT * Math.cos(RACKS[rack] * RAD), SLOT * Math.sin(RACKS[rack] * RAD), LEVELS[level] + up);
const text = (p: { x: number; y: number; z: number }) => `${p.x.toFixed(4)} ${p.y.toFixed(4)} ${p.z.toFixed(4)}`;

const rack = (angle: number, i: number) => `<body name="rack${i}" euler="0 0 ${angle}">
  <geom type="box" size=".006 .056 .23" pos=".418 0 .23" material="shell"/><geom type="box" size=".055 .06 .006" pos=".365 0 .006" material="graphite"/>
  ${LEVELS.map((z) => [-1, 1].map((y) => `<geom type="box" size=".049 .009 .003" pos=".364 ${y * 0.044} ${z - 0.003}" material="mint" friction=".9"/>`).join('')).join('')}</body>`;
const tray = ([r, level]: readonly [number, number], i: number) => `<body name="tray${i}" pos="${text(slot(r, level, THIN))}" euler="0 0 ${RACKS[r]}"><freejoint/>
  <geom type="box" size="${HALF} ${HALF} ${THIN}" mass=".12" material="wood" friction=".9" priority="1" solref=".006 1"/>
  <geom type="cylinder" size=".014 .018" pos="-.016 0 .022" mass=".01" material="glass"/><geom type="cylinder" size=".012 .009" pos="-.016 0 .013" mass=".01" material="${i ? 'rose' : 'sky'}"/><geom type="cylinder" size=".011 .012" pos=".02 0 .016" mass=".01" material="brass"/></body>`;

/** Moves a servo command to its goal with limited speed and acceleration, so that nothing slides off the fork. */
class Glide {
  at: number;
  private speed = 0;
  private readonly top: number;
  private readonly accel: number;
  constructor(joint: JointRef, start: number, top: number, accel: number) {
    joint.pos = this.at = start;
    this.top = top;
    this.accel = accel;
  }
  step(goal: number, dt: number): number {
    const left = goal - this.at, wish = Math.sign(left) * Math.min(this.top, 0.95 * Math.sqrt(2 * this.accel * Math.abs(left)), Math.abs(left) / dt);
    this.speed += Math.max(-this.accel * dt, Math.min(this.accel * dt, wish - this.speed));
    return (this.at += this.speed * dt);
  }
}

const HIGH = 21; // cm, height of the fork at the start

export default defineChallenge({
  hook: 'One post, machines all around it. The boom reaches straight in.',
  goal: 'Carry both trays from the left rack to the green shelves.',
  why: 'Turn, height and reach give the hand its place. Such arms load wafers into machines that stand in a ring.',
  hints: [
    'Drag the fork over the floor: it turns and reaches. The slider moves it up and down.',
    'Go in below the tray, lift it off the shelf, then pull straight back out.',
    'Go in a little above the green shelf, lower the fork below it, pull out empty.',
  ],
  camera: { from: [0.1, -1.4, 1.02], look: [0, 0.04, 0.22] },
  mat: { size: [1.1, 0.9] },
  controls: {
    hand: { type: 'handle', label: 'Fork', at: [-0.2, 0, HIGH / 100 + KNOB], x: [-0.4, 0.4], y: [-0.25, 0.38] },
    height: { type: 'slider', label: 'Height', min: 9, max: 46, value: HIGH, step: 1, unit: 'cm', keys: ['KeyQ', 'KeyE'] },
  },
  mjcf: bench(`<default><default class="skin"><geom contype="0" conaffinity="0"/></default></default><worldbody>
    ${RACKS.map(rack).join('')}${FROM.map(tray).join('')}
    <body name="foot"><geom type="cylinder" size=".08 .012" pos="0 0 .012" material="graphite"/><geom class="skin" type="cylinder" size=".055 .03" pos="0 0 .05" material="mint"/></body>
    <body name="post" gravcomp="1"><joint name="turn" axis="0 0 1" armature=".05" damping=".5"/>
      <geom class="skin" type="cylinder" size=".022 .24" pos="0 0 .3" material="steel" mass="1"/><geom class="skin" type="cylinder" size=".03 .01" pos="0 0 .545" material="graphite" mass=".1"/>
      <body name="lift" gravcomp="1"><joint name="lift" type="slide" axis="0 0 1" range=".07 .48" limited="true" armature=".5" damping="5"/>
        <geom class="skin" type="cylinder" size=".042 .034" material="mint" mass=".8"/>
        <body name="boom" gravcomp="1"><joint name="reach" type="slide" axis="1 0 0" range="${NEAREST - 0.01} ${FARTHEST + 0.01}" limited="true" armature=".4" damping="5"/>
          <geom class="skin" type="box" size=".145 .014 .012" pos="-.205 0 0" material="sky" mass=".5"/>
          <geom type="box" size=".008 .03 .012" pos="-.062 0 0" material="graphite" mass=".08"/>
          ${[-1, 1].map((y) => `<geom type="box" size=".052 .006 .003" pos="-.004 ${y * 0.02} -.003" material="steel" mass=".03" friction=".9" solref=".006 1"/>`).join('')}
          <site name="fork"/>
        </body>
      </body>
    </body>
  </worldbody>
  <actuator><position name="turn" joint="turn" kp="300" kv="25" forcerange="-25 25"/><position name="lift" joint="lift" kp="5000" kv="220" forcerange="-60 60"/><position name="reach" joint="reach" kp="4000" kv="140" forcerange="-40 40"/></actuator>`),
  start({ sim, viz, hud, controls, tell, sfx, hold }) {
    const joints = (['turn', 'lift', 'reach'] as const).map((name) => sim.joint(name)), motors = joints.map((j) => sim.actuator(j.name)), { hand, height: level } = controls;
    const turn = new Glide(joints[0], Math.PI, 2.2, 7), lift = new Glide(joints[1], HIGH / 100, 0.3, 1.5), reach = new Glide(joints[2], NEAREST + 0.01, 0.35, 1.5);
    const fork = sim.site('fork'), boom = sim.body('boom'), floor = sim.geom('floor');
    const trays = FROM.map(([r, level], i) => ({ body: sim.body(`tray${i}`), home: slot(r, level, THIN + 0.002), quat: sim.body(`tray${i}`).quat.clone(), lost: 0 }));
    const goals = GOALS.map(([r, level]) => ({ zone: viz.zone('box', v(0.05, 0.05, 0.022), slot(r, level, 0.022)), at: slot(r, level, THIN), still: hold(0.4), fill: 0 }));
    const face = viz.face(sim.body('foot'), v(0, -0.058, 0.052), 0.032);
    const angle = hud.gauge({ label: 'Turn', unit: '°', min: -90, max: 270, color: 'signal' }), far = hud.gauge({ label: 'Reach', unit: 'cm', min: 0, max: 42, color: 'signal', digits: 1 });
    // The floor plan of everything the hand can reach: a ring, with a hole around the post.
    const ring = viz.add(new Mesh(new RingGeometry(NEAREST, FARTHEST, 72), new MeshBasicMaterial({ color: QUANTITY.player, transparent: true, opacity: 0.16, side: DoubleSide, depthWrite: false })));
    ring.position.z = 0.002;
    const height = viz.line('signal', { width: 0.004 }), radius = viz.line('signal', { width: 0.004 }), stem = viz.line('player', { width: 0.004, shadow: false }), a = v(0, 0, 0), b = v(0, 0, 0);
    const last = v(0, 0, 0); // where the last tray was delivered
    let goalTurn = Math.PI, outside = 0, blocked = 0;
    return {
      carries: (i: number) => sim.touching(trays[i].body, boom),
      still: () => Math.abs(joints[0].vel) + Math.abs(joints[1].vel) + Math.abs(joints[2].vel) < 0.01,
      step(dt) {
        const { x, y } = hand.value, wide = Math.hypot(x, y), r = Math.min(FARTHEST, Math.max(NEAREST, wide));
        if (wide > 0.03) {
          // Inverse kinematics of this arm: an angle, a distance and a height. The turn clicks in at each rack.
          let to = Math.atan2(y, x) / RAD;
          for (let i = 0; i < RACKS.length; i++) if (Math.abs(((to - RACKS[i] + 540) % 360) - 180) < 14) to = RACKS[i];
          goalTurn = to < -90 ? (to + 360) * RAD : to * RAD; // the cable stop is in front, on the left
        }
        // Like the real ones: pull in, turn, reach out.
        const swing = Math.abs(goalTurn - turn.at) > 0.1;
        motors[2].ctrl = reach.step(swing ? NEAREST : r, dt);
        if (!swing || reach.at < 0.23) motors[0].ctrl = turn.step(goalTurn, dt);
        motors[1].ctrl = lift.step(level.value / 100, dt);
        hand.value.z = joints[1].pos + KNOB; // the knob rides up and down with the fork
        const pushes = reach.at - joints[2].pos > 0.012 && Math.abs(joints[2].vel) < 0.02, lifts = lift.at - joints[1].pos > 0.008 && Math.abs(joints[1].vel) < 0.02;
        blocked = pushes || lifts ? blocked + dt : 0;
        if (blocked > 0.4) {
          blocked = -6;
          sfx('thud', 0.5);
          tell('Something is in the way. To take a tray, go in below it. To put one down, go in above the shelf.');
        }
        outside = wide > FARTHEST + 0.03 || wide < NEAREST - 0.05 ? outside + dt : 0;
        if (outside > 1.5) {
          outside = -8;
          tell(wide > FARTHEST ? 'The boom is all the way out.' : 'Too close to the post: the boom cannot pull in further.');
        }
        for (let i = 0; i < trays.length; i++) {
          const { body, home, quat } = trays[i];
          trays[i].lost = sim.touching(body, floor) || body.pos.z < 0.1 ? trays[i].lost + dt : 0;
          if (trays[i].lost < 0.6) continue;
          trays[i].lost = 0;
          body.place(home, quat);
          viz.puff(home, undefined, { count: 6 });
          sfx('thud');
          tell('Dropped! Lift the tray clear of the shelf before you pull back.');
        }
        for (let i = 0; i < goals.length; i++) {
          const goal = goals[i], before = goal.fill;
          let there = false;
          for (let k = 0; k < trays.length; k++) {
            const { body } = trays[k];
            there ||= Math.abs(body.pos.z - goal.at.z) < 0.004 && body.pos.distanceTo(goal.at) < 0.03 && !sim.touching(body, boom) && body.vel.length() < 0.02;
          }
          goal.zone.fill = goal.fill = goal.still(there);
          if (goal.fill === 1 && before < 1) {
            for (const { body } of trays) if (body.pos.distanceTo(goal.at) < 0.03) last.copy(body.pos);
            sfx('ding');
            viz.pop('Delivered!', goal.at, 'goal');
          }
        }
      },
      progress: () => (goals[0].fill + goals[1].fill) / 2,
      live(n) {
        n.a = joints[0].pos / RAD;
        n.r = joints[2].pos;
        n.h = joints[1].pos;
        n.x = n.r * Math.cos(joints[0].pos);
        n.y = n.r * Math.sin(joints[0].pos);
        n.x1 = last.x;
        n.y1 = last.y;
        n.h1 = last.z;
      },
      frame() {
        const { pos } = fork;
        angle.set(joints[0].pos / RAD);
        far.set(joints[2].pos * 100);
        height.set(a.set(pos.x, pos.y, 0.003), b.set(pos.x, pos.y, pos.z - 0.008));
        radius.set(a.set(0, 0, 0.006), b.set(pos.x, pos.y, 0.006));
        stem.set(pos, hand.value);
        face.mood = trays[0].lost + trays[1].lost > 0 ? 'dizzy' : goals[0].fill + goals[1].fill > 0 ? 'happy' : 'calm';
      },
    };
  },
  *solution(s) {
    const at = (r: number, distance: number) => [distance * Math.cos(RACKS[r] * RAD), distance * Math.sin(RACKS[r] * RAD), 0] as const;
    const settle = function* () {
      yield s.wait(0.15);
      yield s.until(() => s.run.still());
    };
    for (const i of [0, 1]) {
      const [[r, level], [toR, toLevel]] = [FROM[i], GOALS[i]], low = 100 * LEVELS[level] - 2, high = 100 * LEVELS[level] + 2, toLow = 100 * LEVELS[toLevel] - 2, toHigh = 100 * LEVELS[toLevel] + 2;
      s.say(i === 0 ? 'Down first, then straight in under the tray.' : 'The second tray stands higher. The same moves again.');
      yield s.all(s.set('hand', at(r, 0.2), 0.8), s.set('height', low, 0.8));
      yield* settle();
      yield s.set('hand', at(r, SLOT), 0.8);
      yield* settle();
      yield s.set('height', high, 0.4);
      yield* settle();
      yield s.set('hand', at(r, 0.2), 0.7);
      yield* settle();
      s.say('Turn on the post, and slide to the height of the green shelf.');
      yield s.all(s.set('hand', at(toR, 0.2), 0.6), s.set('height', toHigh, 0.6));
      yield* settle();
      s.say('Straight in, set it down, straight out.');
      yield s.set('hand', at(toR, SLOT), 0.8);
      yield* settle();
      yield s.set('height', toLow, 0.5);
      yield* settle();
      yield s.set('hand', at(toR, 0.2), 0.7);
      yield* settle();
    }
    yield s.wait(0.5);
  },
});
