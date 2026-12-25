# Zero to Humanoid

![Zero to Humanoid: learn robotics by playing with it. In the lesson on bevel gears, one motor turns 56 degrees and the other stands still, so the gears between them make the robot's head nod and turn by 28 degrees each](docs/images/hero.webp)

Learn robotics by playing with it. A 3D browser game on real [MuJoCo](https://mujoco.org) physics that goes from "why does anything move?" to a full humanoid, in nine levels and 179 hands-on challenges. No quizzes and no maths problems: every challenge is something you drag, drive, tune or build.

![The menu: a robot on a stand gets one more layer for each finished level](docs/images/menu.webp)

| | |
| --- | --- |
| ![Centre of mass: keep a loaded robot on its two feet](docs/images/centre-of-mass.webp) | ![D* Lite: lead a rover through the green gates by moving a crate](docs/images/d-star-lite.webp) |
| ![Delta robot: sort sweets from a moving belt](docs/images/delta-robot.webp) | ![BLDC motor: a humanoid ducks under a roof before its knee motors get too hot](docs/images/humanoid.webp) |

Every level you finish adds a layer to the robot in the menu. When all nine are on, you take the humanoid for a walk.

![The walk at the end: the humanoid goes through nine gates, one for each level](docs/images/victory-walk.webp)

## Status

All nine levels are built: 179 of 179 challenges, and the walk at the end. Each level has been played and reviewed by somebody who did not build it. For every challenge an automatic test proves that it can be solved with the player's own controls, and not by doing nothing or by random input.

It has been tested in desktop Chrome, with mouse, keyboard and touch, at the size of a laptop and of a phone. It has not been tested on real phones, in Safari or in Firefox, and not yet with a class of learners.

## Run it

You need Node.js 22.18 or newer.

```sh
npm ci
npm run dev
```

Open the address it prints. One challenge directly: `#/play/lever` after that address.

## How to play

- **Yellow is yours.** Drag yellow things in the scene, or use the controls below it. Green is where to go.
- **New word?** Every challenge starts with a short lesson of moving pictures. *Skip* goes straight to the game, *Learn* opens the lesson again.
- **Stuck?** *Hint* helps in up to three steps. *Show solution* plays the challenge through your own controls and then hands them back.
- **Any order.** Everything is open from the start, and progress is kept in your browser.
- **Turn the view** by dragging the background, zoom with the wheel or two fingers.

Everything also works with the keyboard: Tab goes from control to control, and the keys of a challenge are shown on its buttons.

| Key | | Key | |
| --- | --- | --- | --- |
| `H` | hint | `R` | start again |
| `S` | show or stop the solution | `N` | next challenge |
| `P` | pause | `L` | slow motion |
| `V` | reset the view | `M` | sound on or off |
| `Esc` | back to the menu | `Shift` + key | when the challenge uses that letter itself |

## Limits

- It needs WebGL 2 and WebAssembly, and a screen of at least phone size. There is no offline mode.
- MuJoCo simulates bodies, contacts, joints and motors. Circuits, magnetism, air, heat and radio are small formulas that drive it. Each challenge that leaves something out says so under *Simplified*.
- Progress lives in one browser. There are no accounts, and nothing is sent anywhere.
- English only.

## Test and build

```sh
npm test            # all tests, including the proof that every challenge can be solved, and not by luck
npm run check       # type check, tests and build
npm run build       # writes dist/
npm run preview     # serves dist/ on your machine
```

`dist/` is a plain static site. Copy it to any web server, at the root or in any folder: it needs no special headers, no redirects and no server code. It does need a web server; opening `index.html` from disk does not work.

## ROS 2

The game contains a small ROS graph for the challenges about ROS. It runs inside the browser and has real ROS 2 names and message shapes, but it is not a ROS 2 install. It can link to a real ROS 2 machine through rosbridge, but that link has only been tested against a simulated rosbridge.
The menu ends with *ROS 2*: eight extra lessons on the real thing, from what it is to Nav2 and MoveIt 2, and a rover to try. They do not count towards the 179 challenges. You can also press *ROS 2* in a challenge that uses the graph.

## Docs

- [Curriculum](docs/CURRICULUM.md): every level and challenge
- [Writing a challenge](docs/AUTHORING.md): start here to build one
- [Writing a lesson](docs/LESSONS.md): the moving pictures before a challenge
- [Build plan](docs/PLAN.md): design rules and work packs

## Credits

- [MuJoCo](https://github.com/google-deepmind/mujoco) and its WebAssembly build, Google DeepMind: Apache-2.0
- [three.js](https://threejs.org): MIT
- [Fredoka](https://github.com/hafontia/Fredoka-One) and [Atkinson Hyperlegible Next](https://github.com/googlefonts/atkinson-hyperlegible-next) fonts: SIL Open Font License 1.1

Every build carries the full licence texts in `licenses.txt`. The robots, scenes and sounds are made in code for this game.

## License

No license is granted for this repository yet.
