import { Quaternion, Vector3 } from 'three';
import { bench, defineChallenge, heat, v } from '@kit';
import { bar, DEG, GHOST, ramp, text } from './l8a-parallel-parts.ts';

const P = { y: -0.25, z: 0.42 }; // the point that every boom direction goes through
const MOUTH = 0.6, SEAT = 0.77; // m from there to an oven's mouth and to the middle of its casting
const START = 0.42; // m, reach at the start
const HOLE = 0.055, CAST = 0.028, STUB = 0.022; // half sizes
/** Degrees to the right and up. */
const OVENS = [{ turn: -36, tilt: 20 }, { turn: 4, tilt: -14 }, { turn: 42, tilt: 9 }];
const TANK = { x: -0.46, y: -0.17, top: 0.17, half: 0.095 };

const facing = (turn: number, tilt: number) => new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -turn * DEG)
  .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), tilt * DEG));
const ray = (turn: number, tilt: number, far: number) => new Vector3(0, far, 0).applyQuaternion(facing(turn, tilt)).add(new Vector3(0, P.y, P.z));
const pose = (turn: number, tilt: number, far: number) => {
  const q = facing(turn, tilt);
  return `pos="${text(ray(turn, tilt, far).toArray())}" quat="${[q.w, q.x, q.y, q.z].map((n) => n.toFixed(6)).join(' ')}"`;
};
const oven = ({ turn, tilt }: { turn: number; tilt: number }, i: number) => {
  const foot = ray(turn, tilt, MOUTH + 0.14), wall = 0.0125, mid = HOLE + wall;
  return `<body name="oven${i}" ${pose(turn, tilt, MOUTH)}>
      ${[-mid, mid].map((z) => `<geom type="box" size="${HOLE + 2 * wall} .13 ${wall}" pos="0 .13 ${z}" material="${z > 0 ? 'glass' : 'stone'}" friction=".2"/>`).join('')}
      ${[-mid, mid].map((x) => `<geom type="box" size="${wall} .13 ${HOLE}" pos="${x} .13 0" material="stone" friction=".2"/>`).join('')}
      <geom name="fire${i}" type="box" size="${HOLE + 2 * wall} .01 ${HOLE + 2 * wall}" pos="0 .27 0" material="stone"/>
    </body>
    <geom class="ghost" type="cylinder" size=".03 ${(foot.z - 0.07) / 2}" pos="${foot.x} ${foot.y} ${(foot.z - 0.07) / 2}" material="iron"/>
    <body name="cast${i}" ${pose(turn, tilt, SEAT)}><freejoint/>
      <geom name="cast${i}" type="box" size="${CAST} ${CAST} ${CAST}" mass=".5" friction=".2" material="steel"/>
      <geom name="stub${i}" type="cylinder" size=".014 ${STUB / 2}" pos="0 ${-CAST - STUB / 2} 0" euler="90 0 0" mass=".05" material="iron"/>
    </body>`;
};

