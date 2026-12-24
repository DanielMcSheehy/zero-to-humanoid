import { Quaternion } from 'three';
import { bench, defineChallenge, v } from '@kit';
import { HAND_SETUP, hoist, Hoist, parallelJaw, swingJaw } from './l8b-fingers-hands.ts';

const RING = 0.27, SLOTS = 8, BAD = [1, 4, 6]; // radius of the bottle ring; the slots of the red bottles
const TOP = 0.1; // height of the turning table
const BOTTLE = { r: 0.019, half: 0.045 };
const HANGS = { slide: 0.022, swing: 0.012 }; // m, from the middle of an open pad to its lowest edge
const SPEEDS = [0.42, 0.85, 1.25]; // rad/s, faster after every catch
const WORK = [0, TOP + 0.185] as const, BIN = 0.36; // x and z of the waiting hand; x of the bin
const SNAP = 0.45, LIFT = 0.12; // s from the tap to a firm grip; m
const angle = (slot: number) => ((slot + 0.5) / SLOTS) * 2 * Math.PI;

export default defineChallenge({
  hook: 'The bottles never stop. The open hand must not stand in their way.',
  goal: 'Snap all three red bottles off the turning table. Leave the good ones.',
  why: 'Swinging fingers open flat, out of the way, so parts can pass right under a waiting hand.',
  hints: ['Even wide open, sliding fingers hang down in the road.', 'The fingers need a moment to close: snap a little early.', 'Snap when the red bottle is about half a finger away.'],
  camera: { from: [0.02, -1.15, 0.62], look: [0.04, -0.08, 0.17] },
  mat: { size: [1, 0.85] },
  controls: {
    snap: { type: 'tap', label: 'Snap', key: 'Space' },
    jaws: { type: 'choice', label: 'Fingers', options: { slide: 'Sliding', swing: 'Swinging' }, value: 'slide', rebuild: true },
  },
  mjcf: ({ jaws }) => {
    const crane = hoist(jaws.value === 'slide' ? parallelJaw({ width: 0.075 }) : swingJaw({ fit: 2 * BOTTLE.r, pad: 0.026 }), { x: [0, BIN + 0.05], z: [WORK[1], WORK[1] + LIFT], at: WORK, posts: [-0.38, 0.5] });
    return bench(`${HAND_SETUP}
      <worldbody>
        <body pos="0 ${-RING} 0">${crane.body}</body>
        <body name="table" pos="0 0 ${TOP - 0.01}"><joint name="table" axis="0 0 1" armature=".5"/>
          <geom name="table" type="cylinder" size="${RING + 0.05} .01" mass="3" material="stone" friction=".5"/>
          <geom class="look" type="cylinder" size=".09 .012" material="graphite"/>
          ${Array.from({ length: SLOTS }, (_, i) => `<geom class="look" type="cylinder" size=".028 .0105" pos="${RING * Math.cos(angle(i))} ${RING * Math.sin(angle(i))} 0" material="shell"/>`).join('')}
        </body>
        <geom type="cylinder" size=".07 ${TOP / 2 - 0.012}" pos="0 0 ${TOP / 2 - 0.012}" material="graphite"/>
        ${Array.from({ length: SLOTS }, (_, i) => `<body name="b${i}" pos="${RING * Math.cos(angle(i))} ${RING * Math.sin(angle(i))} ${TOP + BOTTLE.half}"><freejoint/>
          <geom type="cylinder" size="${BOTTLE.r} ${BOTTLE.half}" mass=".12" friction=".5" solref=".004 1" material="${BAD.includes(i) ? 'rose' : 'mint'}"/>
          <geom name="cap${i}" class="look" type="cylinder" size=".011 .009" pos="0 0 ${BOTTLE.half + 0.009}" material="${BAD.includes(i) ? 'graphite' : 'shell'}"/></body>`).join('')}
        <body name="bin" pos="${BIN} ${-RING} .06">
          <geom type="box" size=".075 .04 .004" pos="0 0 -.056" material="iron"/>
          ${[-1, 1].map((s) => `<geom type="box" size=".004 .04 .035" pos="${s * 0.075} 0 -.025" material="iron"/><geom type="box" size=".075 .004 .035" pos="0 ${s * 0.04} -.025" material="iron"/>`).join('')}
        </body>
      </worldbody>${crane.sections}
      <actuator><velocity name="table" joint="table" kv="20"/></actuator>`);
  },
  start({ sim, controls, viz, hud, tell, fail, sfx }) {
    const crane = new Hoist(sim, WORK, 0.5), motor = sim.actuator('grip'), table = sim.actuator('table'), turn = sim.joint('table');
    const pads = [sim.geom('pad_left'), sim.geom('pad_right')], disc = sim.geom('table');
    const swing = controls.jaws.value === 'swing', upright = new Quaternion(), seat = v(0, 0, 0);
    const bottles = Array.from({ length: SLOTS }, (_, i) => ({ body: sim.body(`b${i}`), slot: i, bad: BAD.includes(i), gone: false, away: 0 }));
    const face = viz.face(sim.body('hand'), v(0, -0.032, 0.026), 0.032);
    const free = hud.gauge({ label: 'Room under the fingers', unit: 'mm', min: 0, max: 120, color: 'signal', goal: [100, 120] });
    const force = hud.gauge({ label: 'Grip', unit: 'N', min: 0, max: 16, color: 'force' });
    const lane = viz.zone('box', v(0.026, 0.026, 0.002), v(0, -RING, TOP + 0.001));
    let caught = 0, t = -1, told = 0, quiet = 0, held = -1, room = 0;
    let closes = NaN, first = 0, last = 0, slow = 0, speed = 0; // s the fingers took last time; m and m/s of the snaps that caught a bottle
    const early = bottles.map(() => 0);
    /** Metres of road between a bottle and the hand. */
    const ahead = ({ pos }: { pos: { x: number; y: number } }) => RING * (-Math.PI / 2 - Math.atan2(pos.y, pos.x));
    const start = angle(5);
    turn.pos = -Math.PI / 2 - start; // a good bottle comes first
    sim.forward();
    for (const { body, slot } of bottles) body.place(seat.set(RING * Math.cos(angle(slot) + turn.pos), RING * Math.sin(angle(slot) + turn.pos), TOP + BOTTLE.half));
    return {
      caught: () => caught,
      /** Seconds until this red bottle stands under the hand. */
      due: () => {
        let best = Infinity;
        for (const { bad, gone, body } of bottles) {
          if (!bad || gone) continue;
          let a = -Math.PI / 2 - Math.atan2(body.pos.y, body.pos.x);
          if (a < 0) a += 2 * Math.PI;
          best = Math.min(best, a / SPEEDS[Math.min(caught, 2)]);
        }
        return best;
      },
      step(dt) {
        table.ctrl += Math.max(-0.5 * dt, Math.min(0.5 * dt, SPEEDS[Math.min(caught, 2)] - table.ctrl));
        controls.snap.enabled = t < 0;
        if (controls.snap.value && t < 0) {
          t = 0;
          held = -1;
          closes = NaN;
          speed = turn.vel * RING;
          for (let i = 0; i < SLOTS; i++) early[i] = ahead(bottles[i].body);
          sfx('tap');
        }
        let x = 0, z = WORK[1], close = false;
        if (t >= 0) {
          t += dt;
          close = t < 2.9;
          if (t > SNAP) z += LIFT;
          if (t > 1.2 && held >= 0 && t < 3.4) x = BIN + (caught - 1) * 0.042;
          if (Number.isNaN(closes) && t < 1.2 && sim.contactForce(pads[0]) > 1 && sim.contactForce(pads[1]) > 1) closes = t;
          if (t > SNAP && held < 0 && t < 1.2) {
            for (let i = 0; i < SLOTS; i++) if (sim.touching(bottles[i].body, pads[0]) && sim.touching(bottles[i].body, pads[1]) && !sim.touching(bottles[i].body, disc)) held = i;
          }
          if (t > 1.2 && held < 0) { t = -1; tell('Missed. Watch how long the fingers take.'); }
          if (t > 3.4) {
            const { bad, body } = bottles[held];
            if (!bad) fail('That was a good bottle. Take only the red ones.');
            else if (!bottles[held].gone) {
              bottles[held].gone = true;
              last = Math.max(0, early[held]);
              if (caught === 0) { first = last; slow = speed; }
              caught++;
              viz.pop('Got it', body.pos, 'goal');
              sfx('ding');
              if (caught < 3) tell('The table turns faster now.');
            }
            t = held = -1;
            quiet = 5; // the next bottle often gets a knock: no reproach after a good catch
          }
        }
        motor.ctrl += Math.max(-120 * dt, Math.min(120 * dt, (close ? 12 : -5) - motor.ctrl));
        crane.to(x, z, dt);
        // Bottles that were knocked over go back to their place at the far side.
        for (let i = 0; i < SLOTS; i++) {
          const b = bottles[i], { x: bx, y: by, z: bz } = b.body.pos;
          if (b.gone || i === held) continue;
          const slot = angle(b.slot) + turn.pos;
          const off = Math.hypot(bx - RING * Math.cos(slot), by - RING * Math.sin(slot)) > 0.02 || Math.abs(bz - TOP - BOTTLE.half) > 0.01;
          if (!off) { b.away = 0; continue; }
          b.away += dt;
          if (told <= 0 && quiet <= 0 && held < 0 && (t < 0 || t > 1.2)) { told = 5; tell(swing ? 'The closing fingers hit it. Time the snap.' : 'The open fingers stand in the road.'); sfx('thud', 0.5); }
          if (b.away > 1 && Math.sin(slot) > 0.7) { b.body.place(seat.set(RING * Math.cos(slot), RING * Math.sin(slot), TOP + BOTTLE.half), upright); b.away = 0; }
        }
        told -= dt;
        quiet -= dt;
        room = pads[0].pos.z - TOP - (swing ? HANGS.swing : HANGS.slide);
      },
      progress: () => caught / 3,
      frame() {
        free.set(Math.max(0, room * 1000));
        force.set(sim.contactForce(pads[0]));
        lane.visible = t < 0;
        face.mood = t > SNAP && held >= 0 ? 'happy' : told > 3 ? 'worried' : 'calm';
      },
      live(n) {
        n.v = turn.vel * RING;
        if (!Number.isNaN(closes)) n.t = closes;
        n.t ??= 0;
        n.d = n.v * n.t;
        n.swings = swing ? 1 : 0;
        n.first = first;
        n.last = last;
        n.slow = slow;
        n.fast = speed;
        return n.t === 0 ? { unknown: ['t', 'd'] } : undefined;
      },
    };
  },
  *solution(s) {
    s.say('Sliding fingers hang in the road, even when open.');
    yield s.wait(4);
    s.say('Swinging fingers fold up. The bottles pass.');
    yield s.set('jaws', 'swing', 0.5);
    yield s.wait(1);
    for (let i = 0; i < 3; i++) {
      if (i === 1) s.say('Faster table: snap earlier.');
      yield s.until(() => s.run.due() < 0.3 && s.controls.snap.enabled);
      yield s.tap('snap');
      yield s.until(() => s.run.caught() > i);
    }
    yield s.wait(0.5);
  },
});
