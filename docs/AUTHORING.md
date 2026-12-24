# Writing a challenge

One challenge is one file: `src/packs/<pack>/<id>.challenge.ts`. The pack (`l1`, `l3a`, ...) and the id come from [CURRICULUM.md](CURRICULUM.md).
There is no list to update: the menu, the deep link and the tests find the file by its name. Touch nothing outside your pack's folder.
Code shared by your challenges goes next to them, for example `src/packs/l3a/gears.ts`.

Read the rules in [PLAN.md](PLAN.md) first. Good examples: `src/packs/l1/*`. Every control and visual in one scene: `src/packs/_lab/showcase.challenge.ts`.

## A complete challenge

```ts
import { bench, defineChallenge, v } from '@kit';

const START = -0.75, BAY = 0.65; // metres along x

export default defineChallenge({
  hook: 'This robot has no brakes.',
  goal: 'Push once, so that the robot stops in the green bay.',
  why: 'A mobile robot must slow down long before it arrives.',
  hints: ['It glides on after you let go.', 'Let go about halfway.'],
  camera: { from: [0, -2, 0.9], look: [0, 0, 0.12] },
  mat: { size: [2, 0.8] },
  controls: { push: { type: 'hold', label: 'Push', key: 'Space' } },
  mjcf: bench(`<worldbody><body name="robot" pos="${START} 0 .06"><freejoint/>
    <geom type="box" size=".08 .06 .06" mass="1" friction=".1" priority="1" material="shell"/>
  </body></worldbody>`),

  start({ sim, controls, viz, fail, hold }) {
    const robot = sim.body('robot'), force = v(2, 0, 0), parked = hold(1);
    const face = viz.face(robot, v(0, -0.062, 0.02), 0.05), speed = viz.arrow('velocity', { scale: 0.3 });
    const bay = viz.zone('box', v(0.08, 0.1, 0.08), v(BAY, 0, 0.08));
    let stopped = false;
    return {
      step() {
        if (controls.push.value) robot.push(force);
        const { x } = robot.pos;
        stopped = !controls.push.value && robot.vel.length() < 0.01 && x > START + 0.02;
        if (x > BAY + 0.2) fail('Too far: it glides on after you let go.');
        else if (stopped && !bay.contains(robot.pos)) fail('Not in the bay. Try another push.');
      },
      progress: () => (bay.fill = parked(stopped && bay.contains(robot.pos))),
      frame() {
        speed.set(robot.pos, robot.vel);
        face.mood = bay.contains(robot.pos) ? 'happy' : 'calm';
      },
    };
  },

  *solution(s) {
    const robot = s.sim.body('robot');
    s.say('Push, and let go halfway.');
    yield s.hold('push', () => robot.pos.x > -0.05);
    s.say('Friction does the rest.');
    yield s.wait(3);
  },
});
```

This passes the proof. Random play still wins it in about 3 of 100 half-minute runs, so a real challenge should ask for the skill twice, under changed conditions.

Units are metres, kilograms, seconds, newtons. z is up, the viewer stands at -y, x goes right.
`bench()` adds the materials, a floor geom named `floor` and good defaults. Options: `timestep` (0.002), `gravity`, `floor`, `floorFriction`, `memory`. Angles in the XML are degrees, joint handles use radians.
Meshes: `files: { 'hand.stl': () => import('./hand.stl?inline') }`; text files use `?raw`.

## The life of an attempt

| Part | Runs | Put here |
| --- | --- | --- |
| `mjcf` | on every start | the machine. Write it as `({ size }) => bench(...)` to use values of `rebuild` controls |
| `start(ctx)` | once per attempt | look up handles, create visuals, vectors and state variables |
| `step(dt)` | before every physics step | read controls, push, set motors, game rules, `fail()`, `sfx()`, `plot.push()` |
| `progress()` | after every physics step, while playing | return 0 to 1; 1 passes |
| `frame()` | before every drawn frame | move arrows and labels, set gauges and faces. No game rules |

- **Reset** and "Try again": controls go back to their start values, the model is compiled again and `start` runs again. Keep all state inside `start`, never at the top of the file.
- **Rebuild**: a control with `rebuild: true` changed. The same as a reset, but the controls keep their values. Give such a slider a `step`: each new value compiles the model (about 10 ms).
- `step` and `frame` go on after a pass or a fail, so `balls[turn]` must not run past the end.
- Create nothing in `step` and `frame`: no `new`, `v()`, arrays or closures. Reuse vectors made in `start`. Use `rng`: the proof rejects `Math.random()`. The first attempt and the solution always get the same random numbers, and every new try gets others. Draw orders, places and weights from `rng`, so that nobody wins by learning them by heart, and try your solution with a few other values of `seed`.
- Also in the context: `tell(text)` shows a line for a few seconds (in `start`: once the challenge is on screen), `fail(reason)` ends the attempt, `hold(seconds)` makes a meter that fills while its argument is true and empties when it is not (call it once per step; it stays full while the argument is true, and `hold(1, { again: true })` starts again from zero for the next round), `sfx('tap' | 'pop' | 'thud' | 'ding' | 'whoosh')`. The page plays the win and fail sounds.
- `camera: { ..., follow: 'torso' }` slides the view along with that body, for a robot that walks or drives away. Frame its start place, and make the mat as long as its way.

