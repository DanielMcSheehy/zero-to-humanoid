# Build plan

A browser game that teaches robotics by play, from physics up to a full humanoid. Runs on the official MuJoCo WebAssembly build with three.js, as a static site: no install, no server.

## Rules every challenge follows

1. **Play, never quiz.** The player drags, drives, tunes, builds or triggers something in 3D. No typed answers, multiple choice or math problems.
2. **MuJoCo is the physics.** Bodies, contacts, joints, tendons and actuators are simulated, not keyframed. Where MuJoCo has no native model (circuits, magnetics, airflow, heat, radio), a small documented model computes the effect and drives MuJoCo forces, controls or joint targets. The challenge then declares `simplified` with one plain sentence that the player can read.
3. **Make the invisible visible.** Every challenge shows its key quantity live in the scene (arrows, trails, fields, heat, contact patches) and in at least one readout or plot when a signal matters.
4. **A clear visual goal.** The player sees the target in the scene and sees progress towards it. Passing means the concept was demonstrated; random input or waiting must not pass.
5. **Show solution on every challenge.** It plays a real solution through the same controls the player has, with short captions, then hands control back. It never blocks progress, and the menu marks solution-assisted passes differently.
6. **Contrast teaches.** Where possible let the player feel the failure first (stall, slip, overshoot, brown-out), then fix it.
7. **Few words.** A one-line hook, a one-line goal, up to three hints, and one "why it matters on a real robot" line on success.
8. **Distinct.** No two challenges in a level may be the same interaction with new labels.
9. **Learn, then play, then know why.** Before the game, a lesson of 3 to 5 moving pictures shows how the thing works and what the formula says; it can always be skipped. During the game its formula runs along with live numbers. After a win one line says why it worked, with the player's own numbers. How to: [LESSONS.md](LESSONS.md).

## Structure

- Game menu: 9 levels, sub-sections inside levels 3, 7 and 8, every challenge a tile with its state. **Everything is selectable and replayable at any time**; the suggested order is shown, not enforced.
- Level completion: all its challenges passed. Finishing a level gives a visible reward, including adding that layer to a robot that is assembled over the nine levels.
- Every challenge has a deep link, reset, hints, show solution, next, and back to menu. Progress is saved locally and can be reset.

## ROS 2

- An in-browser ROS graph with real ROS 2 names, message shapes and QoS ideas: nodes, topics, services, actions, tf, parameters. A graph and topic inspector panel shows live messages.
- Used where it fits: Level 5 (sensor topics), Level 6 (`/joint_states`, `/cmd_vel`, controllers), Level 7B (Nav2-style `/map`, `/scan`, `/odom`, `/tf`, `/plan`, `navigate_to_pose`), Level 8 and 9 (joint trajectories, humanoid state).
- Eight lessons without a game explain ROS 2 itself: nodes, QoS, actions, tf2, launch, ros2_control, Nav2 and MoveIt 2. They have their own section in the menu, after the nine levels, and count for no level and no progress.
- Optional bridge: connect to a real ROS 2 machine over rosbridge WebSocket. The game must work fully without it, and the UI must not claim the in-browser graph is a real ROS 2 install.

## Performance budget

- 60 fps on a mid-range laptop with integrated graphics; physics steps at a fixed rate, independent of frame rate.
- Single-threaded MuJoCo build, so any static host works without special headers.
- The first script stays near 12 kB (gzip): it knows which challenges there are, not how to load them.
- Challenges are lazy-loaded; only the open one is in memory. Every WASM object and GPU resource is freed on exit.
- No allocations in per-step or per-frame hot paths.

## Automated proof

One headless test covers every registered challenge, with fixed seeds:

- the MJCF compiles, and the simulation stays finite;
- doing nothing does **not** pass;
- the shown solution **does** pass, through the same controls as the player;
- its lesson is short, moves, stays inside the picture on a desk and on a phone, has one thing to touch, and its sums are right, also live during the solution. A missing lesson is allowed until all are written: `npm run lessons` lists them;
- its lesson draws in every moment, at 60 pictures a second on a desk and on a phone, and at every stop of its knobs, without an error or a number that is NaN;
- repeated enter and exit does not leak MuJoCo objects.

Each batch also has browser screenshots, which its builder looks at.

## Work packs

A batch merges when its checks are green. A level is done only when **a different agent has reviewed all of it by playing it**, once all of it is built, and every finding is resolved.

| Pack | Contents | Challenges | Needs |
| --- | --- | --- | --- |
| F | Foundation: engine, menu, saves, HUD, visual language, ROS graph, tests, three sample challenges | (3 from L1) | - |
| KA | Arm kit: arm models, FK, Jacobian, IK, drag-the-hand control, tool attach | - | F |
| KH | Humanoid and legged kit: full humanoid, balance and gait controllers | - | F |
| L1 | Physics | 15 (3 done in F) | F |
| L3A | Mechanisms | 15 | F |
| L2 | Math | 16 | KA |
| L3B | Motors and actuators | 15 | F |
| L4 | Electronics | 15 | F |
| L5 | Senses | 15 | F |
| L6 | Control | 14 | KA |
| L7A | Locomotion | 15 | KH |
| L7B | Navigation | 15 | F |
| L8A | Arms | 15 | KA |
| L8B | Grippers | 15 | KA |
| L9 | Humanoid | 15 | KH |
| Z | Whole-game pass: difficulty curve, consistency, performance, accessibility | all 180 | all |

Order: F first, with KA and KH started alongside. After that a rolling queue instead of waves: batches of about five related challenges, each with one builder and one pull request that merges when its checks are green. Each level is reviewed once, when all of it is built. Only the challenges that really use a kit wait for it.

### Steps in each content pack

1. Write a one-line design per challenge: what the player does, what they see, what passes, what the solution does. Check it against the rules above.
2. Build the challenges in curriculum order in the pack's own folder; shared code changes stay small.
3. Run the automated proof for the pack.
4. Play each one in a browser, take screenshots, fix what is unclear or ugly.
5. Open the pull request with the design table and screenshots.
6. Merge when the checks are green. Once a whole level is built, a reviewer agent who built none of it plays every challenge and checks concept accuracy, fun, clarity, visuals, performance and code. The findings are fixed and the reviewer confirms; only then is the level done.
