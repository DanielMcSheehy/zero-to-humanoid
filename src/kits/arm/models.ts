import type { Point } from '../../core/controls.ts';

/** What the kit needs to know about any arm made of hinges and slides in a row, from base to hand. */
export interface Chain {
  /** Joint names from base to hand. Each needs a `<position>` actuator of the same name with `kp`, `kv` and `forcerange`. */
  joints: readonly string[];
  /** The site to steer. Its z axis points out of the tool. */
  tip: string;
  /** A site for the second goal and for drawing. */
  elbow?: string;
  /** Joint values to start from. The arm also leans towards them when it has a choice. */
  home?: readonly number[];
  /** 2 for an arm that can only move in one plane. Default 3. */
  dims?: 2 | 3;
}

/** Something to hold. Lives in the frame of the mount: z points out of the arm, a gripper opens along x. */
export interface Tool {
  /** Geoms, joints and bodies that go inside the mount body. */
  body: string;
  /** Actuators, tendons and so on that belong to it. */
  sections?: string;
  /** The working point in the mount frame. */
  tip: Point;
}

export interface ArmModel extends Required<Omit<Chain, 'dims'>> {
  dims: 2 | 3;
  name: string;
  /** Where eyes fit on the `<name>_base` body: `viz.face(sim.body('arm_base'), v(...arm.face), 0.04)`. */
  face: Point;
  /** Complete: `bench(arm.xml + ...)`. */
  xml: string;
  /** Only the `<body>`, to put the arm on something that moves. Add `sections` outside the worldbody. */
  body: string;
  sections: string;
}

export interface ArmOptions {
  /** Prefix of every name. Default `arm`. */
  name?: string;
  /** Where the foot stands. */
  pos?: Point;
  /** Turns the base about the vertical, in degrees. 0 reaches to the right. */
  yaw?: number;
  /** Default: a pointer with a ball at the end. */
  tool?: Tool;
  /** Start pose in degrees. */
  home?: readonly number[];
}

const RAD = Math.PI / 180;
const n3 = (x: number) => +x.toFixed(5);
const cyl = (r: number, half: number, pos: string, look: string, mass: number, turned = '') =>
  `<geom type="cylinder" size="${r} ${n3(half)}" pos="${pos}" ${turned} material="${look}" mass="${mass}"/>`;
const ACROSS = 'euler="90 0 0"'; // a cylinder along the pitch axis

const pointer: Tool = {
  body: `<geom type="capsule" fromto="0 0 0 0 0 .04" size=".009" mass=".02" material="steel"/>
    <geom type="sphere" pos="0 0 .05" size=".016" mass=".02" material="brass"/>`,
  tip: [0, 0, 0.05],
};

interface Drive { torque: number; kp: number; kv: number }
const DRIVES: Record<'big' | 'mid' | 'small' | 'tiny', Drive> = {
  big: { torque: 50, kp: 700, kv: 50 },
  mid: { torque: 30, kp: 400, kv: 28 },
  small: { torque: 12, kp: 70, kv: 5 },
  tiny: { torque: 6, kp: 40, kv: 2.5 },
};
/** The motor's own inertia and friction, seen at the joint. */
const JOINT: Record<keyof typeof DRIVES, string> = {
  big: 'armature=".12" damping=".7"', mid: 'armature=".08" damping=".5"',
  small: 'armature=".025" damping=".12"', tiny: 'armature=".015" damping=".07"',
};

function finish(
  name: string, base: string, drives: readonly (keyof typeof DRIVES)[], tool: Tool, home: readonly number[], face: Point, dims: 2 | 3,
): ArmModel {
  const joints = drives.map((_, i) => `${name}_j${i + 1}`);
  if (home.length !== joints.length) throw new Error(`"home" of ${name} needs ${joints.length} angles, not ${home.length}`);
  // The arm and its tool touch the world and each other's world parts, but never themselves.
  const sections = `<default><default class="${name}"><geom contype="2" conaffinity="1"/></default></default>
    <actuator>${drives.map((d, i) => {
      const { torque, kp, kv } = DRIVES[d];
      return `<position name="${joints[i]}" joint="${joints[i]}" kp="${kp}" kv="${kv}" forcerange="${-torque} ${torque}"/>`;
    }).join('')}</actuator>${tool.sections ?? ''}`;
  return {
    name, joints, tip: `${name}_tip`, elbow: `${name}_elbow`, home: home.map((a) => a * RAD), dims, face,
    body: base, sections, xml: `<worldbody>${base}</worldbody>${sections}`,
  };
}