## Controls

Read `controls.name.value`. Set `controls.name.enabled = false` to grey one out. Every control needs a `label`. Keys are `KeyboardEvent.code` values.

| `type` | Options (`?` = optional) | `value` | In a solution |
| --- | --- | --- | --- |
| `slider` | `min max value step? unit? keys?: [down, up] spring? rebuild?` | number | `s.set('x', 3, seconds)` |
| `hold` | `key?` | true while pressed | `s.hold('x', seconds)` or `s.hold('x', () => done)` |
| `tap` | `key?` | true for one step: read it in `step` | `s.tap('x')` |
| `toggle` | `value? key? rebuild?` | boolean | `s.set('x', true)` |
| `choice` | `options: { id: 'Label' } value rebuild?` | the id | `s.set('x', 'id')` |
| `pad` | `keys?: 'wasd' \| 'arrows'` | `{ x, y }`, -1 to 1 | `s.set('x', { x: 0, y: 1 }, seconds)`, then set it back to 0 |
| `handle` | `at: [x, y, z]`, a range for each free axis `x? y? z?`, `geoms? knob?` | world point | `s.set('x', [0, 0, 1], seconds)` |
| `grab` | `bodies: { bodyName: 'Label' } maxForce plane? tap? arrowScale?` | `{ body, target, point, force }`; `body` is null when free | `s.drag('x', 'bodyName', [0, 0, 1], seconds)`, then `s.drop('x')` |

`spring` lets a slider jump back when released. A `handle` is only a point: your `step` must move something to it. `geoms` makes parts of the machine draggable as well as the knob. Give a control a key whenever you can. Handles and grabs work with the keyboard by themselves. A `grab` is dragged in an upright plane, or a level one from a steep camera; set `plane: 'level'` for what turns or slides flat, and `tap: true` when a touch alone counts.

## Sim handles

Look up once in `start` by MJCF name: `const arm = sim.body('arm')`. A wrong name throws and lists the right ones.

| Handle | Read | Change |
| --- | --- | --- |
| `sim.body` | `pos quat vel spin`, `com` and `mass` (both with everything attached below) | `push(force, at?)`, `twist(torque)` for one step; `place(pos, quat?)` for mocap or free bodies |
| `sim.joint` (hinge, slide) | `pos vel min max` | `push(amount)` for one step; `pos =`, `vel =` to teleport |
| `sim.actuator` | `ctrl`, `force` (what it really delivers) | `ctrl =`, stays until changed |
| `sim.geom`, `sim.site` | `pos quat`, site also `vel` | |
| `sim.sensor`, `sim.tendon` | sensor: `value`, `at(i)`, `size`; tendon: `length vel` | |
| `sim.equality` | `active` | `active =`, for magnets, grippers, clamps. A `<weld>` holds two bodies as they are then; one that is on from the start and holds a part to the world needs `body1="world" body2="part"`. Ratio of a joint coupling: `sim.model.eq_data[eq.address + 1] = ratio` |

Whole scene: `sim.time`, `sim.dt`, `sim.touching(a, b?)`, `sim.contactForce(a, b?)`, `sim.contacts`, `sim.com([robot, crate])`. Touching counts parts attached below a body, not what it carries. For anything else: `sim.data.qpos[i]`, `sim.model...`; index these arrays, do not store them.
Getters return the same vector each time. Write `pos.clone()` in `start` or `mine.copy(body.pos)` in `step` to remember a value.

## What the player sees

Colours have one meaning in the whole game. Pass them by name: `force` orange, `torque` violet, `velocity` blue, `acceleration` cyan, `energy` pink, `electric` teal, `pressure` olive (what it pushes with is a `force`), `signal` dark blue (position, angle, distance, plain data), `goal` green (go here, good), `danger` red, `player` yellow (the player can move it).
Everything else uses quiet materials, `material="steel"` in the MJCF: `shell graphite steel brass rubber wood card stone iron mint sky rose glass`, plus `player` and `goal` with the meanings above. No material means `shell`. Sites and geoms in group 3 or higher are not drawn; spatial tendons and soft bodies are.

