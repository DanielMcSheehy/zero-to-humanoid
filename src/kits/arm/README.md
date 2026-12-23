# The arm kit

Arms that a challenge puts in its scene and gives orders to. Everything comes from `../../kits/arm/index.ts`.
Every feature in one file: `src/packs/_arm-lab/arm-lab.challenge.ts`, at `#/play/arm-lab`.

```ts
const model = sixAxisArm({ tool: parallelGripper() });          // top of the file
mjcf: bench(model.xml + `<worldbody>...</worldbody>`),
controls: { hand: { type: 'handle', label: 'Hand', at: [0.3, 0, 0.31], x: [0, 0.6], z: [0.03, 0.6] } },
start({ sim, viz, controls }) {
  const arm = openArm({ sim, viz }, model), gripper = new Gripper(sim), down = aim(v(0, 0, -1));
  arm.show.jacobian();
  return {
    step() { arm.toHand(controls.hand.value, down); arm.step(); },  // an order, then one step()
    frame() { arm.frame(); },                                       // only for `show`
    ...
```

## Models

| | Joints | `links` (metres) | Hand at home, without and with gripper |
| --- | --- | --- | --- |
| `planarArm` | 2 or 3, as many as links; `plane: 'upright' \| 'flat'`, `height`, `limits` | `[0.32, 0.26]` | `.41 0 .65`, `.44 0 .64` |
| `sixAxisArm` | turntable, shoulder, elbow, 3 in the wrist | floor-shoulder-elbow-wrist-mount `[0.24, 0.3, 0.26, 0.09]` | `.3 0 .33`, `.3 0 .31` |
| `sevenAxisArm` | the same plus a roll in the upper arm | the same | `.3 0 .33`, `.3 0 .31` |

All take `name` (`arm`), `pos`, `yaw`, `home` (degrees) and `tool`. Names: bodies `arm_base arm_link1.. arm_mount`, joints and actuators `arm_j1..`, sites `arm_tip arm_elbow`, geom `arm_hand`. Face: `viz.face(sim.body('arm_base'), v(...model.face), 0.04)`.
On something that moves: put `model.body` inside its body, and `model.sections` outside the worldbody.

A tool of your own is `{ body, sections?, tip }`: MJCF inside the mount, where z points out and a gripper opens along x; `tip` is its working point. `parallelGripper({ width, force })` with `new Gripper(sim)`: `open() close() target gap touches(body) holds(body)`.

Any other row of hinges and slides works too: `openArm(ctx, { joints: ['a', 'b'], tip: 'site' })`. Each joint needs a range and a `<position kp kv forcerange>` actuator with the joint's name.

## The arm

| Order | Effect |
| --- | --- |
| `toJoints(q)` | every joint to its value, within `speed` and `accel` |
| `toHand(pos, quat?, elbow?)` | the hand follows a point, at most `handSpeed`. `miss` and `turnMiss` say what is out of reach. `elbow`: a point that pulls the elbow of the 7-axis arm |
| `toSpring(pos, quat?)` | impedance: gives way by force / `stiffness`, calmed by `damping` |
| `float()` | motors only carry the weight |
| `toTorques(t)` | your own controller, on top of gravity compensation |

An order stays until the next one; repeating it every step is fine. `gravity` (1) is the share of its weight the arm cancels in every mode, `payload` the kilograms it knows it carries. `place(q)` teleports.

Ask: `tip.pos/quat/vel`, `joints[i].pos`, `motors[i].force`, `handAt(q, out, outQuat?)` is forward kinematics, `solve(pos, quat?, elbow?)` is inverse kinematics (`ok q miss turnMiss iterations`), `jacobian()` is 6 rows (velocity, spin) by n, `dexterity()` is 0 at a singularity.

Show: `axes frames jacobian ellipse reach ghost handGhost`, each with `.visible`. `ghost()` shows where the arm is heading, or `.pose(q)`; `handGhost().set(pos, quat)` shows a target.

`aim(direction)` makes a hand orientation: tool along `direction`, gripper opening across the picture. For a `flat` arm pass `side`: `aim(dir, undefined, v(0, 0, 1))`.

## Pitfalls

- `toHand(pos)` without `quat` lets the hand tilt as it likes. For picking, pass `aim(v(0, 0, -1))`.
- A planar arm cannot leave its plane: set the third coordinate yourself (upright: `y` of the arm), or `miss` counts it.
- Stuck at a joint limit, `toHand` swings over to another pose, away from the straight path. `detours = false` stops that.
- `solve` takes about 0.1 ms, but up to 10 ms when the target is out of reach. Call it on events, not every step; `starts = 1` keeps it short.
- `solve` and `jacobian` refill one array. Copy what you keep: `answer.q.slice()`.
- The spring is exact only where nothing touches the arm and no motor is at its torque limit. Tested up to 3000 N/m; stiffer is untested.
- The arm does not collide with itself or with another arm of the kit. Tools collide with the world.
- `reach()` is drawn where the base stands at the start. For 6 and 7 axes it is the outer skin only, for any hand orientation.
- Simplified: motors are ideal up to their torque limit, with a little friction and rotor inertia, and no gear play.
