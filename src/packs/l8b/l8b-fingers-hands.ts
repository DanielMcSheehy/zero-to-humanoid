import type { ActuatorRef, JointRef, Sim } from '@kit';

/**
 * Finger grippers that hold by contact and friction only.
 *
 * Every hand is MJCF for a body whose flange is at the origin. It points down (-z) and opens along x, seen from -y.
 * Put `hand.body` inside the body that carries it, `hand.sections` next to the worldbody, and `HAND_SETUP` first.
 * All hands start open and have one motor, the actuator `grip`: ctrl > 0 closes with that many newtons
 * (per finger, at the fingertip or pad), ctrl < 0 opens.
 */
export interface Hand { body: string; sections: string }

/** Contact settings and classes: `look` never touches anything, `pad` is finger rubber, `metal` is a bare finger. */
export const HAND_SETUP = `
  <option cone="elliptic" impratio="10"/>
  <default>
    <default class="look"><geom contype="0" conaffinity="0" mass=".01"/></default>
    <default class="metal"><geom friction=".3 .005 .0001" solref=".004 1" mass=".03"/></default>
    <default class="pad"><geom friction="1 .01 .0005" condim="4" solref=".004 1" mass=".01"/></default>
  </default>`;

const n = (x: number) => String(Math.round(x * 1e5) / 1e5);
const STIFF = 'solref=".004 1" solimp=".99 .999 .001"';
const SIDES = [['left', -1], ['right', 1]] as const;

/**
 * A box (half sizes) with rounded long edges. Against a sharp edge MuJoCo may pick the box's own side as the contact
 * direction; on a round edge a tilted pad pushes the way it faces.
 */
export function roundBox(x: number, y: number, z: number, kg: number, look: string, r = 0.006): string {
  return `<geom type="box" size="${n(x - 0.002)} ${y} ${n(z - 0.002)}" mass="${kg * 0.8}" ${look}/>
    ${[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => `<geom type="capsule" size="${r}" mass="${kg * 0.05}" ${look}
      fromto="${n(a * (x - r))} ${n(r - y)} ${n(b * (z - r))} ${n(a * (x - r))} ${n(y - r)} ${n(b * (z - r))}"/>`).join('')}`;
}

/** Makes the other joints copy the first one, and one motor pull them all. */
function oneMotor(joints: readonly string[], gear = 1): string {
  return `<equality>${joints.slice(1).map((j) => `<joint joint1="${j}" joint2="${joints[0]}" ${STIFF}/>`).join('')}</equality>
    <tendon><fixed name="grip">${joints.map((j) => `<joint joint="${j}" coef="1"/>`).join('')}</fixed></tendon>
    <actuator><motor name="grip" tendon="grip" gear="${n(gear)}"/></actuator>`;
}

/** Two flat fingers on straight slides: the pads stay parallel at every width. Joints `jaw_left`, `jaw_right`. */
export function parallelJaw({ width = 0.12, reach = 0.11, pad = 0.022 } = {}): Hand {
  const half = width / 2;
  return {
    body: `
      <geom class="look" type="box" size="${n(half + 0.024)} .024 .016" pos="0 0 -.016" material="graphite"/>
      <geom class="look" type="box" size="${n(half + 0.018)} .008 .004" pos="0 0 -.034" material="steel"/>
      ${SIDES.map(([side, s]) => `<body name="jaw_${side}" pos="${n(s * half)} 0 -.036" gravcomp="1">
        <joint name="jaw_${side}" type="slide" axis="${-s} 0 0" range="0 ${n(half)}" armature=".1" damping="12"/>
        <geom class="look" type="box" size=".014 .018 .008" pos="${s * 0.012} 0 -.004" material="steel"/>
        <geom name="finger_${side}" class="metal" type="box" size=".005 .012 ${n(reach / 2)}" pos="${s * 0.013} 0 ${n(-reach / 2)}" material="shell"/>
        <geom name="pad_${side}" class="pad" type="box" size=".004 .016 ${n(pad)}" pos="${s * 0.004} 0 ${n(pad - reach)}" material="rubber"/>
      </body>`).join('')}`,
    sections: oneMotor(['jaw_left', 'jaw_right']),
  };
}