const mount = (name: string, place: string, tool: Tool) => `<body name="${name}_mount" ${place}>
  <geom name="${name}_hand" type="cylinder" size=".03 .008" pos="0 0 -.008" material="graphite" mass=".08"/>
  ${tool.body}<site name="${name}_tip" pos="${tool.tip.join(' ')}"/></body>`;

export interface PlanarOptions extends ArmOptions {
  /** Lengths in metres; two or three of them make two or three joints. Default `[0.32, 0.26]`. */
  links?: readonly number[];
  /** `upright` moves in the picture plane, `flat` over the table. */
  plane?: 'upright' | 'flat';
  /** Height of the first joint above the foot. Default 0.4 upright, 0.1 flat. */
  height?: number;
  /** Joint limits in degrees, one pair per joint. */
  limits?: readonly (readonly [number, number])[];
}

/** Two or three hinges in one plane. All angles 0 is straight to the right; positive turns counter-clockwise. */
export function planarArm(options: PlanarOptions = {}): ArmModel {
  const { name = 'arm', pos = [0, 0, 0], yaw = 0, links = [0.32, 0.26], plane = 'upright', tool = pointer } = options;
  const flat = plane === 'flat', count = links.length;
  if (count !== 2 && count !== 3) throw new Error(`A planar arm has 2 or 3 links, not ${count}`);
  const { height = flat ? 0.1 : 0.4, home = count === 2 ? [70, -80] : [80, -70, -50] } = options;
  const limits = options.limits ?? [[-170, 170], [-150, 150], [-120, 120]];
  // In the arm's own frame every link points along x and every joint turns about z.
  let xml = mount(name, `pos="${links[count - 1]} 0 0" xyaxes="0 1 0 0 0 1"`, tool);
  for (let i = count - 1; i >= 0; i--) {
    const L = links[i], [lo, hi] = limits[i];
    // Forks and single bars take turns, so that the arm can fold through itself.
    const r = 0.046 - 0.006 * i, bar = (z: number, half: number, look: string, mass: number) =>
      `<geom type="box" size="${n3(L / 2)} ${n3(r * 0.68)} ${half}" pos="${n3(L / 2)} 0 ${z}" material="${look}" mass="${n3(mass * L)}"/>
       ${cyl(r, half, `0 0 ${z}`, look, 0.03)}`;
    const shape = i % 2 === 0
      ? `${bar(0.026, 0.008, 'shell', 1.1)}${bar(-0.026, 0.008, 'shell', 1.1)}${cyl(r * 0.55, 0.04, '0 0 0', 'graphite', 0.25)}`
      : `${bar(0, 0.013, 'sky', 1.8)}${cyl(r * 0.6, 0.038, '0 0 0', 'graphite', 0.2)}`;
    const cap = i === count - 1 && i % 2 === 0 ? cyl(0.022, 0.03, `${n3(L - 0.022)} 0 0`, 'graphite', 0.05) : '';
    xml = `<body name="${name}_link${i + 1}" pos="${i === 0 ? '0 0 0' : `${links[i - 1]} 0 0`}">
      <joint name="${name}_j${i + 1}" axis="0 0 1" range="${lo} ${hi}" limited="true" ${JOINT[(['big', 'mid', 'small'] as const)[i]]}/>
      ${i === 1 ? `<site name="${name}_elbow"/>` : ''}${shape}${cap}${xml}</body>`;
  }
  const foot = flat
    ? `${cyl(0.075, 0.012, '0 0 .012', 'graphite', 1)}${cyl(0.045, (height - 0.04) / 2, `0 0 ${n3((height - 0.04) / 2)}`, 'mint', 1)}`
    : `<geom type="box" size=".09 .07 .012" pos="0 .06 .012" material="graphite" mass="1"/>
       <geom type="box" size=".034 .02 ${n3(height / 2)}" pos="0 .075 ${n3(height / 2)}" material="mint" mass="1"/>
       ${cyl(0.05, 0.02, `0 .075 ${height}`, 'mint', 0.3, ACROSS)}${cyl(0.026, 0.012, `0 .046 ${height}`, 'graphite', 0.1, ACROSS)}`;
  const base = `<body name="${name}_base" pos="${pos.join(' ')}" euler="0 0 ${yaw}" childclass="${name}">${foot}
    <body name="${name}_shoulder" pos="0 0 ${height}" ${flat ? '' : 'euler="90 0 0"'}>${xml}</body></body>`;
  return finish(name, base, (['big', 'mid', 'small'] as const).slice(0, count), tool, home, flat ? [0, -0.05, height * 0.45] : [0, 0.05, height * 0.55], 2);
}

