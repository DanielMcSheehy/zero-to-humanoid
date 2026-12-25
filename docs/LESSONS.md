# Writing a lesson

A lesson comes before a challenge: 3 to 5 moving pictures, 45 to 75 seconds, for somebody who has never heard the word. Afterwards they can say **what it is, why a robot needs it, and what the formula says**.

One lesson is one file next to its challenge: `src/packs/<pack>/<id>.lesson.ts`. It is found by its name; there is no list to update. A challenge without one just starts. `npm run lessons` lists those.
Good examples: `l1/torque` (a formula you can feel), `l2/kalman-filter` (statistics), `l3a/geneva-drive` (a mechanism). Every drawing part in one place: `src/packs/_lab/showcase.lesson.ts`, at `#/learn/showcase`.

## Plan it before you draw

Play the challenge first. Then answer four questions, in one line each:

1. **The one thing to understand.** Torque: distance counts as much as force.
2. **The usual mistake.** "Pull harder."
3. **The picture that settles it.** The same 60 N, close to the bolt and far out. Then torque as a block of squares, force high and distance wide.
4. **Why a robot needs it.** A motor moves an arm by twisting its joint, and with too little torque the arm does not move.

If the picture would work just as well for another lesson, or a still photo would say the same, it is decoration: find another one. Good sources of pictures: slow the moment down, cut the machine open, show the wrong way next to the right one, turn a product into an area, turn noise into a cloud of dots, draw the graph while the thing moves.

The usual steps:

| Step | What it does |
| --- | --- |
| Problem | A robot fails, or nearly, and the text says why this matters. No new word yet, or just one |
| How it works | One hidden thing made visible, taken apart or slowed down |
| Touch | One yellow knob. Picture and numbers answer at once. Start it at a bad value, so that moving it pays off |
| Math | The formula next to the thing it describes, with numbers of this challenge |
| Bridge | Where every robot has this, and what to watch in the game. Never the answer |

## The words

Write as a good teacher would say it aloud: full, natural sentences, plain words, "you". The picture explains, the text says what happens and why. No word without a picture of it.

**Say early why it matters**, normally in the first step: what a real robot cannot do, or what goes wrong, without this. Be concrete and true: a kind of robot, a part, a failure. "Cheap wheel encoders lose count on a slippery floor" is a reason. "Encoders are crucial in robotics" is not.
Neighbours should not begin alike. Give the reason as a failure, as a job that becomes possible, as a choice an engineer has to make, or as something the picture shows.

Leave out:

- drama and slogans: "the secret", "magic", "the real hero", "Snip!", "Physics never sleeps";
- contrasts that only sound clever, "not X, but Y", unless somebody really believes X;
- strings of clipped fragments: "Two carts, same speed, head on. A tie? No.";
- three examples where one is enough, a last sentence that adds nothing, praise, quiz questions, "simply", "obviously";
- a comparison that is harder to understand than the plain fact.

Then read the whole level in play order from the rendered text, as a newcomer: `npm run lessons -- l1`. Look for sentences that repeat their neighbours, and for words that nobody has explained yet.

## A complete lesson

