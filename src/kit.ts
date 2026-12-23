/** Everything a challenge needs: `import { bench, defineChallenge } from '@kit'`. */
export { defineChallenge } from './core/challenge.ts';
export type { Challenge, Context, Run, Sfx } from './core/challenge.ts';
export type { LiveControls, Point } from './core/controls.ts';
export { bench } from './core/mjcf.ts';
export type { ActuatorRef, BodyRef, EqualityRef, GeomRef, JointRef, SensorRef, Sim, SiteRef, TendonRef, Vec3 } from './core/sim.ts';
export type { Action, SolutionScript, Solver } from './core/solution.ts';
export { QUANTITY, heat } from './viz/palette.ts';
export type { MaterialName, Quantity } from './viz/palette.ts';
export type { Arrow, Face, Label, Line, Trail, Twist, Zone } from './viz/viz.ts';
export { Vector3 as V3, Quaternion } from 'three';
/** A vector literal: `v(0, 0, 1)`. */
export const v = (x: number, y: number, z: number) => ({ x, y, z });
export { QOS } from './ros/graph.ts';
export type { Parameter, Publisher, Ros, RosNode, Subscription } from './ros/graph.ts';
export { defineAction, defineMessage, defineService } from './ros/messages.ts';
