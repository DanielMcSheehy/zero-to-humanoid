/**
 * The three machines as MJCF sections for `bench()`. All are our own designs, made of primitive shapes.
 * x is forward, y is left, z is up. Joint, actuator and the drawn motor (a geom) share a name.
 * Actuators are plain torque motors.
 */

export interface ModelOptions {
  /** Where the robot stands, metres. Default 0, 0. */
  x?: number;
  y?: number;
  /** Which way it looks, degrees, counter-clockwise from +x. Default 0. Not for the planar biped. */
  heading?: number;
  /** Put in front of every name, for two robots in one scene: 'a_' gives `a_torso`. Default none. */
  prefix?: string;
  /** Kilograms added to the chest: a backpack or a battery. The controller takes it into account. Default 0. */
  payload?: number;
}

/** Lengths in metres, bend of the knees in degrees. `face`: where the eyes go on the head. */
export const HUMANOID = { thigh: 0.28, shank: 0.28, ankle: 0.06, hip: 0.09, crouch: 17, face: { at: { x: 0, y: -0.087, z: 0.09 }, size: 0.08 } } as const;
export const PLANAR = { thigh: 0.26, shank: 0.26, ankle: 0.05, crouch: 20, face: { at: { x: 0, y: -0.067, z: 0.068 }, size: 0.062 } } as const;
export const QUADRUPED = { thigh: 0.2, shank: 0.2, foot: 0.022, hipX: 0.19, hipY: 0.055, abduct: 0.075, crouch: 42, face: { at: { x: 0, y: -0.071, z: 0.032 }, size: 0.052 } } as const;

const rad = Math.PI / 180;
const SIDES = [['left', 1], ['right', -1]] as const;

/** Hip height above the floor with the knees bent by `2 * crouch` degrees. */
const hipHeight = (m: { thigh: number; shank: number; crouch: number }, foot: number) => (m.thigh + m.shank) * Math.cos(m.crouch * rad) + foot;
export const humanoidHip = hipHeight(HUMANOID, HUMANOID.ankle);
export const planarHip = hipHeight(PLANAR, PLANAR.ankle);
export const quadrupedHip = hipHeight(QUADRUPED, QUADRUPED.foot);

/** Robot parts touch the world, never each other: contype 0 meets only things with contype 1. */
const defaults = (p: string, damping: number, armature: number) => `
<default><default class="${p}robot">
  <joint damping="${damping}" armature="${armature}" limited="true"/>
  <geom contype="0" conaffinity="1" condim="3" friction="1 .005 .0001"/>
  <default class="${p}look"><geom contype="0" conaffinity="0" mass="0"/></default>
</default></default>`;

const motor = (name: string, limit: number) => `<motor name="${name}" joint="${name}" ctrllimited="true" ctrlrange="${-limit} ${limit}"/>`;
const imu = (p: string) => `<sensor><gyro name="${p}gyro" site="${p}imu"/><accelerometer name="${p}accelerometer" site="${p}imu"/><framequat name="${p}orientation" objtype="site" objname="${p}imu"/></sensor>`;