```ts
import { defineLesson, ease, num, robot, spring } from '@lesson';
import type { P } from '@lesson';

const TOP: P = [2.5, 4.2], REST = 4.2; // the hook, and the length of the spring without a load

export default defineLesson({
  symbols: {
    F: { name: 'pull', color: 'force', unit: 'N' },
    k: { name: 'stiffness', unit: 'N/m' },
    x: { name: 'stretch', color: 'signal', unit: 'cm', times: 100 }, // metres inside, shown as cm
  },
  steps: [
    {
      say: 'A robot finger with a spring in it can hold an egg without crushing it. Stretch a spring further and it {F:pulls} harder.',
      alt: 'A robot pulls a hanging spring down. An orange arrow grows as the spring gets longer.',
      seconds: 5,
      still: 3,
      draw(p, t) {
        const x = 1.8 * (ease(t, 0.5, 2.5) - ease(t, 3.5, 4.8)), hand: P = [TOP[0], TOP[1] - REST - x];
        p.floor(-4);
        spring(p, TOP, hand);
        robot(p, 0.8, -4, { size: 5, mood: x > 1 ? 'worried' : 'calm', right: hand });
        p.arrow(...hand, 0, x, 'force');
      },
    },
    {
      say: 'Pull the hook. The {x:stretch} and the {F:pull} always grow together.',
      alt: 'A spring with a yellow knob at its end, a ruler and an orange arrow.',
      drag: { x: { label: 'Stretch', min: 0.02, max: 0.2, value: 0.04, step: 0.01, at: ({ x }) => [0, 1.5 - 20 * x] } },
      numbers: ({ x }) => ({ k: 100, F: 100 * x }),
      formula: 'F = k * x',
      twice: 'Twice the {x:stretch}: twice the {F:pull}.',
      draw(p, _, { x, F }) {
        const end: P = [0, 1.5 - 20 * x];
        p.floor(-4.4);
        spring(p, [0, 4.4], end);
        p.measure([1.2, 1.5], [1.2, end[1]], `${num(100 * x)} cm`, 'signal', { side: 'right' });
        p.arrow(-1.2, end[1], 0, 0.15 * F, 'force', { width: 0.3 });
        p.label(`${num(F)} N`, -1.2, end[1], 'force', 'left');
      },
    },
    // ... the bridge
  ],
  live: { formula: 'F = k * x', say: ({ need }) => `The box needs {F:${num(need)} N}.` },
  won: ({ x, F }) => `You stretched it ${num(100 * x)} cm, so it pulled back with {F:${num(F)} N}.`,
});
```

**In the challenge**, add `live` to what `start` returns, and nothing else. It fills in named numbers for the strip and for `won`. It only reads; physics, goal and difficulty stay as they are.

```ts
live(n) {
  n.k = STIFFNESS;
  n.x = Math.max(0, slider.pos);
  n.F = n.k * n.x;
  n.need = needs[turn]; // `turn` may be past the end after a win
},
```

`won` gets the last numbers from the moment of the win, when the player may have let go already. Keep what you want to tell in a variable of `start`, as `reaches` in `torque.challenge.ts`. Say what this player did and why it worked, not "well done".

## What a step has

| Field | |
| --- | --- |
| `say` | One or two short sentences, 140 characters. `{r:distance}` colours a word like the symbol `r`; `{goal:stop}` takes any quantity colour |
| `alt` | The picture in words, for players who cannot see it |
| `draw(p, t, n)` | Draws the moment `t` with the numbers `n`. It must depend on nothing else: no `Math.random`, no memory |
| `seconds`, `still` | Length of the loop (2 to 12, default 6). `still` is the moment that explains most: players without motion see only that one |
| `drag` | `{ name: { label, min, max, value, step?, at } }`. Named like a symbol, its slider shows the same unit, digits and `times`: 0.2 reads 20 cm. For a drag that is no symbol, or to differ, add `unit`, `digits` and `times`; with a `unit` of its own it takes no `times` from the symbol. `min`, `max` and `value` are always the inside numbers, in metres. `at(n)` is where the knob sits; the page draws it, finds the nearest value while it is dragged, and adds a slider with keys. Do not draw it yourself. `text: (v) => ...` writes the whole value yourself, `4.7 kΩ` or `×1000`; a symbol can have it too, and its drag follows. With a `step`, picture, sheets and proof only ever see values on a step, and always `max`: write `90 * DEG`, rounding is taken care of. One drag, at most two. `log: true` is for values from 10 to 10000: equal ways multiply by the same factor. In a 3D step, `on: 'tip'` instead of `at` puts the knob on a site or body of the MJCF |
| `numbers(d, t)` | Everything that follows from the drag and the time. Compute here, use it in `draw` and in the formula |
| `formula` | Written once, shown in words, in symbols and with the numbers of this moment |
| `twice` | What happens when one symbol doubles. Needed once per lesson with a formula |
| `rule` | Instead of a formula, when none is honest: the rule or graph that engineers use |
| `scene` | Instead of `draw`: a 3D picture |

