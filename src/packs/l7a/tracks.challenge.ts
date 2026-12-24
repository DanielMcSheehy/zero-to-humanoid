import { BoxGeometry, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion } from 'three';
import { bench, defineChallenge, heat, v } from '@kit';
import { SHOW, yawOf } from './l7a-wheels-parts.ts';

/** What the robot stands on. Rollers in x along the hull, all driven; `half` is half their width. */
const GEARS = {
  wheels: { half: 0.016, rollers: [-0.12, 0.12], belt: false },
  narrow: { half: 0.016, rollers: [-0.12, -0.08, -0.04, 0, 0.04, 0.08, 0.12], belt: true },
  wide: { half: 0.042, rollers: [-0.12, -0.08, -0.04, 0, 0.04, 0.08, 0.12], belt: true },
} as const;
const R = 0.042, LINK = 0.008, SPEED = 0.2; // metres: roller radius, belt thickness (part of the radius), top speed
const GAUGE = 0.125, KG = 4, TORQUE = 0.35; // from the middle to each track, robot mass, motor torque on each side

// The swamp: 9 x 16 blocks of mud, each on its own spring and damper. More weight on a block pushes it deeper.
const NX = 9, NY = 16, DX = 0.1, DY = 0.05, X0 = -0.4, DEPTH = 0.08;
const X1 = X0 + NX * DX, WIDTH = NY * DY;
const STIFF = 74, AREA = DX * DY; // newtons per metre for a block
const START = -0.72, POST = X1 + 0.1, GATE = 0.23, END = 0.83;
const blocks = Array.from({ length: NX * NY }, (_, i) => ({ name: `mud${i}`, x: X0 + ((i % NX) + 0.5) * DX, y: -WIDTH / 2 + (Math.floor(i / NX) + 0.5) * DY }));