export interface SpatialOptions extends ArmOptions {
  /** Floor to shoulder, shoulder to elbow, elbow to wrist, wrist to mount. Default `[0.24, 0.3, 0.26, 0.09]`. */
  links?: readonly [shoulder: number, upper: number, fore: number, hand: number];
}

/** A pitch joint seen from the side: a dark drum between two coloured cheeks. */
const drum = (r: number, half: number) => cyl(r, half, '0 0 0', 'graphite', 0.35 * (r / 0.05) ** 2, ACROSS);
const cheeks = (z: number, r: number, at: number) => [-at, at].map((y) => cyl(r, 0.012, `0 ${y} ${n3(z)}`, 'sky', 0.05, ACROSS)).join('')
  + `<geom type="box" size="${n3(r * 0.72)} ${at} ${n3(r * 0.42)}" pos="0 0 ${n3(z - r * 1.15)}" material="shell" mass=".12"/>`;
const tube = (from: number, to: number, r: number, mass: number) =>
  `<geom type="capsule" fromto="0 0 ${n3(from)} 0 0 ${n3(to)}" size="${r}" material="shell" mass="${mass}"/>`;
const collar = (z: number, r: number) => cyl(r, 0.009, `0 0 ${n3(z)}`, 'graphite', 0.06);

interface Segment { axis: 'roll' | 'pitch'; rise: number; range: number; drive: keyof typeof DRIVES; shape: string; elbow?: boolean }

function spatialArm(options: SpatialOptions, seven: boolean): ArmModel {
  const { name = 'arm', pos = [0, 0, 0], yaw = 0, links = [0.24, 0.3, 0.26, 0.09], tool = pointer } = options;
  const [H, U, F, W] = links, home = options.home ?? (seven ? [0, 10, 0, 95, 0, 75, 0] : [0, 10, 95, 0, 75, 0]);
  const neck = H - 0.1, upperRoll = U * 0.45, foreRoll = F * 0.5; // where the roll joints sit
  const segments: Segment[] = [
    { axis: 'roll', rise: neck, range: 170, drive: 'big', shape: `${cyl(0.058, 0.018, '0 0 .018', 'shell', 0.4)}${cheeks(0.1, 0.05, 0.05)}` },
    ...(seven
      ? [
        { axis: 'pitch', rise: 0.1, range: 120, drive: 'big', shape: `${drum(0.045, 0.038)}${tube(0.03, upperRoll - 0.03, 0.034, 0.4)}` },
        { axis: 'roll', rise: upperRoll, range: 170, drive: 'mid', shape: `${collar(0, 0.038)}${tube(0.03, U - upperRoll - 0.06, 0.031, 0.3)}${cheeks(U - upperRoll, 0.041, 0.043)}` },
      ] as const
      : [
        { axis: 'pitch', rise: 0.1, range: 120, drive: 'big', shape: `${drum(0.045, 0.038)}${tube(0.03, U - 0.06, 0.034, 0.7)}${cheeks(U, 0.041, 0.043)}` },
      ] as const),
    { axis: 'pitch', rise: seven ? U - upperRoll : U, range: 145, drive: 'mid', elbow: true, shape: `${drum(0.037, 0.031)}${tube(0.025, foreRoll - 0.028, 0.028, 0.3)}` },
    { axis: 'roll', rise: foreRoll, range: 175, drive: 'small', shape: `${collar(0, 0.032)}${tube(0.024, F - foreRoll - 0.05, 0.025, 0.18)}${cheeks(F - foreRoll, 0.032, 0.036)}` },
    { axis: 'pitch', rise: F - foreRoll, range: 120, drive: 'small', shape: `${drum(0.028, 0.024)}${tube(0.01, W - 0.045, 0.022, 0.1)}` },
    { axis: 'roll', rise: W - 0.02, range: 175, drive: 'tiny', shape: '' },
  ];
  let xml = mount(name, 'pos="0 0 .02" euler="0 0 180"', tool);
  for (let i = segments.length - 1; i >= 0; i--) {
    const { axis, rise, range, drive, shape, elbow } = segments[i];
    xml = `<body name="${name}_link${i + 1}" pos="0 0 ${n3(rise)}">
      <joint name="${name}_j${i + 1}" axis="${axis === 'roll' ? '0 0 1' : '0 1 0'}" range="${-range} ${range}" limited="true" ${JOINT[drive]}/>
      ${elbow ? `<site name="${name}_elbow"/>` : ''}${shape}${xml}</body>`;
  }
  const base = `<body name="${name}_base" pos="${pos.join(' ')}" euler="0 0 ${yaw}" childclass="${name}">
    ${cyl(0.085, 0.012, '0 0 .012', 'graphite', 1)}${cyl(0.062, neck / 2, `0 0 ${n3(neck / 2)}`, 'mint', 1)}${xml}</body>`;
  return finish(name, base, segments.map((s) => s.drive), tool, home, [0, -0.064, neck * 0.6], 3);
}