| Create in `start` | Use |
| --- | --- |
| `viz.arrow('force', { scale: 0.01, unit?: 'N', digits?, labelAt?: 'tail' })` | `.set(from, vector)`. `scale` is metres per unit: give arrows that are compared the same one |
| `viz.twist('torque', { full: 5, radius? })` | `.set(center, axisVector)`; `full` is the amount that draws the longest arc |
| `viz.trail('velocity', { beads?, every?, size? })` | `.add(point, dt)` in `step` |
| `viz.zone('box' \| 'ball' \| 'disc', size, pos)` | `.contains(point)`, `.fill = 0..1`, `.pos`. Sizes are half sizes: ball `v(r, 0, 0)`, disc `v(r, 0, halfHeight)`. If a rule uses it, move it in `step` |
| `viz.line('signal', { width?, measure?, shadow? })`, `viz.spring()` | `.set(a, b)`; `measure` writes the length |
| `viz.label('text', 'signal')` | `.at(point, up?)`, `.number(value, 'kg', digits?)`, `.text =` |
| `viz.face(body, offset, size?)` | `.mood = 'happy' \| 'calm' \| 'worried' \| 'dizzy'`. Looks towards -y. Give one to every robot |
| `viz.com()`, `viz.support()` | `safe = patch.update(sim, feet, point)`, then `marker.set(point, 0, safe)`; `patch.margin` in metres, `-Infinity` with fewer than 3 contact points |
| `viz.contacts({ scale, bodies? })` | nothing: draws contact forces by itself |
| `viz.ghost(body)` | `.position`, `.quaternion`: a green copy that shows a target pose |
| `viz.add(object)` | any three.js object; freed for you, textures too |
| `hud.plot({ label, unit?, min, max, lines: [{ label, color }], seconds?, goal?, numbers? })` | `.push(a, b?)` in `step`; `numbers: false` for curves drawn above each other, whose heights mean nothing; `.mark('danger')` draws a vertical line now |
| `hud.gauge({ label, unit?, min, max, color, digits?, goal? })` | `.set(value)`; `Infinity` shows a dash, for "nothing measured" |

At any moment: `viz.pop('+0.4 J', point, 'goal')`, `viz.puff(point, velocity?, { size?, spread?, count? })` (air stops the cloud after about velocity x 0.14 s; 48 balls at most), `viz.tint('geomName', heat(0.7), glow?)`. Hide a visual with `.visible = false`.

## Solutions

- `yield` every action: `set`, `hold`, `tap`, `drag`, `drop`, `wait(seconds)`, `until(() => condition, timeout?)`. Without `yield` nothing happens. Several at once: `yield s.all(s.set(...), s.set(...))`.
- `s.say('...')` is the caption. It needs no `yield`. Say why, not what: "A heavier ball: shorten its arm."
- Look, do not cheat: read `s.sim`, and extra fields of `start` such as `landed: () => turn` as `s.run.landed()`. Change things only through the controls.
- Prefer `until` over exact timing. End with a `wait` if the goal must be held. Limit: 120 simulated seconds; about 20 is pleasant.

## The lesson

Every challenge gets a lesson, `<id>.lesson.ts` next to it: moving pictures before the game, a strip with live numbers during it, and one line after a win. See [LESSONS.md](LESSONS.md). The challenge only reports its numbers: `live(n) { n.F = hand.force.length(); }` next to `step` and `frame`.

## The proof

`npm run proof -- -t l1/lever` runs one challenge, `-t l1/` a whole pack. Before a pull request run `npm run check -- l1`: type check, unit tests, build and the proof of that pack, as CI does when you touch only `src/packs/l1/`.
It checks that texts and controls are complete, that 20 s of doing nothing and 30 s of random input (three times) do not pass, and that 40 visits leak nothing. The solution must pass, then its inputs without the script, at 20 frames a second and 2 s past the win. A failure names the challenge, the time and a `Fix:`.

- `passed by itself`: `progress` is true at the start, or something falls into place.
- `random input passed it`: the goal is too wide or too short. `hold` longer, or ask for the skill twice.
- `Solution waited 15 s for: ...`: that condition never came true. Look at it with `npm run shot`.
- `The simulation blew up`, `BADQ...`: the model is unstable, see the pitfalls.
- Text limits in characters: hook 70, goal 80, why 130, simplified 160, each hint 90, labels 24.

**Blind play.** `npm run blind -- l1/lever` tries to win without looking, in one to three minutes and without a browser. It makes its strategies from your controls: hands off, everything held, every setting on a coarse grid, steady rhythms, and random input at three paces. A run lasts 90 s and tries again after a fail, each time with other random numbers. The table shows the wins, the furthest progress and which strategies won. It judges nothing and CI does not run it: a win of a constant setting or a rhythm usually means that the game does not ask for its idea, a rare win of random input is luck. It cannot look at the scene, so a player who reacts without understanding is still yours to try. `--seeds 10` gives surer numbers, `--seconds 30 --seeds 1` a quick look.