/** 1.3 m, 37 kg, 23 joints: legs 6 each, waist 1, arms 4 each, neck 2. */
export function humanoid({ x = 0, y = 0, heading = 0, prefix: p = '', payload = 0 }: ModelOptions = {}): string {
  const { thigh, shank, ankle, hip } = HUMANOID;
  const leg = ([side, s]: (typeof SIDES)[number]) => `
    <body name="${p}${side}_hip" pos="0 ${s * hip} 0">
      <joint name="${p}${side}_hip_yaw" axis="0 0 1" range="-50 50"/>
      <geom name="${p}${side}_hip_yaw" type="cylinder" size=".042 .03" pos="0 0 .035" mass=".7" material="graphite"/>
      <body name="${p}${side}_hip_side">
        <joint name="${p}${side}_hip_roll" axis="1 0 0" range="-40 40"/>
        <geom name="${p}${side}_hip_roll" type="cylinder" size=".04 .045" euler="0 90 0" mass=".7" material="graphite"/>
        <body name="${p}${side}_thigh">
          <joint name="${p}${side}_hip_pitch" axis="0 1 0" range="-120 60"/>
          <geom name="${p}${side}_hip_pitch" type="cylinder" size=".048 .03" pos="0 ${s * 0.03} 0" euler="90 0 0" mass=".6" material="graphite"/>
          <geom type="capsule" size=".046" fromto="0 ${s * 0.012} -.06 0 ${s * 0.004} ${-thigh + 0.07}" mass="1.6" material="shell"/>
          <body name="${p}${side}_shank" pos="0 0 ${-thigh}">
            <joint name="${p}${side}_knee" axis="0 1 0" range="0 140"/>
            <geom name="${p}${side}_knee" type="cylinder" size=".045 .042" euler="90 0 0" mass=".5" material="graphite"/>
            <geom class="${p}look" type="cylinder" size=".026 .046" euler="90 0 0" material="sky"/>
            <geom type="capsule" size=".036" fromto="0 0 -.06 0 0 ${-shank + 0.05}" mass=".6" material="shell"/>
            <body name="${p}${side}_ankle" pos="0 0 ${-shank}">
              <joint name="${p}${side}_ankle_pitch" axis="0 1 0" range="-60 45"/>
              <geom name="${p}${side}_ankle_pitch" type="sphere" size=".03" mass=".15" material="graphite"/>
              <body name="${p}${side}_foot">
                <joint name="${p}${side}_ankle_roll" axis="1 0 0" range="-30 30"/>
                <geom name="${p}${side}_foot" type="box" size=".105 .045 .014" pos=".025 0 ${-ankle + 0.014}" mass=".4" material="graphite"/>
                <geom class="${p}look" type="box" size=".085 .038 .014" pos=".025 0 ${-ankle + 0.038}" material="shell"/>
                <site name="${p}${side}_sole" pos=".025 0 ${-ankle}" group="4"/>
              </body>
            </body>
          </body>
        </body>
      </body>
    </body>`;
  const arm = ([side, s]: (typeof SIDES)[number]) => `
    <body name="${p}${side}_shoulder" pos="0 ${s * 0.155} .285">
      <joint name="${p}${side}_shoulder_pitch" axis="0 1 0" range="-170 90"/>
      <geom name="${p}${side}_shoulder_pitch" type="sphere" size=".046" mass=".45" material="graphite"/>
      <body name="${p}${side}_upper_arm" pos="0 ${s * 0.035} 0">
        <joint name="${p}${side}_shoulder_roll" axis="${s} 0 0" range="-10 150"/>
        <joint name="${p}${side}_shoulder_yaw" axis="0 0 1" range="-90 90"/>
        <geom type="capsule" size=".034" fromto="0 ${s * 0.008} -.03 0 ${s * 0.012} -.15" mass=".9" material="shell"/>
        <body name="${p}${side}_forearm" pos="0 ${s * 0.014} -.19">
          <joint name="${p}${side}_elbow" axis="0 1 0" range="-140 0"/>
          <geom name="${p}${side}_elbow" type="sphere" size=".034" mass=".25" material="graphite"/>
          <geom type="capsule" size=".029" fromto="0 0 -.045 0 0 -.14" mass=".6" material="shell"/>
          <geom name="${p}${side}_hand" type="ellipsoid" size=".026 .02 .036" pos="0 0 -.195" mass=".3" material="sky"/>
          <site name="${p}${side}_hand" pos="0 0 -.2" group="4"/>
        </body>
      </body>
    </body>`;
  return `${defaults(p, 0.4, 0.02)}
<worldbody><body name="${p}pelvis" pos="${x} ${y} ${humanoidHip}" euler="0 0 ${heading}" childclass="${p}robot">
  <freejoint name="${p}root"/>
  <geom type="box" size=".06 .085 .04" pos="0 0 .085" mass="4" material="shell"/>
  <geom class="${p}look" type="box" size=".045 .03 .05" pos="0 0 .02" material="shell"/>
  ${SIDES.map(leg).join('')}
  <body name="${p}torso" pos="0 0 .14">
    <joint name="${p}waist" axis="0 0 1" range="-80 80"/>
    <geom name="${p}waist" type="cylinder" size=".05 .02" pos="0 0 .005" mass="1" material="graphite"/>
    <geom type="box" size=".072 .1 .06" pos="0 0 .08" mass="4" material="shell"/>
    <geom type="box" size=".085 .125 .09" pos="0 0 .225" mass="8" material="shell"/>
    <geom type="box" size=".03 .085 .11" pos="-.105 0 .19" mass="${1.5 + payload}" material="graphite"/>
    <geom name="${p}lamp" class="${p}look" type="cylinder" size=".02 .004" pos=".086 0 .25" euler="0 90 0" material="sky"/>
    <site name="${p}imu" pos="0 0 .1" group="4"/>
    ${SIDES.map(arm).join('')}
    <body name="${p}neck" pos="0 0 .33">
      <joint name="${p}neck_yaw" axis="0 0 1" range="-80 80"/>
      <geom name="${p}neck_yaw" type="cylinder" size=".032 .022" pos="0 0 0" mass=".3" material="graphite"/>
      <!-- Turned a quarter: a viz.face() looks along the -y of its body, and that must be forward. -->
      <body name="${p}head" pos="0 0 .025" euler="0 0 90">
        <joint name="${p}neck_pitch" axis="1 0 0" range="-30 40"/>
        <geom type="box" size=".095 .085 .075" pos="0 0 .085" mass="1.6" material="shell"/>
        <geom class="${p}look" type="cylinder" size=".03 .1" pos="0 .005 .085" euler="0 90 0" material="graphite"/>
      </body>
    </body>
  </body>
</body></worldbody>
<actuator>
  ${SIDES.map(([side]) => motor(`${p}${side}_hip_yaw`, 60) + motor(`${p}${side}_hip_roll`, 100) + motor(`${p}${side}_hip_pitch`, 100) + motor(`${p}${side}_knee`, 140) + motor(`${p}${side}_ankle_pitch`, 60) + motor(`${p}${side}_ankle_roll`, 40)).join('')}
  ${motor(`${p}waist`, 60)}
  ${SIDES.map(([side]) => motor(`${p}${side}_shoulder_pitch`, 25) + motor(`${p}${side}_shoulder_roll`, 25) + motor(`${p}${side}_shoulder_yaw`, 15) + motor(`${p}${side}_elbow`, 25)).join('')}
  ${motor(`${p}neck_yaw`, 8)}${motor(`${p}neck_pitch`, 8)}
</actuator>${imu(p)}`;
}