**Formulas**: `T = F * r`, `x = p + K * (z - p)`, `E = 1/2 * m * v^2`, `f = 1 / (2 pi) * sqrt(k / m)`. A fraction takes only its two neighbours; brackets around a whole part are not shown. Known: `sqrt sin cos tan atan atan2 asin acos exp ln log min max abs floor sum change`, `pi`, `"words"` (`d = "largest" x "with" h <= c` reads on without a times sign, and is not computed), `[a, b; c, d]`, `= < > <= >= ~ ->`. Roots, matrices and high brackets are drawn by the page, so they look the same with every font; for a root write `sqrt()`, never the sign √ in a text. The proof tries ten steps along every knob, and both knobs at once. It computes both sides of `=`, so keep numbers in SI units and let `times` change what is shown: `{ unit: '°', times: 180 / Math.PI }`, `{ unit: '%', times: 100 }`. Use `~` when it is only roughly true. `n = floor(a / b)` counts whole steps: it reads "whole steps in (a / b)" in words and `whole(a / b)` in signs, never ⌊ ⌋.
A symbol can be written differently from its key: `sign: 'ω'`, and `t_rest` gets a small "rest".

**Before the first run** there may be nothing to show. `live` in the challenge can then return `{ unknown: ['F'] }`, and the strip shows `?` for F instead of a zero or the answer; or `{ note: 'Example' }` or `{ note: 'Last run' }`, a chip in front of its line (12 characters). Return nothing when the numbers are from right now. `say` still gets all numbers.

**When the tool changes on the way**, write several formulas, `formula: { drum: 'F = T / r', string: 'F = T / p' }`, and let `live` in the challenge return `{ formula: 'string' }`. The first one is shown until then. `live` sets the symbols of the formula it picks.

**The strip** (`live`): a formula, a short `say(n)`, or both. Fractions keep letters of full size there, and a long formula goes on in a new line at its `=`; up to about 35 characters of numbers on a line stay easy to read on a phone. It helps to think and does not give the answer: "This bolt needs 24 N·m", not "use the end ring". `every: 0.5` slows down numbers that jump.

## Drawing

The picture is 12 wide and 10 high on every screen: x from -6 to 6, y from -5 to 5, y up, angles in radians. **Fill it.** On a phone it is 390 pixels wide, so a robot of size 4 is as tall as a thumb. Labels keep a readable size by themselves and move apart, so leave them room, and use few.

| Backgrounds and shapes | |
| --- | --- |
| `p.mat()`, `p.floor(y)` | the cutting mat from above, or the table from the side. Start with one of them |
| `p.box(x, y, w, h, look)`, `p.disc(x, y, r, look)`, `p.bar(a, b, width, look)`, `p.shape(points, look)` | toy parts. `look`: `{ fill, turn, round, thick }`, `thick: 0` is flat. `fill` is a material of the game (`shell graphite steel brass rubber wood card stone iron mint sky rose`) or a quantity |
| `p.line(points, color, { width, dash, alpha })`, `p.arc(x, y, r, from, to, color)`, `p.area(points, color, alpha)` | |
| `p.at(x, y, { turn, scale }, () => ...)` | a group in its own coordinates |
| `p.fade(k, () => ...)`, `p.window(x, y, r, () => ...)`, `p.bleed(() => ...)` | see-through; inside a round window; may run off the edge on purpose |

| Quantities and words | |
| --- | --- |
| `p.arrow(x, y, dx, dy, 'force')`, `p.twist(x, y, r, from, sweep, 'torque')`, `p.spin(x, y, r, sweep, 'torque')` | the length means the amount: one scale per step. `spin` goes around an upright shaft seen from the side: above 0 its front moves to the right; draw it after the shaft. Short ones get thinner by themselves |
| `p.measure(a, b, '0.35 m')` | a dimension line. `{ off, side }` |
| `p.label(text, x, y, color, side)` | a chip next to a point |
| `p.text(text, x, y, { size })`, `p.spot(x, y, r, k)` | print on a part; "look here" |

Parts, all as `part(p, x, y, ...)`: `robot head face limb rover wheel arm gripper motor bolt gear meshed spring rope wire battery resistor chip coil crate beam rings flag sweat tick cross`, and `axes(p, graph)` for graphs. `onAxes(graph)(a, b)` gives a place in a graph without drawing it, so a knob can sit on the curve: `at: ({ a }) => onAxes(GRAPH)(a, f(a))`. See the showcase. Make your own next to your lesson from the shapes above, in the same style; shared ones go into a file of your pack.
Time: `ease(t, from, to)`, `during(t, from, to)`, `track(t, [[0, 1], [2, 5]])`, `swing(t, period)`, `mix clamp DEG TAU`, `noise(i)` and `chance(i)` for the same random numbers each time, `num(value, digits)` for labels.

