# Legged kit

Three robots that stand, walk and fall in MuJoCo. Only motor torques move them: no hidden force on the body.
Full example: `src/packs/_legged-lab/legged.challenge.ts`, open it at `#/play/legged`.

```ts
import { bench } from '@kit';
import { BalanceView, Humanoid, RobotFace, humanoid } from '../../kits/legged/index.ts';

mjcf: bench(humanoid({ x: -0.5, heading: 0 })),
start({ sim, controls, viz, fail }) {
  const robot = new Humanoid(sim), balance = new BalanceView(viz, robot), face = new RobotFace(viz, robot);
  return {
    step() {
      robot.command.forward = controls.drive.value.y * 0.6; // m/s
      robot.step(); // last, once per physics step
      if (robot.fallen) fail('It fell.');
    },
    frame() { balance.update(); face.update(); },
```

| Robot | MJCF | Size | Walks (m/s ahead, back; aside; rad/s) | Stands up to a push of | Always falls from |
| --- | --- | --- | --- | --- | --- |
| `Humanoid` | `humanoid()` | 1.3 m, 37 kg, 23 motors | 1, 0.5; 0.25; 0.8 | 16 N·s (160 N for 0.1 s), any side | 80 N·s |
| `Quadruped` | `quadruped()` | 0.35 m, 12 kg, 12 motors | 1.2, 0.7; 0.5; 1.5 | 20 N·s, any side | 80 N·s |
| `PlanarBiped` | `planarBiped()` | 0.95 m, 16 kg, 6 motors | 0.8, 0.4 | 8 N·s, front or back | 40 N·s |

Between the two it depends on the side. The walking humanoid takes 12 N·s at any moment. `tests/legged-kit.test.ts` proves all of this.

| Read | Set or call |
| --- | --- |
| `mode` stand, walk, fallen; `fallen`; `steps`; `phase` 0 to 1 | `command.forward`, `.side`, `.turn`; all 0 stops |
| `com`, `comVel`, `speed`, `capture` (capture point), `cop` (centre of pressure), `tilt`, `yaw` | `push(force, seconds, at?)`, `reset()`, `powered = false` |
| `feet[i]` or `foot('left')`: `load`, `force`, `cop`, `cells` (4 quarters), `touching`, `swing`, `target` | `canStep = false`: ankles only |
| `motor('left_knee')`: `pos`, `vel`, `torque`, `load` 0 to 1 | `.enabled = false`, `.limit = 40`; arms, waist, neck: `.target` in radians, or `pose({...})` |
| `imu.gyro`, `.accel`, `.quat` | `imu.error.forward`: a crooked sensor |
| `trunk`, `head`, `soles` (bodies) | bipeds: `lean`, `footholdError` in metres; `swingArms` |

Views: `BalanceView` (centre of mass, support area, pressure, capture point, push), `FootForces`, `MotorHeat`, `RobotFace`.
Options of every MJCF: `x`, `y`, `heading`, `payload` (kg in the chest), `prefix` (two robots: give the class the same prefix).

## How it works

Foot placement from the capture point, then inverse dynamics with contact forces that a sole can really give
(`dynamics.ts`). About 0.1 ms per step for physics and control together.

## Pitfalls

- Declare `simplified` where it matters: the controller knows its position and speed exactly, and the flat biped runs in rails.
- Flat, level floor only. Parts of a robot pass through each other.
- Set the command on every step. It speeds up by itself, at 0.6 m/s², and needs up to 1.5 s to stop: leave room on the mat.
- A steady load belongs in `payload`. Weight added in another way is a push that the robot does not understand.
- `reset()` moves only the robot. "Try again" builds everything anew and needs no `reset()`.
- `BalanceView` is for the eyes: it updates in `frame`. A rule reads `robot.fallen`, or its own `viz.support()` patch updated in `step`.
- Keep the 2 ms timestep: the gaits were tuned and tested with it.
- A wildly shaken stick at 1 m/s trips the humanoid about once in 25 minutes. At 0.6 m/s it did not fall in 48 minutes.