/** 0.95 m, 16 kg, 6 joints. The root slides and pitches in the x-z plane: it cannot fall sideways. */
export function planarBiped({ x = 0, y = 0, prefix: p = '', payload = 0 }: Omit<ModelOptions, 'heading'> = {}): string {
  const { thigh, shank, ankle } = PLANAR;
  const leg = ([side, s]: (typeof SIDES)[number]) => `
    <body name="${p}${side}_thigh" pos="0 ${s * 0.075} 0">
      <joint name="${p}${side}_hip_pitch" axis="0 1 0" range="-120 80"/>
      <geom name="${p}${side}_hip_pitch" type="cylinder" size=".042 .03" euler="90 0 0" mass=".5" material="graphite"/>
      <geom type="capsule" size=".034" fromto="0 0 -.05 0 0 ${-thigh + 0.055}" mass=".9" material="${s > 0 ? 'sky' : 'shell'}"/>
      <body name="${p}${side}_shank" pos="0 0 ${-thigh}">
        <joint name="${p}${side}_knee" axis="0 1 0" range="0 140"/>
        <geom name="${p}${side}_knee" type="cylinder" size=".036 .032" euler="90 0 0" mass=".3" material="graphite"/>
        <geom type="capsule" size=".028" fromto="0 0 -.045 0 0 ${-shank + 0.04}" mass=".5" material="${s > 0 ? 'sky' : 'shell'}"/>
        <body name="${p}${side}_foot" pos="0 0 ${-shank}">
          <joint name="${p}${side}_ankle_pitch" axis="0 1 0" range="-60 60"/>
          <geom name="${p}${side}_ankle_pitch" type="cylinder" size=".024 .03" euler="90 0 0" mass=".1" material="graphite"/>
          <geom name="${p}${side}_foot" type="box" size=".08 .035 .012" pos=".015 0 ${-ankle + 0.012}" mass=".3" material="graphite"/>
          <site name="${p}${side}_sole" pos=".015 0 ${-ankle}" group="4"/>
        </body>
      </body>
    </body>`;
  return `${defaults(p, 0.2, 0.01)}
<worldbody><body name="${p}torso" pos="${x} ${y} ${planarHip}" childclass="${p}robot">
  <joint name="${p}root_x" type="slide" axis="1 0 0" limited="false" damping="0" armature="0"/>
  <joint name="${p}root_z" type="slide" axis="0 0 1" limited="false" damping="0" armature="0"/>
  <joint name="${p}root_pitch" axis="0 1 0" limited="false" damping="0" armature="0"/>
  <geom type="box" size=".05 .04 .035" pos="0 0 .01" mass="2.5" material="graphite"/>
  <geom type="box" size=".075 .085 .09" pos="0 0 .15" mass="${7 + payload}" material="shell"/>
  <geom class="${p}look" type="cylinder" size=".03 .02" pos="0 0 .255" material="graphite"/>
  <site name="${p}imu" pos="0 0 .12" group="4"/>
  ${SIDES.map(leg).join('')}
  <body name="${p}head" pos="0 0 .26" euler="0 0 90"><geom type="box" size=".075 .065 .055" pos="0 0 .065" mass=".9" material="shell"/></body>
</body></worldbody>
<actuator>${SIDES.map(([side]) => motor(`${p}${side}_hip_pitch`, 60) + motor(`${p}${side}_knee`, 60) + motor(`${p}${side}_ankle_pitch`, 30)).join('')}</actuator>${imu(p)}`;
}

