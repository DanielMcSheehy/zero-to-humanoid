import { BoxGeometry, Color, DynamicDrawUsage, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion } from 'three';
import { bench, defineChallenge, heat, v } from '@kit';
import { MATERIALS } from '../../viz/palette.ts';
import { softBox } from '../../viz/shapes.ts';
import { SHOW, towards, wrap, yawOf } from './l7a-wheels-parts.ts';

const R = 0.042, LINK = 0.008, SPEED = 0.22, KG = 4, TORQUE = 0.36; // metres: radius of the tracks and thickness of the belt (part of it); top speed, mass, motor torque on each side
// Each side has a short track that is always on the ground, and two flippers on the outside: arms with their own belt.
const MAIN = { y: 0.085, half: 0.021, front: 0.032 }, ARM = { y: 0.128, half: 0.018, long: 0.135 };
const ROLLERS = [-MAIN.front, 0, MAIN.front], ARM_ROLLERS = [0.045, 0.09, ARM.long], UP = 1.25; // radians that a raised flipper stands up

// The course: right along the near lane, turn round on the rock, back along the far lane. Both lanes have a swamp.
const LANE = 0.27, WIDE = 0.23, X0 = -0.5, DEPTH = 0.08; // middle and half the width of a lane, where the mud starts
const NX = 13, NY = 5, DX = 0.05, DY = (2 * WIDE) / NY, X1 = X0 + NX * DX, AREA = DX * DY;
const STIFF = 85; // newtons per metre for a block of mud
const START = -0.72, END = -0.72, WALL = 0.03;
const HOT = 5.5, FAN = 0.5; // seconds of pulling with all force on the spot until the motors are too hot; cooling at top speed, compared with that heat
const blocks = [-LANE, LANE].flatMap((lane, side) => Array.from({ length: NX * NY }, (_, i) => ({ name: `mud${side}_${i}`, x: X0 + ((i % NX) + 0.5) * DX, y: lane - WIDE + (Math.floor(i / NX) + 0.5) * DY })));

const BLOCK = [DX / 2 - 0.0005, DY / 2 - 0.0005, DEPTH / 2] as const;
const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, more: string) =>
  `<geom type="box" size="${(x1 - x0) / 2} ${(y1 - y0) / 2} ${(z1 - z0) / 2}" pos="${(x0 + x1) / 2} ${(y0 + y1) / 2} ${(z0 + z1) / 2}" ${more}/>`;
const EDGE = LANE + WIDE, FAR = 0.97, HIGH = DEPTH + 0.055, SLICK = 'friction=".1 .005 .0001" priority="1" contype="1" conaffinity="1" material="wood"';
const roller = (name: string, x: number, half: number, kg: number) => `<body name="${name}" pos="${x} 0 0"><joint name="${name}" axis="0 1 0" armature=".0003"/>
  <geom type="cylinder" size="${R} ${half}" euler="90 0 0" mass="${kg}" contype="3" conaffinity="0" friction=".9 .005 .0001" group="3" material="rubber"/>
  <geom class="show" type="cylinder" size="${R - LINK} ${half - 0.004}" euler="90 0 0" material="steel"/></body>`;
const SIDES = [1, -1] as const, ENDS = [1, -1] as const;
const names = (s: number) => [...ROLLERS.map((_, i) => `r${s}_${i}`), ...ENDS.flatMap((e) => ARM_ROLLERS.map((_, i) => `f${s}_${e}_${i}`))];