export default defineChallenge({
  hook: 'It turns, it tilts, and it slides its boom straight out.',
  goal: 'Fetch all three hot castings and drop them in the water tank.',
  why: 'The first factory robot, Unimate, was built this way. A straight boom reaches deep into hot machines.',
  hints: ['Pull the boom in, then aim the line into an oven. It turns green when the aim is right.', 'Aim with Turn and Tilt. Then use only Reach, in and out again.', 'Ovens at about -36, 4 and 42 degrees. The tank is far to the left, a little down.'],
  simplified: 'The gripper takes and drops a casting by itself. The heat is only a colour.',
  camera: { from: [0.05, -2, 1.45], look: [0, 0.06, 0.3] },
  mat: { size: [1.3, 1.1] },
  controls: {
    turn: { type: 'slider', label: 'Turn', min: -100, max: 60, value: 20, step: 1, unit: '°', keys: ['ArrowLeft', 'ArrowRight'] },
    tilt: { type: 'slider', label: 'Tilt', min: -30, max: 35, value: 0, step: 1, unit: '°', keys: ['ArrowDown', 'ArrowUp'] },
    reach: { type: 'slider', label: 'Reach', min: 36, max: 78, value: 100 * START, step: 1, unit: 'cm', keys: ['KeyQ', 'KeyE'] },
  },
  mjcf: bench(`${GHOST}
    <worldbody>
      <body name="robot" pos="0 ${P.y} 0">
        <geom class="ghost" type="box" size=".13 .12 .02" pos="0 0 .02" material="iron"/>
        <geom class="ghost" type="box" size=".1 .09 .11" pos="0 0 .15" material="shell"/>
      </body>
      <body name="turret" pos="0 ${P.y} ${P.z}">
        <joint name="turn" axis="0 0 -1" armature=".3" ref="0"/>
        <geom class="ghost" type="cylinder" size=".075 .02" pos="0 0 -.14" mass="2" material="graphite"/>
        <geom class="ghost" type="box" size=".012 .04 .075" pos=".058 0 -.05" mass=".5" material="graphite"/><geom class="ghost" type="box" size=".012 .04 .075" pos="-.058 0 -.05" mass=".5" material="graphite"/>
        <body name="housing">
          <joint name="tilt" axis="1 0 0" armature=".3"/>
          <geom class="ghost" type="box" size=".04 .15 .035" mass="2" material="sky"/>
          <geom class="ghost" type="cylinder" size=".024 .075" euler="0 90 0" mass=".3" material="graphite"/>
          <body name="boom">
            <joint name="reach" type="slide" axis="0 1 0" armature="1"/>
            ${[-0.018, 0.018].map((x) => bar([x, -0.2, 0], [x, START - 0.03, 0], 0.01, 'steel', 0.3)).join('')}
            <geom type="capsule" size=".026" fromto="0 .1 0 0 ${START - 0.05} 0" group="3" mass=".01" friction=".2"/>
            <geom name="palm" type="cylinder" size=".027 .014" pos="0 ${START - 0.014} 0" euler="90 0 0" mass=".3" friction=".2" material="graphite"/>
            <site name="tip" pos="0 ${START} 0"/>
          </body>
        </body>
      </body>
      ${OVENS.map(oven).join('')}
      <body pos="${TANK.x} ${TANK.y} 0">
        ${[-1, 1].map((s) => `<geom type="box" size=".008 ${TANK.half} ${TANK.top / 2}" pos="${s * TANK.half} 0 ${TANK.top / 2}" material="mint"/><geom type="box" size="${TANK.half} .008 ${TANK.top / 2}" pos="0 ${s * TANK.half} ${TANK.top / 2}" material="mint"/>`).join('')}
        <geom class="ghost" type="box" size="${TANK.half - 0.008} ${TANK.half - 0.008} .005" pos="0 0 .006" material="sky"/><geom class="ghost" type="box" size="${TANK.half - 0.008} ${TANK.half - 0.008} .065" pos="0 0 .075" material="glass"/>
      </body>
    </worldbody>
    <equality>${OVENS.map((_, i) => `<weld name="seat${i}" body1="oven${i}" body2="cast${i}" solref=".01 1"/><weld name="hold${i}" body1="boom" body2="cast${i}" active="false" solref=".006 1"/>`).join('')}</equality>
    <actuator>
      <position name="turn" joint="turn" kp="1200" dampratio="1" forcerange="-60 60"/>
      <position name="tilt" joint="tilt" kp="2500" dampratio="1" forcerange="-80 80"/>
      <position name="reach" joint="reach" kp="6000" dampratio="1" forcerange="-60 60"/>
    </actuator>`),

  start({ sim, controls, viz, tell, sfx }) {
    const turn = sim.actuator('turn'), tilt = sim.actuator('tilt'), reach = sim.actuator('reach');
    const turned = sim.joint('turn'), tilted = sim.joint('tilt'), out = sim.joint('reach');
    const palm = sim.geom('palm'), tip = sim.site('tip'), housing = sim.body('housing');
    const casts = OVENS.map((_, i) => sim.body(`cast${i}`)), stubs = OVENS.map((_, i) => sim.geom(`stub${i}`));
    const seats = OVENS.map((_, i) => sim.equality(`seat${i}`)), holds = OVENS.map((_, i) => sim.equality(`hold${i}`));
    const face = viz.face(sim.body('robot'), v(0, -0.092, 0.16), 0.07);
    const aim = viz.line('signal', { width: 0.004, shadow: false }), good = viz.line('goal', { width: 0.008, shadow: false });
    const over = viz.zone('box', v(TANK.half - 0.01, TANK.half - 0.01, 0.06), v(TANK.x, TANK.y, TANK.top + 0.06));
    const end = v(0, 0, 0), done = OVENS.map(() => false);
    turned.pos = turn.ctrl = controls.turn.value * DEG;
    const took = v(0, 0, 0); // turn, tilt and reach at the last casting
    let held = -1, cooled = 0, stuck = 0, quiet = 0, aimed = false;
    OVENS.forEach((_, i) => {
      viz.tint(`cast${i}`, heat(0.95), 0.7);
      viz.tint(`fire${i}`, heat(0.85), 0.8);
    });

    return {
      held: () => held,
      cooled: () => cooled,
      step(dt) {
        turn.ctrl = ramp(turn.ctrl, controls.turn.value * DEG, 1.2 * dt);
        tilt.ctrl = ramp(tilt.ctrl, controls.tilt.value * DEG, 0.9 * dt);
        reach.ctrl = ramp(reach.ctrl, controls.reach.value / 100 - START, 0.45 * dt);

        aimed = false;
        for (let i = 0; i < OVENS.length; i++) {
          if (!done[i] && Math.hypot(turned.pos / DEG - OVENS[i].turn, tilted.pos / DEG - OVENS[i].tilt) < 1.8) aimed = true;
        }
        // Pressed against an oven: the motors push, but the boom cannot follow.
        const off = (Math.abs(turn.ctrl - turned.pos) > 0.04 && Math.abs(turned.vel) < 0.05) || (Math.abs(tilt.ctrl - tilted.pos) > 0.03 && Math.abs(tilted.vel) < 0.05)
          || (Math.abs(reach.ctrl - out.pos) > 0.015 && Math.abs(out.vel) < 0.02 && !aimed);
        stuck = off ? stuck + dt : 0;
        quiet -= dt;
        if (stuck > 0.3 && quiet < 0) {
          quiet = 5;
          sfx('thud', 0.6);
          tell(out.pos + START > MOUTH ? 'The oven holds the boom. Pull it straight out first, then turn.' : 'The oven is in the way. Pull back, then aim the line into the opening.');
        }

        if (held < 0) {
          for (let i = 0; i < OVENS.length; i++) if (!done[i] && sim.touching(palm, stubs[i])) {
            held = i;
            took.set(turned.pos / DEG, tilted.pos, out.pos + START);
            done[i] = true;
            seats[i].active = false;
            holds[i].active = true;
            sfx('tap');
            tell('Got it. The way out is the way in: straight back.');
            break;
          }
        } else if (over.contains(casts[held].pos)) {
          holds[held].active = false;
          viz.puff(casts[held].pos, undefined, { count: 14, size: 0.04 });
          viz.tint(`cast${held}`, 0x8fa3b8);
          sfx('whoosh');
          viz.pop('Cooled!', over.pos, 'goal');
          held = -1;
          cooled++;
        }
      },
      progress: () => (cooled + (held >= 0 ? 0.4 : 0)) / OVENS.length,
      live(n) {
        n.a = turned.pos / DEG;
        n.b = tilted.pos;
        n.r = out.pos + START;
        n.h = n.r * Math.sin(n.b);
        n.inside = n.r > MOUTH && OVENS.some((o) => Math.hypot(n.a - o.turn, n.b / DEG - o.tilt) < 5) ? 1 : 0;
        n.a1 = took.x;
        n.b1 = took.y;
        n.r1 = took.z;
      },
      frame() {
        // A straight line from the tip along the boom, as deep as a casting sits.
        end.set(0, SEAT - CAST - STUB, 0).applyQuaternion(housing.quat).add(housing.pos);
        const show = held < 0 && out.pos + START < SEAT - CAST - STUB - 0.01;
        aim.visible = good.visible = false;
        if (show) (aimed ? good : aim).set(tip.pos, end);
        over.visible = held >= 0;
        face.mood = cooled === OVENS.length ? 'happy' : stuck > 0.3 ? 'dizzy' : 'calm';
      },
    };
  },

  *solution(s) {
    const say = ['Two angles aim the boom. The line shows where it will go.', 'Another oven, other angles. The slide does the rest.', 'Aim, reach in, pull straight back.'];
    for (const [i, { turn, tilt }] of [...OVENS.entries()].reverse()) {
      s.say(say[OVENS.length - 1 - i]);
      yield s.all(s.set('turn', turn, 1.6), s.set('tilt', tilt, 1.2));
      yield s.wait(0.7);
      if (i === 2) s.say('Then only the slide moves: straight in.');
      yield s.set('reach', 73, 1.2);
      yield s.until(() => s.run.held() === i);
      yield s.wait(0.2);
      if (i === 2) s.say('And straight out, before it turns.');
      yield s.set('reach', 40, 1.2);
      yield s.wait(0.2);
      if (i === 2) s.say('Into the water with it.');
      yield s.all(s.set('turn', -80, 1.8), s.set('tilt', -18, 1.6));
      yield s.wait(0.8);
      yield s.set('reach', 44, 0.4);
      yield s.until(() => s.run.cooled() === OVENS.length - i);
      yield s.set('reach', 40, 0.3);
    }
    yield s.wait(1);
  },
});