/**
 * Two fingers that swing on pivots like pliers. The pads are parallel only when the object is `fit` metres wide.
 * `open` is how far each finger swings out, in degrees; at 90 both lie flat, out of the way.
 */
export function swingJaw({ fit = 0.04, reach = 0.11, pad = 0.022, open = 90 } = {}): Hand {
  const pivot = fit / 2 + 0.014;
  return {
    body: `
      <geom class="look" type="box" size="${n(pivot + 0.012)} .024 .016" pos="0 0 -.016" material="graphite"/>
      ${SIDES.map(([side, s]) => `<body name="jaw_${side}" pos="${n(s * pivot)} 0 -.036" euler="0 ${-s * open} 0" gravcomp="1">
        <joint name="jaw_${side}" axis="0 ${s} 0" range="0 ${open + 12}" armature=".0008" damping=".06"/>
        <geom class="look" type="cylinder" size=".012 .02" euler="90 0 0" material="steel"/>
        <geom name="finger_${side}" class="metal" type="box" size=".005 .012 ${n(reach / 2)}" pos="${s * -0.001} 0 ${n(-reach / 2)}" material="shell"/>
        <geom name="pad_${side}" class="pad" type="box" size=".004 .016 ${n(pad)}" pos="${s * -0.01} 0 ${n(pad - reach)}" material="rubber"/>
      </body>`).join('')}`,
    sections: oneMotor(['jaw_left', 'jaw_right'], reach),
  };
}

/** Jaws that slide towards the middle together: three of them centre anything round. Joints and pads `jaw_0`.. `pad_0`.. */
export function chuckJaws({ angles = [90, 210, 330], radius = 0.075, travel = 0.05, height = 0.045, wide = 0.008 } = {}): Hand {
  return {
    body: `
      <geom name="chuck" type="cylinder" size="${n(radius + 0.022)} .015" pos="0 0 -.015" material="graphite" friction=".15" mass="1" priority="1"/>
      ${angles.map((a, i) => `<body name="jaw_${i}" euler="0 0 ${a}" pos="0 0 -.03" gravcomp="1">
        <joint name="jaw_${i}" type="slide" axis="-1 0 0" range="0 ${travel}" armature=".2" damping="25"/>
        <geom class="look" type="box" size=".016 .013 .006" pos="${n(radius + 0.01)} 0 -.004" material="steel"/>
        <geom name="pad_${i}" class="metal" type="box" size=".006 ${wide} ${n(height / 2)}" pos="${n(radius + 0.006)} 0 ${n(-height / 2 - 0.002)}" material="sky"/>
      </body>`).join('')}`,
    sections: oneMotor(angles.map((_, i) => `jaw_${i}`)),
  };
}

/** Finger names and places of the adaptive hand: one thumb against two fingers. */
export const ADAPTIVE = [
  { name: 'thumb', side: -1, y: 0 }, { name: 'near', side: 1, y: -0.026 }, { name: 'far', side: 1, y: 0.026 },
] as const;

/**
 * Three fingers with three joints each, and one cable through all of them; the lone thumb gets as much as both fingers. The cable pulls every joint;
 * a finger part that touches stops, and the pull goes on bending the next one. Springs open the hand.
 * `locked` freezes the two outer joints of each finger: two stiff rods and a thumb.
 * Joints `thumb_0`.. `near_2`, geoms `thumb_0`..; actuator `grip` is the cable force in newtons.
 */