/**
 * Turntable, shoulder, elbow, and a wrist of three joints whose axes meet in one point.
 * All angles 0 is straight up; positive shoulder, elbow and wrist angles lean towards the front.
 */
export const sixAxisArm = (options: SpatialOptions = {}): ArmModel => spatialArm(options, false);

/** The same arm with one more joint: the upper arm rolls, so the elbow can swing while the hand stays put. */
export const sevenAxisArm = (options: SpatialOptions = {}): ArmModel => spatialArm(options, true);

export interface GripperOptions {
  /** Prefix of its names. Default `grip`. */
  name?: string;
  /** Widest opening between the pads in metres. Default 0.09. */
  width?: number;
  /** Squeeze of each finger in newtons. Default 25. */
  force?: number;
}

/** Two flat fingers on slides, coupled so that they stay centred. Drive it with `new Gripper(sim)`. */
export function parallelGripper({ name = 'grip', width = 0.09, force = 25 }: GripperOptions = {}): Tool {
  const half = width / 2;
  const finger = (side: 'left' | 'right', s: number) => `<body name="${name}_${side}" pos="0 0 .036">
    <joint name="${name}_${side}" type="slide" axis="${s} 0 0" range="0 ${half}" limited="true" armature=".05" damping="2"/>
    <geom type="box" size=".006 .012 .03" pos="${s * 0.014} 0 .024" material="shell" mass=".04"/>
    <geom name="${name}_pad_${side}" type="box" size=".004 .013 .017" pos="${s * 0.004} 0 .037" material="rubber" mass=".02"
      friction="1.6 .02 .001" priority="1" condim="4" solref=".004 1"/></body>`;
  return {
    body: `<geom type="box" size="${n3(half + 0.022)} .019 .014" pos="0 0 .014" material="graphite" mass=".15"/>
      <geom type="box" size="${n3(half + 0.016)} .012 .005" pos="0 0 .031" material="steel" mass=".04"/>
      ${finger('left', -1)}${finger('right', 1)}`,
    sections: `<tendon><fixed name="${name}"><joint joint="${name}_left" coef="1"/><joint joint="${name}_right" coef="1"/></fixed></tendon>
      <equality><joint joint1="${name}_left" joint2="${name}_right" solref=".005 1"/></equality>
      <actuator><position name="${name}" tendon="${name}" kp="3000" kv="80" forcerange="${-force} ${force}"/></actuator>`,
    tip: [0, 0, 0.073],
  };
}
