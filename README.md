# Zero to Humanoid

Learn robotics by playing with it. A 3D browser game on real [MuJoCo](https://mujoco.org) physics that goes from "why does anything move?" to a full humanoid, in nine levels and 179 hands-on challenges.

**Playable now, with 3 of 179 challenges:** Lever, Center of mass and Resonance, all in level 1. The menu shows the rest as still to come.

## Run it

You need Node.js 22.18 or newer.

```sh
npm ci
npm run dev
```

Open the address it prints. One challenge directly: `#/play/lever` after that address.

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
To see it, open the example `#/play/ros`.

## Docs

- [Curriculum](docs/CURRICULUM.md): every level and challenge
- [Writing a challenge](docs/AUTHORING.md): start here to build one
- [Writing a lesson](docs/LESSONS.md): the moving pictures before a challenge
- [Build plan](docs/PLAN.md): design rules and work packs

## Credits

- [MuJoCo](https://github.com/google-deepmind/mujoco) and its WebAssembly build, Google DeepMind: Apache-2.0
- [three.js](https://threejs.org): MIT
- [Fredoka](https://github.com/hafontia/Fredoka-One) and [Atkinson Hyperlegible Next](https://github.com/googlefonts/atkinson-hyperlegible-next) fonts: SIL Open Font License 1.1

Every build carries the full licence texts in `licenses.txt`.