## What makes it good

1. **Failure first.** The obvious try fails in a way that explains itself: the ball is too low, the robot tips over. Say why in one line with `tell` or `fail`.
2. **One idea.** If the player can win without the idea of the lesson, change the goal, not the text.
3. **Ask twice, changed.** All three samples do: a heavier ball, longer ropes, a crate on the other side. The first answer must not work again.
4. **A toy first.** Something moves within a second of the first touch. Robots have faces, hits have sounds, success has a `pop` and a `ding`.
5. **Few words.** Plain English, no formulas in the goal. Hints go from a nudge to nearly the answer.
6. **At most 3 or 4 controls**, one or two is better: more hide the scene on a phone.
7. **Phone framing.** Keep the action close to `look`, about 1.5 times as wide as high, on a `mat` of the same size. Check 390x844.

Keys of the game: Esc, H hint, I lesson, L slow, M mute, N next, P pause, R reset, S solution, V view. Avoid them. If a challenge uses one, the challenge wins and the player needs Shift for the game's action.

## ROS

Touch `ros` in `start` to get an in-browser graph with real ROS 2 names and message shapes, plus an inspector button. Copy from `src/packs/_lab/ros.challenge.ts`: it has topics, a service, an action, a parameter, tf and timers.

- `const odom = node.publisher('/odom', 'nav_msgs/msg/Odometry')`: fill `odom.msg`, then `odom.publish()`, which copies and stamps it. Services and actions answer by callback.
- `subscription.latest` and `node.tf.lookup()` reuse one object: copy what you keep. Touch `node.tf` in `start`, or early moving frames are missed.
- The player can also call services and set parameters in the inspector. That alone must not pass the goal.

## MuJoCo pitfalls we hit

| Seen | Fix |
| --- | --- |
| Low `friction` on a geom does nothing | MuJoCo takes the larger of the two geoms and the floor has 1. Add `priority="1"` to yours, or set `floorFriction` |
| `friction="0"` gave a contact of a million newtons | for a slippery contact use `condim="1" priority="1"` |
| A light part between a strong hand and a heavy load shakes | `armature` on its joint and a stiffer contact, `solref=".004 1"` |
| A robot falls when a servo target jumps | move `ctrl` towards the target with a speed limit |
| A load is thrown or topples things when released | release it a few millimetres above its place and leave a margin; sums for standing still are not enough |
| A `grab` body hangs 5 cm below the hand | the hand is a soft spring: wait before you drop. It stops at the floor, so keep handles of light parts higher up |
| Pulling a hinged part wastes force sideways | in `step`, copy `hand.point` to `hand.target` on the axes that cannot help, see `lever` |
| Keyboard and solution grab at a strange place | they hold the body's origin: put the origin where a hand would |
| A hinged thing swings by itself at the start | put its centre of mass under the pivot |
| A cylinder rests badly on a box, wide wheels scrub in turns | use a sphere contact; use thin cylinders as wheels |
| `body.pos` is one step old after `place()` or `joint.pos =` | call `sim.forward()` if you need the new value at once |
| Memory grows in the proof | you called MuJoCo directly. `.delete()` what you create with `new sim.mj...`, never `rawData.warning`; use `sim.contacts`, not `rawData.contact` |

## Look at it and play it

```sh
npm run shot -- lever --solution --at 4,14,end --out /tmp/shots
```
Add `--size 390x844 --touch` for a phone. `--at` skips to simulated seconds, `end` to the result card; `--realtime` plays at normal speed. It exits with 1 on an error or a failed solution. Look at the pictures.

`npm run perf -- lever` plays the most expensive seconds and shows what a frame costs on a computer four times slower than yours. `p95` must stay below 16.7 ms. Without a name it measures all challenges, which takes most of an hour.

To play: `npm run dev -- --port 5196 --strictPort`, then `http://localhost:5196/#/play/lever`. With `/?debug#/play/lever` the page shows frame times, and `zth.session` is there for scripts.
Vite refuses a second dev server in one folder. When others work in your tree, use your own port and cache, without reloads on their edits. A half-written challenge file fails their full test run too, so keep it short-lived:

```sh
node -e "import('vite').then(async (v) => { const s = await v.createServer({ cacheDir: '/tmp/vite-5196', server: { port: 5196, strictPort: true, hmr: false } }); await s.listen(); s.printUrls(); })"
```

## Done when

- [ ] The proof passes for the challenge, and `npm run typecheck` is clean.
- [ ] You played it with the mouse, with touch and with the keyboard only, and failed on purpose in every way you can think of.
- [ ] Screenshots at 1280x800 and 390x844: nothing cut off, no label over the action, colours used as above.
- [ ] Every text is true on a real robot, and `simplified` names what MuJoCo does not simulate.