export function adaptiveHand({ links = [0.05, 0.04, 0.032], palm = 0.03, spread = 35, locked = false } = {}): Hand {
  const pulley = [0.011, 0.007, 0.0045]; // m: the root gets the most torque, so it closes first
  const link = (name: string, s: number, i: number): string => (i === links.length ? '' : `
    <body name="${name}_${i}" ${i ? `pos="0 0 ${n(-links[i - 1])}"` : ''} gravcomp="1">
      ${i && locked ? '' : `<joint name="${name}_${i}" axis="0 ${s} 0" range="0 ${i ? 85 : spread + 50}" stiffness="${[0.05, 0.06, 0.06][i]}" damping=".012" armature=".0002"/>`}
      <geom class="look" type="cylinder" size=".0095 .0125" euler="90 0 0" material="steel"/>
      <geom name="${name}_${i}" class="pad" type="box" size=".006 .011 ${n(links[i] / 2 - 0.004)}" pos="0 0 ${n(-links[i] / 2)}" material="${i === 2 ? 'mint' : 'shell'}"/>
      <site name="${name}_${i}a" pos="${s * -0.009} 0 -.008" size=".002"/><site name="${name}_${i}b" pos="${s * -0.009} 0 ${n(0.008 - links[i])}" size=".002"/>
      ${link(name, s, i + 1)}
    </body>`);
  const joints = ADAPTIVE.flatMap(({ name }) => (locked ? [0] : [0, 1, 2]).map((i) => ({ name: `${name}_${i}`, r: pulley[i] / (name === 'thumb' ? 1 : 2) })));
  return {
    body: `
      <geom name="palm" class="pad" type="box" size="${n(palm + 0.008)} .042 .012" pos="0 0 -.012" material="graphite"/>
      ${ADAPTIVE.map(({ name, side, y }) => `<body pos="${n(side * palm)} ${y} -.026" euler="0 ${-side * spread} 0">${link(name, side, 0)}</body>`).join('')}`,
    sections: `
      <tendon><fixed name="grip">${joints.map(({ name, r }) => `<joint joint="${name}" coef="${r}"/>`).join('')}</fixed></tendon>
      <actuator><motor name="grip" tendon="grip"/></actuator>
      <contact>${ADAPTIVE.map(({ name }) => `<exclude body1="hand" body2="${name}_0"/>`).join('')}</contact>`,
  };
}

/**
 * Two fin ray fingers on a parallel jaw. Each is a triangle: a front and a back belt that bend but do not stretch,
 * joined at the tip, with stiff ribs on hinges between them. A push in the middle makes the tip lean in.
 * Front parts are the geoms `fin_left_1`.. `fin_left_5`, from the root to the tip.
 */
export function finRayJaw({ width = 0.13, height = 0.12, depth = 0.045, ribs = 5, stiffness = 0.05 } = {}): Hand {
  const half = width / 2, h = height / ribs;
  const sections: string[] = [];
  const belt = (side: string, s: number, which: 'fin' | 'back', k: number): string => {
    if (k > ribs) return '';
    const back = which === 'back', lean = back ? -s * depth / ribs : 0;
    const length = Math.hypot(lean, h), tilt = Math.atan2(-lean, h) * 180 / Math.PI;
    const first = k === 1;
    return `<body name="${which}_${side}_${k}" pos="${first ? (back ? n(s * depth) : 0) : n(lean)} 0 ${first ? 0 : n(-h)}" gravcomp="1">
      <joint name="${which}_${side}_${k}" axis="0 1 0" stiffness="${stiffness}" damping=".003" armature=".00003"/>
      <geom name="${which}_${side}_${k}" class="${back ? 'look' : 'pad'}" type="box" size=".0025 .016 ${n(length / 2)}" pos="${n(lean / 2 + (back ? 0 : s * 0.0025))} 0 ${n(-h / 2)}" euler="0 ${n(tilt)} 0" material="${back ? 'iron' : 'mint'}" mass=".003"/>
      <site name="${which}_${side}_${k}" pos="${n(lean)} 0 ${n(-h)}" size=".002"/>
      ${belt(side, s, which, k + 1)}
    </body>`;
  };
  for (const [side] of SIDES) {
    sections.push(`<equality><connect site1="fin_${side}_${ribs}" site2="back_${side}_${ribs}" ${STIFF}/></equality>`);
    for (let k = 1; k < ribs; k++) {
      sections.push(`<tendon><spatial name="rib_${side}_${k}" width=".003" material="iron"><site site="fin_${side}_${k}"/><site site="back_${side}_${k}"/></spatial></tendon>
        <equality><tendon tendon1="rib_${side}_${k}" ${STIFF}/></equality>`);
    }
  }
  return {
    body: `
      <geom class="look" type="box" size="${n(half + 0.024)} .024 .016" pos="0 0 -.016" material="graphite"/>
      ${SIDES.map(([side, s]) => `<body name="jaw_${side}" pos="${n(s * half)} 0 -.042" gravcomp="1">
        <joint name="jaw_${side}" type="slide" axis="${-s} 0 0" range="0 ${n(half)}" armature=".1" damping="12"/>
        <geom class="look" type="box" size="${n(depth / 2 + 0.004)} .018 .006" pos="${n(s * depth / 2)} 0 .004" material="steel"/>
        ${belt(side, s, 'fin', 1)}${belt(side, s, 'back', 1)}
      </body>`).join('')}`,
    sections: oneMotor(['jaw_left', 'jaw_right']) + sections.join(''),
  };
}

