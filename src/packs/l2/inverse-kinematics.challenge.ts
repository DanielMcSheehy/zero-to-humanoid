import { ConeGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion, RingGeometry, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { openArm, planarArm } from '../../kits/arm/index.ts';
import { bendTo } from './l2-two-link.ts';
import type { Bend } from './l2-two-link.ts';

const UPPER = 0.32, FORE = 0.17, LIGHTER = 0.07; // metres: both links, and the thin end of the second one
const FAR = UPPER + FORE, NEAR = UPPER - FORE; // how far the flame can be from the shoulder, and how near
const HIGH = 0.51, RAIL = 0.2; // height of the shoulder, so that no swing of the arm meets the floor, and how far the robot slides to each side
const WIDE = 0.56, LOW = 0.18, TOP = 0.9; // where the player can pull the flame
const GLOBE = 0.036, REACH = 0.028, HOLD = 0.35; // a lantern lights when the flame stays this near its middle, for so many seconds
const FRONT = -0.045; // y of the flame handle: in front of the arm
const AWAY = 6; // metres towards the viewer: behind the camera
const START = { x: 0.24, z: 0.68 };

/** What the lanterns ask for, one after the other. A shelf always blocks the side on which the elbow is. */
const ROUNDS = ['open', 'shelf', 'far', 'far shelf', 'near', 'shelf'] as const;
type Kind = (typeof ROUNDS)[number];

// A shelf with a board at its front, around a lantern at 0, 0. Here it is a roof, and the robot stands on the left.
const BOARD = { from: -0.085, to: 0.07, z: 0.078, lip: -0.081, low: 0.014, half: 0.008 };
const FLIP_UP = new Quaternion(1, 0, 0, 0), FLIP_SIDE = new Quaternion(0, 0, 1, 0);

/** The robot on its rail: where it stands and where the flame is, for the elbow on one side. */
interface Pose { cart: number; x: number; z: number; side: 1 | -1 }
/** One pose on the path of the arm. */
interface Step extends Bend { cart: number }
interface Spot { x: number; z: number; shelf: boolean; roof: 1 | -1; right: 1 | -1 }

/** How near the lines a-b and c-d come to each other. */
function apart(ax: number, az: number, bx: number, bz: number, cx: number, cz: number, dx: number, dz: number): number {
  const turn = (px: number, pz: number, qx: number, qz: number, rx: number, rz: number) => (qx - px) * (rz - pz) - (qz - pz) * (rx - px);
  if (turn(ax, az, bx, bz, cx, cz) * turn(ax, az, bx, bz, dx, dz) < 0 && turn(cx, cz, dx, dz, ax, az) * turn(cx, cz, dx, dz, bx, bz) < 0) return 0;
  return Math.min(off(ax, az, cx, cz, dx, dz), off(bx, bz, cx, cz, dx, dz), off(cx, cz, ax, az, bx, bz), off(dx, dz, ax, az, bx, bz));
}
/** How far the point p is from the line a-b. */
function off(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax, dz = bz - az, k = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(ax + k * dx - px, az + k * dz - pz);
}

/** Free space in metres between an arm with these joint angles and a shelf, or the lantern where there is no shelf. */
function room(cart: number, bend: Bend, spot: Spot): number {
  const a = bend.shoulder, b = a + bend.elbow, long = FORE - LIGHTER;
  const ex = cart + UPPER * Math.cos(a), ez = HIGH + UPPER * Math.sin(a), mx = ex + long * Math.cos(b), mz = ez + long * Math.sin(b), tx = ex + FORE * Math.cos(b), tz = ez + FORE * Math.sin(b);
  const space = (px: number, pz: number, qx: number, qz: number) => Math.min(
    apart(cart, HIGH, ex, ez, px, pz, qx, qz) - 0.034,
    off(ex, ez, px, pz, qx, qz) - 0.044,
    apart(ex, ez, mx, mz, px, pz, qx, qz) - 0.033,
    apart(mx, mz, tx, tz, px, pz, qx, qz) - 0.012,
  );
  const { x, z, right, roof } = spot;
  if (!spot.shelf) return space(x - 0.001, z, x + 0.001, z) - GLOBE;
  return Math.min(
    space(x + right * BOARD.from, z + roof * BOARD.z, x + right * BOARD.to, z + roof * BOARD.z),
    space(x + right * BOARD.lip, z + roof * BOARD.z, x + right * BOARD.lip, z + roof * BOARD.low),
  ) - BOARD.half;
}

const bend: Bend = { shoulder: 0, elbow: 0 }, other: Bend = { shoulder: 0, elbow: 0 };
const distance = (cart: number, x: number, z: number) => Math.hypot(x - cart, z - HIGH);
const answer = ({ cart, x, z, side }: Pose, out = bend) => bendTo(x - cart, z - HIGH, UPPER, FORE, side, out);

/** The corner between the two links when the flame is `r` metres from the shoulder. */
const corner = (r: number) => Math.acos(Math.max(-1, Math.min(1, (UPPER * UPPER + FORE * FORE - r * r) / (2 * UPPER * FORE))));

/** Is the arm clear of the shelf all along a straight move of the robot and the flame? */
function clear(from: Pose, to: Pose, spot: Spot, space: number): boolean {
  const parts = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / 0.015) + 1;
  for (let i = 0; i <= parts; i++) {
    const k = i / parts, cart = from.cart + (to.cart - from.cart) * k, x = from.x + (to.x - from.x) * k, z = from.z + (to.z - from.z) * k, r = distance(cart, x, z);
    if (r < NEAR || r > FAR + 0.001 || room(cart, answer({ cart, x, z, side: to.side }), spot) < space) return false;
  }
  return true;
}
/** Does this side of the elbow bump the shelf, wherever the robot stands and however the flame meets the lantern? */
function blocked(spot: Spot, side: 1 | -1): boolean {
  for (let cart = -RAIL; cart <= RAIL + 0.001; cart += 0.04) {
    for (const [dx, dz] of [[0, 0], [REACH, 0], [-REACH, 0], [0, REACH], [0, -REACH]]) {
      const x = spot.x + dx, z = spot.z + dz, r = distance(cart, x, z);
      if (r < FAR && r > NEAR && room(cart, answer({ cart, x, z, side }), spot) > -0.005) return false;
    }
  }
  return true;
}