/** 0.33 m at the back, 12 kg, 12 joints: 3 for each leg. */
export function quadruped({ x = 0, y = 0, heading = 0, prefix: p = '', payload = 0 }: ModelOptions = {}): string {
  const { thigh, shank, foot, hipX, hipY, abduct } = QUADRUPED;
  const leg = ([side, s]: (typeof SIDES)[number], [end, e]: readonly ['front' | 'rear', number]) => {
    const n = `${p}${end}_${side}`;
    return `
    <body name="${n}_hip" pos="${e * hipX} ${s * hipY} 0">
      <joint name="${n}_hip_roll" axis="1 0 0" range="-50 50"/>
      <geom name="${n}_hip_roll" type="cylinder" size=".036 .03" euler="0 90 0" mass=".45" material="graphite"/>
      <body name="${n}_thigh" pos="0 ${s * abduct} 0">
        <joint name="${n}_hip_pitch" axis="0 1 0" range="-60 170"/>
        <geom name="${n}_hip_pitch" type="cylinder" size=".038 .024" pos="0 ${s * -0.012} 0" euler="90 0 0" mass=".45" material="graphite"/>
        <geom type="capsule" size=".023" fromto="0 0 -.03 0 0 ${-thigh + 0.02}" mass=".35" material="shell"/>
        <body name="${n}_shank" pos="0 0 ${-thigh}">
          <joint name="${n}_knee" axis="0 1 0" range="-155 -20"/>
          <geom name="${n}_knee" type="sphere" size=".024" mass=".05" material="graphite"/>
          <geom type="capsule" size=".014" fromto="0 0 -.02 0 0 ${-shank + 0.015}" mass=".09" material="graphite"/>
          <geom name="${n}_foot" type="sphere" size="${foot}" pos="0 0 ${-shank}" mass=".05" material="rubber"/>
          <site name="${n}_sole" pos="0 0 ${-shank}" group="4"/>
        </body>
      </body>
    </body>`;
  };
  const legs = ([['front', 1], ['rear', -1]] as const).flatMap((end) => SIDES.map((side) => ({ name: `${p}${end[0]}_${side[0]}`, xml: leg(side, end) })));
  return `${defaults(p, 0.1, 0.008)}
<worldbody><body name="${p}torso" pos="${x} ${y} ${quadrupedHip}" euler="0 0 ${heading}" childclass="${p}robot">
  <freejoint name="${p}root"/>
  <geom type="box" size=".15 .075 .05" pos="0 0 .01" mass="${5 + payload}" material="shell"/>
  <geom type="box" size=".05 .06 .042" pos=".185 0 .005" mass=".6" material="graphite"/>
  <geom type="box" size=".05 .06 .042" pos="-.185 0 .005" mass=".6" material="graphite"/>
  <geom class="${p}look" type="box" size=".07 .045 .012" pos="-.03 0 .068" material="sky"/>
  <site name="${p}imu" pos="0 0 0" group="4"/>
  ${legs.map((l) => l.xml).join('')}
  <body name="${p}head" pos=".235 0 .045" euler="0 0 90"><geom type="box" size=".062 .05 .045" pos="0 -.02 .03" mass=".5" material="shell"/></body>
</body></worldbody>
<actuator>${legs.map(({ name }) => motor(`${name}_hip_roll`, 24) + motor(`${name}_hip_pitch`, 24) + motor(`${name}_knee`, 36)).join('')}</actuator>${imu(p)}`;
}