export default defineChallenge({
  hook: 'The swamp swallows wheels. The same robot can cross it.',
  goal: 'Cross the swamp and drive through the gate into the green zone.',
  why: 'Tracks spread the weight, so the ground carries more of it. The price: they scrape and lose power in every turn.',
  simplified: 'The mud is 144 blocks on springs. The belt is drawn; under it a row of driven rollers carries the robot.',
  hints: ['Wheels press all the weight on four small spots. Look how red the mud gets.', 'More belt on the ground, less pressure. Wide tracks sink the least.', 'Take wide tracks. The gate is narrow, so line up in the mud: one side faster turns you.'],
  camera: { from: [0.06, -1.47, 1.3], look: [0.06, 0.1, 0] },
  mat: { size: [2, 1.1] },
  controls: {
    gear: { type: 'choice', label: 'Drive on', options: { wheels: 'Wheels', narrow: 'Narrow tracks', wide: 'Wide tracks' }, value: 'wheels', rebuild: true },
    drive: { type: 'pad', label: 'Drive', keys: 'wasd' },
  },
  mjcf: ({ gear }) => {
    const { half, rollers, belt } = GEARS[gear.value];
    return bench(`${SHOW}
    <worldbody>
      ${[-1, 1].map((s) => `<geom type="box" size="${(NX * DX) / 2} .02 ${DEPTH / 2}" pos="${(X0 + X1) / 2} ${s * (WIDTH / 2 + 0.02)} ${DEPTH / 2}" material="stone"/>
        <geom name="post${s}" type="cylinder" size=".018 .09" pos="${POST} ${s * (GATE + 0.018)} ${DEPTH + 0.09}" material="wood"/>`).join('')}
      <geom type="box" size="${(X0 + 0.98) / 2} ${WIDTH / 2 + 0.04} ${DEPTH / 2}" pos="${(X0 - 0.98) / 2} 0 ${DEPTH / 2}" material="stone"/>
      <geom type="box" size="${(1.02 - X1) / 2} ${WIDTH / 2 + 0.04} ${DEPTH / 2}" pos="${(1.02 + X1) / 2} 0 ${DEPTH / 2}" material="stone"/>
      ${blocks.map(({ name, x, y }) => `<body name="${name}" pos="${x} ${y} ${DEPTH / 2}" gravcomp="1"><joint name="${name}" type="slide" axis="0 0 1" range="-.075 .004" limited="true" damping="60"/>
        <geom name="${name}" type="box" size="${DX / 2 - 0.0005} ${DY / 2 - 0.0005} ${DEPTH / 2}" mass=".1" contype="0" conaffinity="2" friction=".8 .005 .0001" material="card"/></body>`).join('')}
      <body name="robot" pos="${START} .15 ${DEPTH + R}"><freejoint/>
        <geom type="box" size=".13 .06 .02" pos="0 0 .02" mass="${KG - 0.6}" contype="3" conaffinity="0" material="shell"/>
        <geom class="show" type="box" size=".06 .05 .025" pos="-.04 0 .065" material="mint"/>
        <body name="head" pos=".05 0 .07"><geom class="show" type="box" size=".025 .03 .022" material="graphite"/></body>
        ${[1, -1].map((s) => rollers.map((x, i) => `<body name="r${s}_${i}" pos="${x} ${s * GAUGE} 0"><joint name="r${s}_${i}" axis="0 1 0" armature=".0004"/>
          <geom type="cylinder" size="${R} ${half}" euler="90 0 0" mass="${0.6 / 2 / rollers.length}" contype="3" conaffinity="0" friction=".8 .005 .0001" ${belt ? 'group="3"' : ''} material="rubber"/>
          ${belt
            ? `<geom class="show" type="cylinder" size="${R - LINK} ${half - 0.004}" euler="90 0 0" material="steel"/>`
            : `<geom class="show" type="box" size="${R * 0.7} ${half + 0.001} .006" material="steel"/>`}</body>`).join('')).join('')}
      </body>
    </worldbody>
    <equality>${[1, -1].map((s) => rollers.slice(1).map((_, i) => `<joint joint1="r${s}_${i + 1}" joint2="r${s}_0" solref=".01 1" solimp=".99 .999 .001"/>`).join('')).join('')}</equality>
    <actuator>${[1, -1].map((s) => `<velocity name="drive${s}" joint="r${s}_0" kv="1" forcerange="${-TORQUE} ${TORQUE}"/>`).join('')}</actuator>`, { timestep: 0.004, memory: '16M' });
  },

  start({ sim, controls, viz, hud, tell, fail, sfx, hold }) {
    const gear = GEARS[controls.gear.value], robot = sim.body('robot');
    const sides = [1, -1].map((s) => ({ motor: sim.actuator(`drive${s}`), joint: sim.joint(`r${s}_0`) }));
    const mud = blocks.map(({ name }) => ({ name, joint: sim.joint(name), dof: sim.model.jnt_dofadr[sim.joint(name).id], shade: -1 }));

    const face = viz.face(sim.body('head'), v(0, -0.032, 0), 0.024);
    const zone = viz.zone('box', v(0.12, 0.2, 0.06), v(END, 0, DEPTH + 0.06)), arrived = hold(0.6);
    const pressure = hud.gauge({ label: 'Highest pressure', unit: 'kPa', min: 0, max: 1.2, digits: 1, color: 'force' });
    const sunk = hud.gauge({ label: 'Sunk in', unit: 'cm', min: 0, max: 7.5, digits: 1, color: 'danger' });

    // The belt: links on the outline of the rollers, moved along by their turning.
    const LINKS = 34, front = gear.rollers[gear.rollers.length - 1], loop = 4 * front + 2 * Math.PI * (R - LINK / 2);
    const belts = gear.belt ? viz.add(new InstancedMesh(new BoxGeometry((loop / LINKS) * 0.82, 2 * gear.half, LINK), new MeshStandardMaterial({ color: 0x23283a, roughness: 0.9 }), 2 * LINKS)) : null;
    if (belts) belts.frustumCulled = belts.castShadow = false;
    const m = new Matrix4(), base = new Matrix4(), one = v(1, 1, 1), up = v(0, 1, 0), at = v(0, 0, 0), tilt = new Quaternion();
    const posts = [sim.geom('post-1'), sim.geom('post1')];
    let deep = 0, held = 0, stuck = 0, before = START, carried = 0, area = 0, most = 0, widest = 0;
    const place = v(0, 0, 0), back = new Quaternion();

    return {
      deep: () => deep,
      yaw: () => yawOf(robot.quat),
      step(dt) {
        const { x, y } = controls.drive.value;
        for (let s = 0; s < 2; s++) sides[s].motor.ctrl = (Math.max(-1, Math.min(1, y + (s ? -x : x) * 0.8)) * SPEED) / R;
        deep = 0;
        for (let i = 0; i < mud.length; i++) {
          const { joint, dof } = mud[i], { pos } = joint;
          joint.push(-STIFF * pos);
          sim.model.dof_damping[dof] = joint.vel > 0 ? 260 : 60; // mud gives way fast and flows back slowly, so ruts stay for a moment
          deep = Math.max(deep, -pos);
        }
        most = Math.max(most, deep);
        // What the robot stands on right now: the blocks right under its wheels or belts.
        carried = area = 0;
        back.copy(robot.quat).invert();
        for (let i = 0; i < mud.length; i++) {
          const { x: bx, y: by } = blocks[i], push = -STIFF * mud[i].joint.pos;
          place.set(bx, by, robot.pos.z).sub(robot.pos).applyQuaternion(back);
          if (push < 0.15 || Math.abs(place.x) > gear.rollers[gear.rollers.length - 1] + DX / 2 || Math.abs(Math.abs(place.y) - GAUGE) > gear.half + DY / 2) continue;
          carried += push;
          area += AREA;
        }
        widest = Math.max(widest, area);
        const p = robot.pos, inside = p.x > X0 && p.x < X1;
        stuck = inside && y > 0.5 && robot.vel.length() < 0.03 ? stuck + dt : 0;
        if (stuck > 1) {
          stuck = -6;
          sfx('whoosh', 0.4);
          const wide = gear === GEARS.wide, post = sim.touching(robot, posts[0]) || sim.touching(robot, posts[1]) || (wide && p.x > X1 - 0.25);
          tell(post ? 'A gate post is in the way. Back up and line up.' : wide ? 'Tracks scrape sideways in a turn. Drive straight to get going again.'
            : gear.belt ? 'Stuck. The mud still sinks too much under this track.' : 'Stuck. The wheels dig four deep holes and cannot climb out.');
        }
        if (before < POST && p.x >= POST && Math.abs(p.y) > GATE) fail('It went around the gate. Drive between the two posts.');
        before = p.x;
        held = arrived(zone.contains(p) && robot.vel.length() < 0.25);
        if (held < 1 && (Math.abs(p.y) > 0.62 || Math.abs(p.x) > 1.1)) fail('It drove off the ground.');
      },
      progress: () => (held === 1 ? 1 : 0.9 * Math.max(0, Math.min(1, (robot.pos.x - START) / (END - START))) + 0.09 * held),
      live(n) {
        n.F = carried;
        n.A = area;
        n.p = area > 0 ? carried / area : 0;
        n.deep = deep * 100;
        n.most = most * 100;
        n.worst = (STIFF * most) / AREA;
        n.area = widest;
        return area > 0 ? undefined : { unknown: ['F', 'A', 'p'] };
      },
      frame() {
        for (let i = 0; i < mud.length; i++) {
          const b = mud[i], shade = Math.round(Math.min(1, (-b.joint.pos * STIFF) / AREA / 1200) * 24);
          if (shade === b.shade) continue;
          b.shade = shade;
          viz.tint(b.name, shade < 1 ? 0x8a6d55 : heat(0.5 + (0.5 * shade) / 24));
        }
        if (belts) {
          for (let s = 0; s < 2; s++) {
            const shift = sides[s].joint.pos * R;
            base.compose(robot.pos, robot.quat, one);
            for (let k = 0; k < LINKS; k++) {
              let d = (((k * loop) / LINKS + shift) % loop + loop) % loop, px, pz, a = 0;
              const r = R - LINK / 2, arc = Math.PI * r;
              if (d < 2 * front) { px = -front + d; pz = r; }
              else if ((d -= 2 * front) < arc) { a = d / r; px = front + r * Math.sin(a); pz = r * Math.cos(a); }
              else if ((d -= arc) < 2 * front) { px = front - d; pz = -r; a = Math.PI; }
              else { a = Math.PI + (d - 2 * front) / r; px = -front + r * Math.sin(a); pz = r * Math.cos(a); }
              m.compose(at.set(px, s ? -GAUGE : GAUGE, pz), tilt.setFromAxisAngle(up, a), one).premultiply(base);
              belts.setMatrixAt(s * LINKS + k, m);
            }
          }
          belts.instanceMatrix.needsUpdate = true;
        }
        pressure.set(Math.min(1.2, (STIFF * deep) / AREA / 1000)); // what the springs of the deepest block push back
        sunk.set(deep * 100);
        zone.fill = held;
        face.mood = held > 0 ? 'happy' : stuck > 0.4 ? 'dizzy' : deep > 0.035 ? 'worried' : 'calm';
      },
    };
  },

  *solution(s) {
    const robot = s.sim.body('robot'), { run } = s;
    s.say('On wheels first: four small spots carry all the weight.');
    yield s.set('drive', { x: 0, y: 1 }, 0.2);
    yield s.wait(5);
    yield s.set('drive', { x: 0, y: 0 }, 0.1);
    s.say('Wide tracks: the same weight on much more ground.');
    yield s.set('gear', 'wide', 0.5);
    yield s.wait(0.6);
    while (s.sim.body('robot').pos.x < END - 0.03) {
      const { x, y } = robot.pos, aim = Math.atan2(-y, 0.3);
      yield s.set('drive', { x: Math.max(-1, Math.min(1, 3 * (run.yaw() - aim))), y: 0.9 });
      yield s.wait(0.03);
      if (x > 0.1) s.say('Little pressure, so the mud holds. Now line up for the gate.');
    }
    yield s.set('drive', { x: 0, y: 0 }, 0.1);
    yield s.wait(1.2);
  },
});