const model = planarArm({
  links: [UPPER, FORE - LIGHTER], pos: [0, 0, 0.03], height: HIGH - 0.03, limits: [[-7200, 7200], [-179, 179]],
  home: (({ shoulder, elbow }) => [(shoulder * 180) / Math.PI, (elbow * 180) / Math.PI])(answer({ cart: 0, ...START, side: -1 })),
  tool: {
    body: `<geom type="capsule" fromto="0 0 0 0 0 ${LIGHTER - 0.012}" size=".009" mass=".02" material="steel"/><geom type="sphere" pos="0 0 ${LIGHTER - 0.008}" size=".011" mass=".01" material="brass"/>`,
    tip: [0, 0, LIGHTER],
  },
});

export default defineChallenge({
  hook: 'You choose the place for the flame. The arm works out its own angles.',
  goal: 'Hold the flame in six lanterns, and keep the whole arm off the shelves.',
  why: 'People and cameras give a robot places. Inverse kinematics turns each place into joint angles, many times a second.',
  hints: [
    'Most places have two answers. "Flip the elbow" swings the arm over to the other one.',
    'Outside the pale ring, no angles reach. Slide the robot until the lantern is in the ring.',
    'Flip while you are away from the shelf. Then bring the flame in from the open side.',
  ],
  simplified: 'The flame, its heat and the lanterns are drawn. The arm, its motors and its bumps against the shelves are simulated.',
  camera: { from: [0, -1.9, 0.79], look: [0, 0, 0.51] },
  mat: { size: [1.2, 0.5] },
  controls: {
    flame: { type: 'handle', label: 'Flame', at: [START.x, FRONT, START.z], x: [-WIDE, WIDE], z: [LOW, TOP] },
    robot: { type: 'handle', label: 'Slide the robot', at: [0, -0.09, 0.035], x: [-RAIL, RAIL], geoms: ['deck'] },
    flip: { type: 'tap', label: 'Flip the elbow', key: 'KeyF' },
  },
  mjcf: bench(`<worldbody>
    <geom type="box" size="${RAIL + 0.13} .02 .006" pos="0 .06 .006" material="steel" contype="0" conaffinity="0"/>
    <body name="cart"><joint name="cart" type="slide" axis="1 0 0" range="-.3 .3" damping="20"/>
      <geom name="deck" type="box" size=".1 .085 .009" pos="0 .02 .022" mass="6" material="graphite" contype="0" conaffinity="0"/>
      ${model.body}
    </body>
    <body name="shelf" mocap="true" pos="0 ${-AWAY} 0">
      <geom type="box" size="${(BOARD.to - BOARD.from) / 2} .045 ${BOARD.half}" pos="${(BOARD.to + BOARD.from) / 2} 0 ${BOARD.z}" material="wood"/>
      <geom type="box" size="${BOARD.half} .045 ${(BOARD.z - BOARD.low) / 2}" pos="${BOARD.lip} 0 ${(BOARD.z + BOARD.low) / 2}" material="wood"/>
    </body>
  </worldbody>${model.sections}<actuator><position name="cart" joint="cart" kp="9000" kv="900" forcerange="-400 400"/></actuator>`),

  start({ sim, viz, controls, tell, sfx, hold, rng }) {
    const arm = openArm({ sim, viz }, model), face = viz.face(sim.body('arm_base'), v(...model.face), 0.04);
    arm.speed = 3.2;
    arm.accel = 30;
    const cart = sim.joint('cart'), drive = sim.actuator('cart'), shelf = sim.body('shelf'), whole = sim.body('arm_base'), elbow = arm.elbow!, tip = arm.tip;
    const want = arm.goal.slice(), turned = new Quaternion(), at = new Vector3(), end = new Vector3();
    const spot: Spot = { x: 0, z: 0, shelf: false, roof: 1, right: 1 }, next: Pose = { cart: 0, ...START, side: -1 }, via = { ...next }, gate = { ...next };
    const glide = { x: START.x, z: START.z }, inside = hold(HOLD, { again: true });
    let side: 1 | -1 = -1, lit = 0, pause = 0, dark = 0, slid = 0, warm = 0, short = 0, lastR = NEAR;
    // Where the arm has been since it last stood still with room to flip its elbow. After a bump it goes back along this,
    // and waits there for the player's next move. So it cannot end up wedged behind a shelf.
    const trail: Step[] = [], asked = { x: 0, z: 0, robot: 0 };
    let state: 'free' | 'back' | 'wait' = 'free', first: 1 | -1 = -1, noted = 0, swinging = false;
    const note = () => { trail.push({ shoulder: arm.joints[0].pos, elbow: arm.joints[1].pos, cart: cart.pos }); };

    // The lanterns wait on a string at the back and hang there again when they burn.
    const string = viz.add(new Mesh(new CylinderGeometry(0.003, 0.003, 1.16, 8).rotateZ(Math.PI / 2), new MeshStandardMaterial({ color: 0x343b52 })));
    string.position.set(0, 0.24, 1.05);
    const cap = new CylinderGeometry(0.02, 0.026, 0.012, 24).rotateX(Math.PI / 2), globe = new SphereGeometry(GLOBE * 0.98, 28, 20), metal = new MeshStandardMaterial({ color: 0x343b52, roughness: 0.45 });
    const paper = new MeshStandardMaterial({ color: 0xf5f5fa, roughness: 0.6 }), glow = new MeshStandardMaterial({ color: 0xffc46b, emissive: 0xffa73d, emissiveIntensity: 0.9 });
    const lanterns = ROUNDS.map((_, i) => {
      const group = viz.add(new Group()), body = new Mesh(globe, paper), home = new Vector3(-0.45 + 0.18 * i, 0.24, 1.005);
      for (const up of [-1, 1]) {
        const lid = new Mesh(cap, metal);
        lid.position.z = up * (GLOBE + 0.002);
        group.add(lid);
      }
      group.add(body);
      group.position.copy(home);
      return { group, body, home };
    });
    const stem = viz.add(new Mesh(new CylinderGeometry(0.006, 0.006, 1, 12).rotateX(Math.PI / 2).translate(0, 0, 0.5), metal));
    const flame = viz.add(new Group()), fire = new Mesh(new ConeGeometry(0.019, 0.085, 18).rotateX(Math.PI / 2), new MeshBasicMaterial({ color: 0xff8f2e })), core = new Mesh(new ConeGeometry(0.008, 0.04, 14).rotateX(Math.PI / 2), new MeshBasicMaterial({ color: 0xfff1b8 }));
    core.position.set(0, -0.012, -0.016);
    flame.add(fire, core);

    // Every place that the flame can reach from here.
    const ring = viz.add(new Group()), pale = new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, depthWrite: false, side: DoubleSide });
    ring.add(new Mesh(new RingGeometry(NEAR, FAR, 96).rotateX(Math.PI / 2), pale));
    const rim = new MeshBasicMaterial({ color: QUANTITY.signal, transparent: true, opacity: 0.45 });
    for (const r of [NEAR, FAR]) ring.add(new Mesh(new TorusGeometry(r, 0.0022, 6, 120).rotateX(Math.PI / 2), rim));
    const zone = viz.zone('ball', v(GLOBE, 0, 0), v(0, 0, 0)), gap = viz.line('danger', { width: 0.004, shadow: false }), miss = viz.label('', 'danger'), name = viz.label('', 'signal'), third = viz.line('signal', { width: 0.003, shadow: false });

    /** What the label at the elbow says: on which side of the line from the shoulder to the flame the elbow is. */
    const elbowSide = () => {
      const across = tip.pos.x - cart.pos, up = tip.pos.z - HIGH, aside = across * (elbow.pos.z - HIGH) - up * (elbow.pos.x - cart.pos);
      return Math.abs(across) < 0.1 ? (aside * up > 0 ? 'left' : 'right') : aside * across > 0 ? 'up' : 'down';
    };
    /** The label stands above the elbow, or below it. */
    const labelSide = (says = elbowSide()) => (says === 'up' || (says !== 'down' && elbow.pos.z > HIGH) ? 1 : -1);
    /** Would the label above or below the elbow lie over this place? On a phone it is 36 cm wide. */
    const hides = (stands: number, { x, z }: { x: number; z: number }) => Math.abs(x - elbow.pos.x) < 0.2 && Math.abs(z - elbow.pos.z - stands * 0.08) < 0.07;

    /** Finds a place for the next lantern that asks for one thing, and that a slow player can always reach. */
    const deal = (kind: Kind) => {
      trail.length = 0;
      note();
      first = side;
      const need = -side as 1 | -1, withShelf = kind.endsWith('shelf'), now = { cart: cart.pos, x: tip.pos.x, z: tip.pos.z, side }, across = now.x - now.cart;
      spot.shelf = withShelf;
      for (let tries = 0; tries < 12000; tries++) {
        // Some poses of the arm leave no place for what this lantern should ask. Then a shelf may need a slide, and "far" need not be far.
        const slide = kind.startsWith('far') || kind === 'near' || tries > 1800;
        spot.right = rng.next() < 0.5 ? -1 : 1;
        spot.roof = (need * spot.right) as 1 | -1;
        if (kind === 'near') {
          const angle = rng.range(0, 2 * Math.PI), d = rng.range(0.1, NEAR - 0.028);
          spot.x = now.cart + d * Math.cos(angle);
          spot.z = HIGH + d * Math.sin(angle);
        } else {
          spot.x = spot.right * rng.range(withShelf ? 0.33 : 0.12, 0.52);
          spot.z = rng.range(0.3, 0.78);
        }
        // On the other side of the robot, the same answer turns from "elbow up" into "elbow down". So a shelf comes on the
        // side where the flame is, if it can: there it blocks what the label at the elbow says now.
        if (withShelf && tries < (kind === 'shelf' ? 2000 : 600) && across * spot.right < 0.1) continue;
        // The label at the elbow does not hide it.
        if (tries < 2500 && hides(labelSide(), spot)) continue;
        const r = distance(now.cart, spot.x, spot.z);
        if (kind.startsWith('far') ? r < FAR + 0.05 && tries < 2500 : !slide && (r < NEAR + 0.05 || r > FAR - 0.05)) continue;
        if (kind === 'open' && (spot.z - HIGH) * side * spot.right < 0.15) continue; // this leaves room for the shelf that comes next
        if (Math.hypot(spot.x - now.x, spot.z - now.z) < 0.16) continue;
        // It appears with room around the arm.
        if (room(now.cart, answer(now), spot) < 0.03) continue;
        Object.assign(next, { x: spot.x, z: spot.z, side: withShelf ? need : side });
        Object.assign(gate, next, { z: spot.z - (withShelf ? 0.15 * spot.roof : 0) });
        if (withShelf && (gate.z < LOW || gate.z > TOP || !swings(now, need) || !blocked(spot, side))) continue;
        // One simple way in must be free: slide with the flame, then to the open side of the shelf, then to the lantern.
        let found = false;
        for (let k = 0; !found && k < (slide ? 11 : 1); k++) {
          next.cart = gate.cart = slide ? -RAIL + (2 * RAIL * k) / 10 : now.cart;
          const away = distance(next.cart, spot.x, spot.z);
          found = away > NEAR + 0.05 && away < FAR - 0.05 && (!withShelf || enters(now));
        }
        if (found) break;
      }
      lanterns[lit].group.position.set(spot.x, 0, spot.z);
      zone.pos.set(spot.x, 0, spot.z);
      if (withShelf) {
        turned.identity();
        if (spot.right < 0) turned.multiply(FLIP_SIDE);
        if (spot.roof < 0) turned.multiply(FLIP_UP);
      }
      shelf.place(at.set(spot.x, withShelf ? 0 : -AWAY, spot.z), turned);
      stem.position.set(spot.x, withShelf ? 0.05 : 0, 0);
      stem.scale.z = spot.z + (withShelf && spot.roof > 0 ? BOARD.z : -GLOBE);
      sfx('pop', 0.6);
    };
    /** Is there room to swing the elbow over right here? */
    const swings = (now: Pose, to: 1 | -1): boolean => {
      answer(now, bend);
      answer({ ...now, side: to }, other);
      const turn = Math.atan2(Math.sin(other.shoulder - bend.shoulder), Math.cos(other.shoulder - bend.shoulder)), fold = other.elbow - bend.elbow, first = { ...bend }, most = Math.max(Math.abs(turn), Math.abs(fold));
      for (let k = 0; k <= 12; k++) { // both joints turn at the same speed, so one of them is there first
        const by = (most * k) / 12;
        bend.shoulder = first.shoulder + Math.max(-by, Math.min(by, turn));
        bend.elbow = first.elbow + Math.max(-by, Math.min(by, fold));
        if (room(now.cart, bend, spot) < 0.02) return false;
      }
      return true;
    };
    /** Is there a way in for the flame: straight to the open side of the shelf, or over or under the shoulder? */
    const enters = (now: Pose): boolean => {
      const start = { ...now, side: next.side }, moved = { ...start, cart: next.cart, x: now.x + next.cart - now.cart };
      if (Math.abs(moved.x) > WIDE || !clear(start, moved, spot, 0.02) || !clear(gate, next, spot, 0.014)) return false;
      for (const z of [moved.z, TOP - 0.02, LOW + 0.02]) {
        Object.assign(via, moved, z === moved.z ? {} : { x: next.cart, z });
        if (clear(moved, via, spot, 0.02) && clear(via, gate, spot, 0.02)) return true;
      }
      return false;
    };
    /** Where the elbow would be when the arm hits the shelf: on the side of the roof. */
    const blockedSide = () => (spot.roof > 0 ? 'up' : 'down');
    deal(ROUNDS[0]);

    return {
      lit: () => lit,
      ready: () => pause <= 0 && lit < ROUNDS.length,
      side: () => side,
      /** Where the robot, the flame and the elbow belong for this lantern, and the points before it. For the solution. */
      next, via, gate,
      step(dt) {
        const { flame: hand, robot, flip } = controls, playing = pause <= 0 && lit < ROUNDS.length;
        if (flip.value) {
          side = -side as 1 | -1;
          swinging = true;
          sfx('whoosh', 0.5);
        }
        dark = Math.max(0, dark - dt);
        // The robot slides, and the flame glides to the yellow ball in a straight line.
        if (state === 'back') {
          const to = trail[trail.length - 1];
          arm.toJoints([to.shoulder, to.elbow]);
          slid = to.cart;
          if (Math.abs(arm.joints[0].pos - to.shoulder) + Math.abs(arm.joints[1].pos - to.elbow) < 0.12 && Math.abs(cart.pos - to.cart) < 0.01) {
            if (trail.length > 1) trail.pop();
            else state = 'wait';
          }
        } else if (state === 'wait' && (side !== first || Math.hypot(hand.value.x - asked.x, hand.value.z - asked.z) > 0.005 || Math.abs(robot.value.x - asked.robot) > 0.005)) {
          state = 'free';
          glide.x = tip.pos.x;
          glide.z = tip.pos.z;
        }
        const free = state === 'free', move = free && !swinging; // the elbow swings over on the spot, before the arm goes on
        if (move) slid += Math.max(-0.35 * dt, Math.min(0.35 * dt, robot.value.x - slid));
        const gx = hand.value.x - glide.x, gz = hand.value.z - glide.z, far = Math.hypot(gx, gz), pace = !move ? 0 : Math.min(1, (0.6 * dt) / Math.max(far, 1e-9));
        glide.x += gx * pace;
        glide.z += gz * pace;
        const dx = glide.x - cart.pos, dz = glide.z - HIGH, r = Math.max(1e-6, Math.hypot(dx, dz)), k = Math.max(NEAR + 0.002, Math.min(FAR - 0.0005, r)) / r;
        bendTo(dx * k, dz * k, UPPER, FORE, side, bend);
        want[0] = arm.goal[0] + Math.atan2(Math.sin(bend.shoulder - arm.goal[0]), Math.cos(bend.shoulder - arm.goal[0]));
        want[1] = bend.elbow;
        if (free) arm.toJoints(want);
        drive.ctrl = slid;
        arm.step();
        short = distance(cart.pos, hand.value.x, hand.value.z);

        if (sim.touching(whole, shelf)) {
          if (free) {
            state = 'back';
            asked.x = hand.value.x;
            asked.z = hand.value.z;
            asked.robot = robot.value.x;
            sfx('thud');
            viz.pop('Bump', at.copy(elbow.pos).setY(-0.1), 'danger');
            viz.puff(tip.pos, undefined, { count: 5, size: 0.016, spread: 0.12 });
            tell(side !== next.side ? `With its elbow ${blockedSide()}, the arm bumped the shelf and moved back. This place has a second answer.`
              : side !== first ? 'The shelf stopped the elbow, so the arm moved back to where it has room to flip.'
                : 'The arm bumped the shelf, so it moved back. Bring the flame in from the open side.');
            side = first;
            swinging = false;
          }
          dark = 2;
        } else if (free && (noted += dt) > 0.05) {
          noted = 0;
          note();
          const here = trail[trail.length - 1], still = Math.abs(here.shoulder - want[0]) + Math.abs(here.elbow - want[1]) < 0.05 && (swinging || (far < 0.01 && Math.abs(robot.value.x - cart.pos) < 0.01));
          if (still && (swinging || !spot.shelf || (room(cart.pos, here, spot) > 0.03 && swings({ cart: cart.pos, x: tip.pos.x, z: tip.pos.z, side }, -side as 1 | -1)))) {
            trail.splice(0, trail.length - 1);
            first = side;
          }
          if (still) swinging = false;
        }

        if (pause > 0) {
          pause -= dt;
          if (pause <= 0 && lit < ROUNDS.length) {
            deal(ROUNDS[lit]);
            if (spot.shelf) {
              tell((tip.pos.x - cart.pos) * spot.right > 0 ? `With the elbow ${blockedSide()}, the arm would hit this shelf. This place has a second answer.`
                : `On that side of the robot, this elbow would point ${blockedSide()}, and the arm would hit the shelf.`);
            } else if (lit === 2) tell('This lantern is outside the ring. No angles reach it from here.');
            else if (lit === 4) tell('This lantern is too near. When the arm is folded up, its end is still 15 cm from the shoulder.');
          }
          return;
        }
        warm = inside(playing && dark === 0 && Math.hypot(tip.pos.x - spot.x, tip.pos.z - spot.z) < REACH);
        if (!playing || warm < 1) return;
        lastR = distance(cart.pos, tip.pos.x, tip.pos.z);
        lanterns[lit].body.material = glow;
        viz.pop(`${lit + 1} of ${ROUNDS.length}`, at.copy(tip.pos).setY(-0.1), 'goal');
        sfx('ding');
        lit++;
        pause = 0.8;
        shelf.place(at.set(0, -AWAY, 0));
      },
      progress: () => lit / ROUNDS.length,
      live(n) {
        const r = Math.hypot(tip.pos.x - cart.pos, tip.pos.z - HIGH);
        n.L_1 = UPPER;
        n.L_2 = FORE;
        n.r = r;
        n.c = corner(r);
        n.d = distance(cart.pos, spot.x, spot.z);
        n.lastR = lastR;
        n.lastC = corner(lastR);
      },
      frame() {
        const { flame: hand } = controls, playing = pause <= 0 && lit < ROUNDS.length;
        ring.position.set(cart.pos, 0.13, HIGH);
        flame.visible = dark === 0;
        flame.position.set(tip.pos.x, FRONT, tip.pos.z + 0.06);
        flame.scale.z = 1 + 0.12 * Math.sin(17 * sim.time);
        zone.visible = playing;
        zone.fill = warm;
        stem.visible = playing;
        for (let i = 0; i < lanterns.length; i++) {
          const { group, body, home } = lanterns[i];
          body.visible = i !== lit || !playing;
          if (i < lit) group.position.lerp(home, 0.08);
        }
        const none = short > FAR + 0.004 || short < NEAR - 0.004;
        gap.visible = miss.visible = none;
        if (none) {
          gap.set(at.copy(tip.pos).setY(FRONT), hand.value);
          miss.at(hand.value, -0.07).text = short > FAR ? 'too far' : 'too near';
        }
        // The third side of the triangle that the two links make.
        third.set(at.set(cart.pos, FRONT, HIGH), end.copy(tip.pos).setY(FRONT));
        // Straight or folded flat, the elbow lies on that line, and there is no other side.
        const across = tip.pos.x - cart.pos, up = tip.pos.z - HIGH, aside = (across * (elbow.pos.z - HIGH) - up * (elbow.pos.x - cart.pos)) / Math.hypot(across, up);
        name.visible = Math.abs(aside) > 0.05 && state !== 'back'; // "Bump" stands there first
        const says = elbowSide();
        name.text = `elbow ${says}`;
        const usual = labelSide(says), covers = (stands: number) => hides(stands, hand.value) || (playing && hides(stands, spot)), stands = covers(usual) ? -usual : usual;
        name.visible &&= !covers(stands);
        name.at(elbow.pos, stands * 0.08);
        face.mood = lit === ROUNDS.length ? 'happy' : state === 'back' ? 'dizzy' : none ? 'worried' : 'calm';
      },
    };
  },

  *solution(s) {
    const { run } = s, hand = s.controls.flame.value, tip = s.sim.site('arm_tip');
    const there = () => Math.hypot(tip.pos.x - hand.x, tip.pos.z - hand.z) < 0.01;
    const says = [
      'The flame goes to a place, and both joints follow.',
      'The shelf blocks this side. The second answer has the elbow on the other side.',
      'The lantern is outside the ring, so no angles reach it. The robot has to stand somewhere else.',
      'First flip the elbow, then slide, then come in from the open side.',
      'The lantern is too near for these links. The robot has to move away from it.',
      'The shelf decides the side of the elbow once more.',
    ];
    for (let n = 0; n < ROUNDS.length; n++) {
      yield s.until(() => s.run.lit() === n && s.run.ready());
      s.say(says[n]);
      yield s.wait(0.4);
      const { next, via, gate } = run, shelf = ROUNDS[n].endsWith('shelf');
      if (s.run.side() !== next.side) {
        yield s.tap('flip');
        yield s.wait(1.2);
      }
      const by = next.cart - s.controls.robot.value.x, slow = Math.max(1.6, Math.abs(by) / 0.16); // the robot can keep up
      if (shelf) {
        if (Math.abs(by) > 0.005) {
          yield s.all(s.set('robot', [next.cart, 0, 0], slow), s.set('flame', [hand.x + by, 0, hand.z], slow));
          yield s.until(there);
        }
        if (Math.hypot(via.x - hand.x, via.z - hand.z) > 0.02) {
          yield s.set('flame', [via.x, 0, via.z], 1);
          yield s.until(there);
        }
        yield s.set('flame', [gate.x, 0, gate.z], 1.2);
        yield s.until(there);
        yield s.set('flame', [next.x, 0, next.z], 0.8);
      } else {
        yield s.set('flame', [next.x, 0, next.z], 1.2);
        if (Math.abs(by) > 0.005) {
          yield s.wait(0.6);
          yield s.set('robot', [next.cart, 0, 0], 1.4);
        }
      }
      yield s.until(() => s.run.lit() > n);
    }
  },
});
