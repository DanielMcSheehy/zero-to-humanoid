/** Walking robots for challenges: `import { humanoid, Humanoid } from '../../kits/legged/index.ts'`. See README.md. */
export { humanoid, planarBiped, quadruped } from './models.ts';
export type { ModelOptions } from './models.ts';
export { Humanoid, PlanarBiped } from './biped.ts';
export { Quadruped } from './quadruped.ts';
export type { Command, Foot, Imu, LeggedRobot, Mode, Motor } from './robot.ts';
export { BalanceView, FootForces, MotorHeat, RobotFace } from './view.ts';