export interface HoistOptions { x: readonly [number, number]; z: readonly [number, number]; at: readonly [x: number, z: number]; beam?: number; posts?: readonly [left: number, right: number] }

/** A crane that carries a hand along x and z on strong servos. The hand sits in the body `hand`; its flange is at `at`. */
export function hoist(hand: Hand, { x, z, at, beam = z[1] + 0.12, posts = [x[0] - 0.09, x[1] + 0.09] }: HoistOptions): Hand {
  const mid = (posts[0] + posts[1]) / 2, half = (posts[1] - posts[0]) / 2;
  const post = (x: number) => `<geom class="look" type="box" size=".014 .014 ${n(beam / 2)}" pos="${n(x)} .09 ${n(beam / 2)}" material="graphite"/>`;
  return {
    body: `
      <geom class="look" type="box" size="${n(half + 0.014)} .016 .016" pos="${n(mid)} .09 ${n(beam)}" material="graphite"/>${posts.map(post).join('')}
      <body name="trolley" pos="${at[0]} 0 ${n(beam)}" gravcomp="1">
        <joint name="hoist_x" type="slide" axis="1 0 0" armature="2"/>
        <geom class="look" type="box" size=".034 .05 .022" pos="0 .05 0" mass=".5" material="steel"/>
        <body name="hand" pos="0 0 ${n(at[1] - beam)}" gravcomp="1">
          <joint name="hoist_z" type="slide" axis="0 0 1" armature="2"/>
          <geom name="wrist" class="look" type="box" size=".034 .03 .026" pos="0 0 .026" mass=".5" material="player"/>
          <geom name="stem" class="look" type="capsule" size=".011" fromto="0 0 .05 0 0 ${n(Math.max(0.06, beam - z[0]))}" material="steel"/>
          ${hand.body}
        </body>
      </body>`,
    sections: `${hand.sections}
      <actuator><position name="hoist_x" joint="hoist_x" kp="12000" dampratio="1"/><position name="hoist_z" joint="hoist_z" kp="12000" dampratio="1"/></actuator>`,
  };
}

/** Drives a `hoist` smoothly towards a place. */
export class Hoist {
  private readonly axes: readonly { joint: JointRef; motor: ActuatorRef; start: number }[];
  private readonly speed: number;
  constructor(sim: Sim, at: readonly [x: number, z: number], speed = 0.45) {
    this.speed = speed;
    this.axes = (['hoist_x', 'hoist_z'] as const).map((name, i) => ({ joint: sim.joint(name), motor: sim.actuator(name), start: at[i] }));
  }
  get x(): number { return this.axes[0].start + this.axes[0].joint.pos; }
  get z(): number { return this.axes[1].start + this.axes[1].joint.pos; }
  /** Call every step. */
  to(x: number, z: number, dt: number): void {
    this.drive(0, x, dt);
    this.drive(1, z, dt);
  }
  private drive(axis: number, goal: number, dt: number): void {
    const { motor, start } = this.axes[axis], most = this.speed * dt;
    motor.ctrl += Math.max(-most, Math.min(most, goal - start - motor.ctrl));
  }
}