export default defineChallenge({
  hook: 'The same robot, the same weight. The mud can swallow it or carry it.',
  goal: 'Cross the swamp, turn round, and come back to the green zone.',
  why: 'Tracks spread the weight, so soft ground carries it. The price: they scrape in every turn. That is why rescue robots fold theirs.',
  simplified: 'The mud is 130 blocks on springs. The belts are drawn; under them rows of driven rollers carry the robot. The motor heat is a simple sum.',
  hints: ['In the mud, look at the area in the formula. On rock, look at what turns easily.', 'Flippers down: more belt on the ground, less pressure. Stuck? Put them down.', 'A long track scrapes when it turns. Lift the flippers to turn on the rock.'],
  camera: { from: [-0.02, -1.6, 1.66], look: [-0.02, 0.07, 0] },
  mat: { size: [2.1, 1.2] },
  controls: {
    drive: { type: 'pad', label: 'Drive', keys: 'wasd' },
    down: { type: 'toggle', label: 'Flippers down', value: false, key: 'Space' },
  },
  mjcf: bench(`${SHOW}
    <option cone="elliptic" impratio="10"/>
    <worldbody>
      ${box(-FAR, X0, -EDGE, EDGE, 0, DEPTH, 'material="stone"')}${box(X1, FAR, -EDGE, EDGE, 0, DEPTH, 'material="stone"')}
      ${box(X0, X1, -LANE + WIDE, LANE - WIDE, 0, DEPTH, 'material="stone"')}
      ${box(-FAR, X1 + 0.06, -WALL, WALL, DEPTH, HIGH, SLICK)}
      ${[-1, 1].map((s) => box(-FAR, FAR, s < 0 ? -EDGE - 0.03 : EDGE, s < 0 ? -EDGE : EDGE + 0.03, 0, HIGH, SLICK) + box(s < 0 ? -FAR - 0.03 : FAR, s < 0 ? -FAR : FAR + 0.03, -EDGE - 0.03, EDGE + 0.03, 0, HIGH, SLICK)).join('')}
      ${blocks.map(({ name, x, y }) => `<body name="${name}" pos="${x} ${y} ${DEPTH / 2}" gravcomp="1"><joint name="${name}" type="slide" axis="0 0 1" range="-.075 .004" limited="true" damping="22"/>
        <geom name="${name}" type="box" size="${BLOCK.join(' ')}" mass=".08" contype="0" conaffinity="2" friction=".9 .005 .0001" group="3"/></body>`).join('')}
      <body name="robot" pos="${START} ${-LANE} ${DEPTH + R}"><freejoint/>
        <geom type="box" size=".085 .06 .02" pos="0 0 .02" mass="${KG - 1}" contype="3" conaffinity="0" friction=".1 .005 .0001" priority="1" material="shell"/>
        <geom class="show" type="box" size=".05 .05 .025" pos="-.03 0 .065" material="mint"/>
        <body name="head" pos=".05 0 .07"><geom class="show" type="box" size=".025 .03 .022" material="graphite"/></body>
        ${SIDES.map((s) => `<body pos="0 ${s * MAIN.y} 0">${ROLLERS.map((x, i) => roller(`r${s}_${i}`, x, MAIN.half, 0.06)).join('')}</body>
          ${ENDS.map((e) => `<body name="arm${s}_${e}" pos="${e * MAIN.front} ${s * ARM.y} 0"><joint name="arm${s}_${e}" axis="0 ${-e} 0" armature=".002" damping=".05"/>
            <geom class="show" type="capsule" size=".014" fromto="0 0 0 ${e * ARM.long} 0 0" material="graphite"/>
            <geom class="show" type="cylinder" size="${R - LINK} ${ARM.half - 0.004}" euler="90 0 0" material="steel"/>
            ${ARM_ROLLERS.map((x, i) => roller(`f${s}_${e}_${i}`, e * x, ARM.half, 0.05)).join('')}</body>`).join('')}`).join('')}
      </body>
    </worldbody>
    <equality>${SIDES.map((s) => names(s).slice(1).map((name) => `<joint joint1="${name}" joint2="r${s}_0" solref=".01 1" solimp=".99 .999 .001"/>`).join('')).join('')}</equality>
    <actuator>${SIDES.map((s) => `<velocity name="drive${s}" joint="r${s}_0" kv=".5" forcerange="${-TORQUE} ${TORQUE}"/>${ENDS.map((e) => `<position name="arm${s}_${e}" joint="arm${s}_${e}" kp="30" kv="1" forcerange="-5 5"/>`).join('')}`).join('')}</actuator>`, { timestep: 0.004, memory: '24M' }),

  start({ sim, controls, viz, hud, tell, fail, sfx, hold }) {
    const robot = sim.body('robot');
    const sides = SIDES.map((s) => ({ motor: sim.actuator(`drive${s}`), joint: sim.joint(`r${s}_0`) }));
    const arms = SIDES.flatMap((s) => ENDS.map((e) => ({ s, e, body: sim.body(`arm${s}_${e}`), servo: sim.actuator(`arm${s}_${e}`), joint: sim.joint(`arm${s}_${e}`) })));
    for (const { joint } of arms) joint.pos = UP;
    const mud = blocks.map(({ name }) => ({ joint: sim.joint(name), dof: sim.model.jnt_dofadr[sim.joint(name).id], shade: -1 }));

    const face = viz.face(sim.body('head'), v(0, -0.032, 0), 0.024);
    const zone = viz.zone('box', v(0.1, 0.2, 0.06), v(END, LANE, DEPTH + 0.06)), arrived = hold(0.6);
    const warm = hud.gauge({ label: 'Motor heat', unit: '%', min: 0, max: 100, digits: 0, color: 'danger' });
    const sunk = hud.gauge({ label: 'Sunk in', unit: 'cm', min: 0, max: 7.5, digits: 1, color: 'signal' });

    // The belts: links on the outline of the rollers, moved along by their turning.
    const LINKS = 15, belt = (front: number) => 4 * front + 2 * Math.PI * (R - LINK / 2);
    const paint = new MeshStandardMaterial({ color: 0x23283a, roughness: 0.9 });
    const links = (front: number, half: number, count: number) => {
      const mesh = viz.add(new InstancedMesh(new BoxGeometry((belt(front) / LINKS) * 0.82, 2 * half, LINK), paint, count * LINKS));
      mesh.frustumCulled = mesh.castShadow = false;
      return mesh;
    };
    const mainBelts = links(MAIN.front, MAIN.half, 2), armBelts = links(ARM.long / 2, ARM.half, 4);
    const m = new Matrix4(), base = new Matrix4(), one = v(1, 1, 1), up = v(0, 1, 0), at = v(0, 0, 0), tilt = new Quaternion();
    /** One belt around its middle at `x, y` of a body, drawn as the instances from `first` on. */
    const wind = (mesh: InstancedMesh, first: number, body: typeof robot, x: number, y: number, front: number, shift: number) => {
      const loop = belt(front), r = R - LINK / 2, arc = Math.PI * r;
      base.compose(body.pos, body.quat, one);
      for (let k = 0; k < LINKS; k++) {
        let d = (((k * loop) / LINKS + shift) % loop + loop) % loop, px, pz, a = 0;
        if (d < 2 * front) { px = -front + d; pz = r; }
        else if ((d -= 2 * front) < arc) { a = d / r; px = front + r * Math.sin(a); pz = r * Math.cos(a); }
        else if ((d -= arc) < 2 * front) { px = front - d; pz = -r; a = Math.PI; }
        else { a = Math.PI + (d - 2 * front) / r; px = -front + r * Math.sin(a); pz = r * Math.cos(a); }
        m.compose(at.set(x + px, y, pz), tilt.setFromAxisAngle(up, a), one).premultiply(base);
        mesh.setMatrixAt(first + k, m);
      }
      mesh.instanceMatrix.needsUpdate = true;
    };

    // The mud in one draw call: block by block it cost more than the rest of the game.
    const mire = viz.add(new InstancedMesh(softBox(...BLOCK), new MeshStandardMaterial({ ...MATERIALS.card, color: 0xffffff }), blocks.length)), tint = new Color();
    mire.instanceMatrix.setUsage(DynamicDrawUsage);
    mire.castShadow = mire.receiveShadow = true;
    mire.frustumCulled = false;
    const place = v(0, 0, 0), back = new Quaternion();
    let lift = UP, deep = 0, held = 0, stuck = 0, scraping = 0, yaw = 0, turned = 0, best = 0, carried = 0, area = 0, most = 0, rode = 0, felt = 0, left = 0, right = 0, hot = 0;

    /** How far along the course: there, round, and back. */
    const along = (x: number, y: number) => (y < 0 && !(turned > 2) ? 0.45 * ((x - START) / (0.6 - START)) : 0.5 + 0.4 * ((0.6 - x) / (0.6 - END)));

    return {
      deep: () => deep,
      yaw: () => yawOf(robot.quat),
      step(dt) {
        const { x, y } = controls.drive.value, p = robot.pos;
        left = towards(left, Math.max(-1, Math.min(1, y + 0.6 * x)), 5 * dt);
        right = towards(right, Math.max(-1, Math.min(1, y - 0.6 * x)), 5 * dt);
        sides[0].motor.ctrl = (left * SPEED) / R;
        sides[1].motor.ctrl = (right * SPEED) / R;
        lift = towards(lift, controls.down.value ? 0 : UP, 1.8 * dt);
        for (const { servo } of arms) servo.ctrl = lift;

        deep = carried = area = 0;
        back.copy(robot.quat).invert();
        for (let i = 0; i < mud.length; i++) {
          const { joint, dof } = mud[i], flow = joint.vel > 0 ? 260 : 22; // mud gives way fast and flows back slowly, so ruts stay for a moment
          joint.push(-STIFF * joint.pos);
          sim.model.dof_damping[dof] = flow;
          // What the robot stands on right now: the blocks right under its belts.
          place.set(blocks[i].x, blocks[i].y, p.z).sub(p).applyQuaternion(back);
          const load = -STIFF * joint.pos - flow * joint.vel; // a block that is on its way up carries nothing
          if (load < 0.15 || Math.abs(place.x) > MAIN.front + ARM.long + DX / 2 || Math.abs(Math.abs(place.y) - 0.105) > 0.042 + DY / 2) continue;
          deep = Math.max(deep, -joint.pos);
          carried += load;
          area += AREA;
        }
        // What to tell after a win: how the mud felt while the long track carried all the weight.
        if (lift < 0.1 && carried > 0.8 * KG * 9.81) {
          rode += dt;
          felt += (carried / area) * dt;
          most = Math.max(most, deep);
        }

        const now = yawOf(robot.quat), step = wrap(now - yaw), rate = Math.abs(step) / dt;
        turned += step;
        yaw = now;
        const inside = p.x > X0 - 0.05 && p.x < X1 + 0.05, still = robot.vel.length() < 0.03;
        stuck = inside && Math.abs(y) > 0.5 && still ? stuck + dt : Math.min(stuck, 0) + (stuck < 0 ? dt : 0);
        scraping = Math.abs(x) > 0.5 && rate < 0.25 && still ? scraping + dt : Math.min(scraping, 0) + (scraping < 0 ? dt : 0);
        if (stuck > 1) {
          stuck = -6;
          sfx('whoosh', 0.4);
          tell(lift > 0.1 ? 'Stuck. All the weight presses on two short pieces of belt.' : 'The mud holds on. Straight ahead works best.');
        } else if (scraping > 1) {
          scraping = -6;
          sfx('whoosh', 0.4);
          tell(lift > 0.1 ? 'The mud holds the track. Drive straight on first.' : 'The long tracks scrape sideways, and the motors cannot turn them.');
        }
        // A motor heats with the square of its pull. Its fan sits on the shaft, so it cools only while it turns.
        let pull = 0, spin = 0;
        for (const { motor, joint } of sides) {
          pull += (motor.force / TORQUE) ** 2 / 2;
          spin += (Math.abs(joint.vel) * R) / SPEED / 2;
        }
        hot = Math.max(0, hot + (pull - FAN * spin) * dt);
        if (hot > HOT) fail(inside ? 'The motors got too hot from digging in the mud. Give it more track to carry you.' : 'The motors got too hot from scraping. A short track turns easily.');
        best = Math.max(best, Math.min(0.9, along(p.x, p.y)));
        held = arrived(zone.contains(p) && robot.vel.length() < 0.25);
      },
      progress: () => (held === 1 ? 1 : Math.max(0, best) + 0.09 * held),
      live(n) {
        n.F = carried;
        n.A = area;
        n.p = area > 0 ? carried / area : 0;
        n.deep = deep * 100;
        n.most = most * 100;
        n.felt = felt / Math.max(rode, 1e-3);
        return area > 0 ? undefined : { unknown: ['F', 'A', 'p'] };
      },
      frame() {
        for (let i = 0; i < mud.length; i++) {
          const b = mud[i], shade = Math.round(Math.min(1, (-b.joint.pos * STIFF) / AREA / 1600) * 24);
          mire.setMatrixAt(i, m.makeTranslation(blocks[i].x, blocks[i].y, DEPTH / 2 + b.joint.pos));
          if (shade === b.shade) continue;
          b.shade = shade;
          mire.setColorAt(i, tint.setHex(shade < 1 ? 0x8a6d55 : heat(0.5 + (0.5 * shade) / 24)));
          mire.instanceColor!.needsUpdate = true;
        }
        mire.instanceMatrix.needsUpdate = true;
        for (let s = 0; s < 2; s++) wind(mainBelts, s * LINKS, robot, 0, SIDES[s] * MAIN.y, MAIN.front, sides[s].joint.pos * R);
        for (let i = 0; i < 4; i++) wind(armBelts, i * LINKS, arms[i].body, (arms[i].e * ARM.long) / 2, 0, ARM.long / 2, sides[i >> 1].joint.pos * R);
        warm.set(Math.min(100, (100 * hot) / HOT));
        sunk.set(deep * 100);
        zone.fill = held;
        face.mood = held > 0 ? 'happy' : stuck > 0.4 || scraping > 0.4 ? 'dizzy' : deep > 0.045 ? 'worried' : 'calm';
      },
    };
  },

  *solution(s) {
    const robot = s.sim.body('robot'), { run } = s;
    /** Drives towards a heading until `there`. */
    function* go(heading: number, there: () => boolean) {
      while (!there()) {
        const off = wrap(run.yaw() - heading);
        yield s.set('drive', { x: Math.max(-1, Math.min(1, 1.5 * off)), y: Math.abs(off) > 0.5 ? 0 : 0.95 });
        yield s.wait(0.03);
      }
    }
    s.say('Flippers up: all the weight on two short pieces of belt.');
    yield* go(0, () => robot.pos.x > X0 + 0.02);
    yield s.wait(1);
    s.say('Flippers down: the same weight on much more mud.');
    yield s.set('down', true);
    yield s.wait(0.8);
    yield* go(0, () => robot.pos.x > X1 + 0.2);
    yield s.set('drive', { x: 0, y: 0 });
    s.say('On rock, a short track turns easily.');
    yield s.set('down', false);
    yield s.wait(0.6);
    yield* go(Math.PI / 2, () => robot.pos.y > LANE - 0.02);
    yield* go(Math.PI, () => robot.pos.x < X1 + 0.16);
    s.say('And down again for the mud.');
    yield s.set('down', true);
    yield* go(Math.PI, () => robot.pos.x < END + 0.02);
    yield s.set('drive', { x: 0, y: 0 }, 0.1);
    yield s.wait(1.2);
  },
});
