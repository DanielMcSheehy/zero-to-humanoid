/** What each level adds to the robot, and what to say when it is on. */
export const LAYERS = [
  ['Frame and stand', 'Every robot starts with something that holds.'],
  ['Skeleton', 'Bones and joints. Now it has a shape you can calculate.'],
  ['Motors', 'Every joint can push and pull now.'],
  ['Wiring and battery', 'Power reaches every motor.'],
  ['Head and sensors', 'Eyes, ears and an antenna to sense the world.'],
  ['Control core', 'A steady core that keeps it in balance.'],
  ['Legs', 'Feet on the ground, ready to go places.'],
  ['Arms and hands', 'Now it can reach out and hold things.'],
  ['Outer shell and power', 'It is awake. Say hello!'],
] as const;

/** The walk with the finished robot, once every level is done. A lab entry: it is not in the curriculum. */
export const FINALE = 'victory-walk';
