import type { Hand } from './l8b-fingers-hands.ts';

const n = (x: number) => String(Math.round(x * 1e5) / 1e5);

/** Bend of one joint of a soft finger, and its rubber: Nm per kPa and Nm/rad. */
export const AIR = { torque: 0.0032, stiffness: 0.4 };
export const SOFT = { angles: [45, 135, 225, 315], parts: 7, part: 0.02, root: 0.04 } as const;

/**
 * Four rubber fingers, each a row of air chambers on a strip that cannot stretch. Air pushes
 * every joint with the same torque, so the finger curls; suction bends it outwards.
 * The actuator `air` takes that torque in Nm. Geoms `soft_0_0`.. from the root to the tip.
 */
export function softHand(): Hand {
  const { angles, parts, part, root } = SOFT;
  const link = (f: number, i: number): string => (i === parts ? '' : `
    <body name="soft_${f}_${i}" pos="0 0 ${i ? -part : 0}" gravcomp="1">
      <joint name="soft_${f}_${i}" axis="0 1 0" range="-25 45" stiffness="${AIR.stiffness}" damping=".004" armature=".00003"/>
      <geom name="soft_${f}_${i}" class="pad" type="capsule" size="${n(0.0125 - i * 0.0005)}" fromto="0 -.007 ${-part / 2} 0 .007 ${-part / 2}" mass=".006" material="rose"/>
      <geom class="look" type="box" size=".002 .012 ${part / 2}" pos="-.011 0 ${-part / 2}" mass=".001" material="shell"/>
      ${link(f, i + 1)}
    </body>`);
  return {
    body: `
      <geom class="look" type="cylinder" size="${n(root + 0.018)} .012" pos="0 0 -.012" material="graphite"/>
      ${angles.map((a, f) => `<body euler="0 0 ${a}" pos="${n(root * Math.cos(a * Math.PI / 180))} ${n(root * Math.sin(a * Math.PI / 180))} -.026" gravcomp="1">
        <geom class="look" type="cylinder" size=".016 .008" material="steel"/>${link(f, 0)}</body>`).join('')}`,
    sections: `
      <tendon><fixed name="air">${angles.map((_, f) => Array.from({ length: parts }, (_, i) => `<joint joint="soft_${f}_${i}" coef="1"/>`).join('')).join('')}</fixed></tendon>
      <actuator><motor name="air" tendon="air"/></actuator>`,
  };
}

/** Fingers of the five-finger hand: place on the palm (y, z in m), the way they curl, link lengths and motor strength. */
export const FINGERS = [
  { name: 'thumb', y: 0.036, z: 0.0225, curl: -1, links: [0.038, 0.032], share: 1.6 },
  { name: 'index', y: -0.036, z: 0.036, curl: 1, links: [0.046, 0.032, 0.022], share: 1 },
  { name: 'middle', y: -0.036, z: 0.009, curl: 1, links: [0.04, 0.028, 0.022], share: 1 },
  { name: 'ring', y: -0.036, z: -0.01, curl: 1, links: [0.038, 0.027, 0.021], share: 1 },
  { name: 'little', y: -0.036, z: -0.028, curl: 1, links: [0.032, 0.024, 0.019], share: 0.8 },
] as const;

/**
 * A hand with a thumb and four fingers. The palm looks along +x, its middle is at `palm`; the fingers
 * pass in front (-y) of what it holds, the thumb behind. Actuators `thumb`, `index`.. pull with newtons.
 * Fingers touch only things with conaffinity bit 2 (the thumb also bit 4), not each other.
 */
export function fiveFingers(palm: readonly [x: number, z: number]): Hand {
  const pulley = [0.012, 0.008, 0.005]; // m
  const link = (f: typeof FINGERS[number], i: number): string => (i === f.links.length ? '' : `
    <body name="${f.name}_${i}" pos="${i ? f.links[i - 1] : 0} 0 0" gravcomp="1">
      <joint name="${f.name}_${i}" axis="0 0 ${f.curl}" range="${i ? '0 95' : '-30 80'}" springref="${i ? 0 : -25}" stiffness=".04" damping=".006" armature=".00015"/>
      <geom class="look" type="cylinder" size=".0088 .0095" material="steel"/>
      <geom name="${f.name}_${i}" class="pad" type="capsule" size=".0078" fromto=".004 0 0 ${n(f.links[i] - 0.003)} 0 0" contype="${f.name === 'thumb' ? 6 : 2}" conaffinity="0" material="${i === f.links.length - 1 ? 'mint' : 'shell'}"/>
      ${link(f, i + 1)}
    </body>`);
  return {
    body: `
      <geom class="look" type="box" size=".02 .022 .014" pos="0 0 -.026" material="graphite"/>
      <body name="palm" pos="${palm[0]} 0 ${palm[1]}" gravcomp="1">
        <geom name="palm" class="pad" type="box" size=".007 .036 .042" contype="2" conaffinity="0" material="graphite"/>
        <geom class="look" type="box" size=".012 .026 .046" pos="-.016 0 .006" material="shell"/>
        ${FINGERS.map((f) => `<body pos=".004 ${f.y} ${f.z}" gravcomp="1">${link(f, 0)}</body>`).join('')}
      </body>`,
    sections: `
      <tendon>${FINGERS.map((f) => `<fixed name="${f.name}">${f.links.map((_, i) => `<joint joint="${f.name}_${i}" coef="${pulley[i]}"/>`).join('')}</fixed>`).join('')}</tendon>
      <actuator>${FINGERS.map((f) => `<motor name="${f.name}" tendon="${f.name}" gear="${f.share}"/>`).join('')}</actuator>`,
  };
}