**Colours** mean the same as in the game: `force torque velocity acceleration energy electric pressure signal goal danger`. `heat(0..1)` runs from blue to red, for temperature or stress. Yellow `player` is only for what the player moves. A symbol, its word, its arrow and its label share one colour, and it is the colour of that thing in the challenge.

**3D** only when the idea needs depth: rotations, frames, arms in space. It uses the MJCF, handles and `viz` of challenges, posed instead of simulated:

```ts
scene: {
  camera: { from: [0.3, -1.5, 0.9], look: [0.2, 0, 0.25] }, mat: { size: [1.2, 0.8] }, mjcf: bench(`...`),
  start({ sim, viz }) {
    const joint = sim.joint('arm'), tip = sim.site('tip'), speed = viz.arrow('velocity', { scale: 0.2 }), v = tip.pos.clone();
    return (t, { a }) => { joint.pos = a; speed.set(tip.pos, v.set(-Math.sin(a), 0, Math.cos(a))); };
  },
},
```

## Lessons without a game

The ROS 2 lessons stand beside the nine levels. They have pictures and knobs like the others, but no `live` and no `won`, and they count for nothing: `export default defineExtra({ symbols, steps })`. Their ids, names and order come from the `Extra` section of [CURRICULUM.md](CURRICULUM.md). An id there that has a challenge, such as `ros`, is a hands-on end.
- 2D pictures only: without a game there is no stage for a 3D one.
- `code` shows what you type on a real machine, or a few lines of a file: at most 6 lines of 38 characters. `code: ({ v }) => ...` follows the knob.
- Shared parts are in `src/packs/ros2/graph.ts`: nodes, topics, messages, a terminal.
- Facts and commands were checked against the documentation of ROS 2 Lyrical Luth (supported until May 2031) at docs.ros.org, and against docs.nav2.org, control.ros.org and moveit.picknik.ai. Check them again for a new release. Never call the graph in the browser a real install.

## Look at it

```sh
npm run lessons -- torque --out /tmp/sheets     # torque-desk.png and torque-phone.png: every step at three moments, or with its knob at the start value, min, middle and max
npm run lessons -- torque --step 2 --at 1,2.5,4 # one step, chosen moments
npm run lessons -- torque --step 2 --drag r=0.05,0.12   # chosen values of a knob; once per knob
npm run lessons -- torque --step 2 --frames 8          # a film strip: 8 pictures of the step in motion
npm run perf -- --lessons torque                 # what each step costs on a slow laptop: p95 below 16.7 ms
npm run proof -- -t l1/torque                   # also with a lesson: limits, sums, edges, overlaps, live numbers
npm run proof -- -t 'l1/torque.*every moment'   # does the picture stop or lose a part, if only for one frame? `-t 'every moment'`: all lessons
npm run shot -- torque --solution --at 5,end    # the strip and the line after the win
```

In a browser: `#/learn/torque`. Watch the motion there; a film strip gives only an idea of it. A dev server without hot reload must be started again to find a new file.

## Checklist

- [ ] A friend who has never heard the word could now say what it is, why a robot needs it, and what the formula says.
- [ ] The first or second step says why a real robot needs it, with a robot, a part or a failure that you can name.
- [ ] You read every sentence aloud, and next to the lessons before and after it.
- [ ] Cover the text: the pictures still tell the story. Cover the pictures: something is lost at every step.
- [ ] The usual mistake is shown failing.
- [ ] Every number is true and comes from the challenge. The same colours in lesson, strip and game.
- [ ] Moving the knob is fun, and its start value is not the best one.
- [ ] The bridge says what to watch, not what to do.
- [ ] You looked at both contact sheets, and played lesson, game and win at 1280x800 and 390x844.
- [ ] The proof passes, and the challenge differs only by `live` and what it needs to remember.
