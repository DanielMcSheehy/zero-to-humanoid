import { Vector3 } from 'three';
import { bench, DEG, defineLesson, during, ease, num, track } from '@lesson';
import type { Pen, Scene } from '@lesson';
import { bevelGear, follow } from './l3a-gears-parts.ts';

const R = 0.1, TEETH = 20, Z = 0.3; // the gears of the game, and the height where their axes cross
type Pose = { left: number; right: number }; // degrees of the motors

/** The neck of the game: a motor lies on each side, and one top gear sits between them. With one motor, the head only turns. */
function neck(both: boolean, at: (t: number) => Pose, extra?: (viz: Parameters<Scene['start']>[0]['viz']) => (t: number, pose: Pose) => void): Scene {
  const sides = both ? [-1, 1] : [-1];
  return {
    camera: { from: [0.28, -1.36, 0.8], look: [0, 0, 0.385], fov: 28 },
    mat: { size: [0.8, 0.5] },
    mjcf: bench(`
      <worldbody>
        <geom type="box" size=".3 .12 .02" pos="0 .02 .02" material="graphite"/>
        ${sides.map((side) => `
        <geom type="box" size=".025 .05 ${(Z - 0.05) / 2}" pos="${side * 0.22} .02 ${(Z - 0.05) / 2}" material="graphite"/>
        <geom type="cylinder" size=".062 .06" pos="${side * 0.235} 0 ${Z}" euler="0 90 0" material="shell"/>`).join('')}
        <geom type="capsule" size=".013" fromto="-.18 0 ${Z} ${both ? 0.18 : 0} 0 ${Z}" material="steel"/>
        ${sides.map((side) => `<body name="${side < 0 ? 'left' : 'right'}" pos="0 0 ${Z}"><joint name="${side < 0 ? 'left' : 'right'}" axis="1 0 0"/><geom type="box" size=".018 .012 .014" pos="${side * 0.155} 0 .058" material="player"/></body>`).join('')}
        <body name="neck" pos="0 0 ${Z}">
          <joint name="nod" axis="1 0 0"/>
          <geom type="sphere" size=".026" material="graphite"/>
          <geom type="capsule" size=".013" fromto="0 0 0 0 0 .14" material="steel"/>
          <body name="head">
            <joint name="turn" axis="0 0 1"/>
            <geom type="cylinder" size=".04 .03" pos="0 0 .14" material="graphite"/>
            <geom type="box" size=".115 .085 .08" pos="0 0 .25" material="shell"/>
            <geom type="cylinder" size=".03 .013" pos="-.125 0 .25" euler="0 90 0" material="sky"/>
            <geom type="cylinder" size=".03 .013" pos=".125 0 .25" euler="0 90 0" material="sky"/>
            <geom type="capsule" size=".005" fromto="0 0 .32 0 0 .36" material="steel"/>
            <geom type="sphere" size=".014" pos="0 0 .37" material="rose"/>
          </body>
        </body>
      </worldbody>`),
    start({ sim, viz }) {
      const nod = sim.joint('nod'), turn = sim.joint('turn'), head = sim.body('head');
      const motors = sides.map((side) => {
        const name = side < 0 ? 'left' : 'right', gear = viz.add(bevelGear(TEETH, R, R, 'player', 5));
        gear.geometry.rotateZ(Math.PI / TEETH).rotateY((-side * Math.PI) / 2).translate(side * R, 0, 0);
        return { name, gear, body: sim.body(name), joint: sim.joint(name), spin: viz.twist('velocity', { full: 1, radius: 0.1 }), at: new Vector3(side * 0.33, 0, Z) } as const;
      });
      const top = viz.add(bevelGear(TEETH, R, R, 'brass', 5)), more = extra?.(viz);
      top.geometry.rotateX(Math.PI).translate(0, 0, R);
      viz.face(head, new Vector3(0, -0.09, 0.25), 0.09);
      const axis = new Vector3();
      return (t) => {
        const pose = at(t), next = at(t + 0.05);
        nod.pos = both ? ((pose.left + pose.right) / 2) * DEG : 0;
        turn.pos = (both ? (pose.left - pose.right) / 2 : pose.left) * DEG;
        for (const { name, gear, body, joint, spin, at: where } of motors) {
          joint.pos = pose[name] * DEG;
          follow(gear, body);
          spin.set(where, axis.set(Math.max(-1, Math.min(1, (next[name] - pose[name]) / 2.5)), 0, 0));
        }
        follow(top, head);
        more?.(t, pose);
      };
    },
  };
}

const ROLL = 1.35; // radius of the roller in the flat pictures
/** The head from above, on a roller between two boards. The boards slide down, towards you, with the motor angles in degrees. */
function between(p: Pen, left: number, right: number, hands: boolean): { nod: number; turn: number; y: number } {
  const way = -ROLL * DEG, nod = (left + right) / 2, turn = (left - right) / 2, y = way * nod;
  for (const [side, angle] of [[-1, left], [1, right]] as const) {
    p.at(side * (ROLL + 0.62), way * angle, {}, () => {
      if (hands) {
        // A flat hand from above: the palm, four fingers and a thumb.
        for (let i = 0; i < 4; i++) p.bar([side * (0.36 * i - 0.3), 0.6], [side * (0.36 * i - 0.3), 2.1 + [0, 0.3, 0.35, 0.05][i]], 0.32, { fill: 'graphite' });
        p.bar([side * 0.7, -0.6], [side * 1.4, 0.4], 0.36, { fill: 'graphite' });
        p.box(side * 0.24, -0.4, 1.5, 2.6, { fill: 'graphite', round: 0.4 });
        p.box(side * 0.24, -2, 1, 1, { fill: 'sky', round: 0.2 });
      } else p.box(0, 0, 1.2, 5.2, { fill: 'player', round: 0.15 });
      if (!hands) for (let i = -5; i <= 5; i++) p.line([[-side * 0.58, i * 0.46], [-side * 0.25, i * 0.46]], 'graphite', { width: 0.07 });
    });
  }
  p.at(0, y, { turn: turn * DEG }, () => {
    p.disc(0, 0, ROLL, { fill: 'brass' });
    for (let i = 0; i < 20; i++) p.line([[Math.cos(i * 18 * DEG) * ROLL * 0.84, Math.sin(i * 18 * DEG) * ROLL * 0.84], [Math.cos(i * 18 * DEG) * ROLL * 0.98, Math.sin(i * 18 * DEG) * ROLL * 0.98]], 'graphite', { width: 0.06 });
    p.box(0, 0.05, 1.7, 1.2, { fill: 'shell', round: 0.3 });
    p.box(0, -0.5, 1.3, 0.26, { fill: '#1b2036', round: 0.1, thick: 0 });
    for (const side of [-1, 1]) p.box(side * 0.3, -0.52, 0.2, 0.13, { fill: '#8ff3ff', round: 0.05, thick: 0 });
  });
  return { nod, turn, y };
}

export default defineLesson({
  symbols: {
    nod: { name: 'nod', color: 'signal', unit: '°' },
    left: { name: 'left motor', color: 'velocity', unit: '°' },
    right: { name: 'right motor', color: 'velocity', unit: '°' },
  },

  steps: [
    {
      say: 'A robot\'s neck stands upright, but its motor has to lie flat to fit in. Slanted {goal:bevel gears} carry the {velocity:spin} around the corner.',
      alt: 'A motor lies flat and spins a slanted gear. It meets a second slanted gear on an upright neck, and the head on it turns left and right.',
      seconds: 7,
      still: 2,
      scene: neck(false, (t) => ({ left: 55 * Math.sin((t / 7) * 2 * Math.PI), right: 0 })),
    },
    {
      say: 'Here two motors hold the same top gear. When only the left one turns, the head nods and turns at the same time, half as much of each.',
      alt: 'The neck with a motor on both sides. Only the left motor turns. The head tips forward and turns to the side at the same time.',
      seconds: 7,
      still: 3.2,
      scene: neck(true, (t) => ({ left: 70 * (ease(t, 0.6, 2.6) - ease(t, 4.4, 6.4)), right: 0 }), (viz) => {
        const on = viz.label('', 'velocity').at(new Vector3(-0.27, 0, Z - 0.13)), off = viz.label('stands still', 'signal').at(new Vector3(0.27, 0, Z - 0.13)), does = viz.label('', 'signal').at(new Vector3(0, 0, Z + 0.42));
        return (_, { left }) => {
          on.text = `${num(left)}°`;
          off.visible = true;
          does.text = `nod ${num(left / 2)}°, turn ${num(left / 2)}°`;
        };
      }),
    },
    {
      say: 'Try it with a jar between your hands. When both hands go the same way, it comes along. When they go opposite ways, it {goal:spins on the spot}.',
      alt: 'Two hands from above with a round roller between them. When both hands slide down, the roller moves down without turning. When they slide apart, it turns and stays in place.',
      seconds: 9,
      still: 6.4,
      draw(p, t) {
        const same = track(t, [[0.5, 0], [1.7, 60], [2.6, 60], [3.8, 0]]), apart = track(t, [[4.6, 0], [6, 70], [7.2, 70], [8.6, 0]]), left = same + apart, right = same - apart;
        p.mat();
        const { y } = between(p, left, right, true), k = t < 4.2 ? during(t, 0.5, 2.6) : during(t, 4.6, 7.2);
        p.arrow(-5.1, 1, 0, -2.2 * k, 'velocity', { width: 0.34 });
        p.arrow(5.1, t < 4.2 ? 1 : -1.2, 0, (t < 4.2 ? -2.2 : 2.2) * k, 'velocity', { width: 0.34 });
        if (t < 4.2) p.arrow(0, y - 1.75, 0, -1.3 * k, 'signal', { width: 0.34 });
        else p.twist(0, y, 1.95, 60 * DEG, 100 * DEG * k, 'goal', { width: 0.3 });
        p.label(t < 4.2 ? 'same way: it nods' : 'opposite: it turns', 0, 4.4, t < 4.2 ? 'signal' : 'goal', 'down');
      },
    },
    {
      say: 'Now you are both {left:motors}. The {nod:nod} is their average. Half of the gap between them is the {goal:turn}.',
      alt: 'A robot head from above between two yellow boards. Knobs slide the boards down and up. The head moves by the average of both and turns by half of their difference.',
      drag: {
        left: { label: 'Left motor', min: -75, max: 75, value: 60, step: 5, at: ({ left }) => [-ROLL - 0.75, -ROLL * DEG * left] },
        right: { label: 'Right motor', min: -75, max: 75, value: 0, step: 5, at: ({ right }) => [ROLL + 0.75, -ROLL * DEG * right] },
      },
      numbers: ({ left, right }) => ({ nod: (left + right) / 2, turn: (left - right) / 2 }),
      formula: 'nod = (left + right) / 2',
      twice: 'Both motors twice as far: twice the {nod:nod}. With a minus instead of the plus, you get the {goal:turn}.',
      draw(p, _, { left, right, nod, turn }) {
        p.mat();
        const { y } = between(p, left, right, false);
        const zero = (x: number, long: number) => p.line([[x - long, 0], [x + long, 0]], 'white', { width: 0.08, dash: true });
        zero(-4.4, 1);
        zero(4.4, 1);
        p.arrow(-3.4, 0, 0, -ROLL * DEG * left, 'velocity', { width: 0.3 });
        p.arrow(3.4, 0, 0, -ROLL * DEG * right, 'velocity', { width: 0.3 });
        p.arrow(0, y - Math.sign(nod) * ROLL, 0, -ROLL * DEG * nod, 'signal', { width: 0.3 });
        p.twist(0, y, ROLL + 0.12, 90 * DEG, turn * DEG, 'goal', { width: 0.26 });
        p.label(`${num(left)}°`, -4.1, -ROLL * DEG * left, 'velocity', left < 0 ? 'up' : 'down');
        p.label(`${num(right)}°`, 4.1, -ROLL * DEG * right, 'velocity', right < 0 ? 'up' : 'down');
        p.label(`nod ${num(nod, nod % 1 ? 1 : 0)}°`, -4.6, 4.4, 'signal', 'down');
        p.label(`turn ${num(turn, turn % 1 ? 1 : 0)}°`, 4.6, 4.4, 'goal', 'down');
      },
    },
    {
      say: 'Robot necks and wrists work this way, because both motors help in every move. When you play, ask first: same way or opposite?',
      alt: 'The robot head nods yes while both motors turn the same way. Then it shakes no while they turn opposite ways.',
      seconds: 10,
      still: 1.6,
      scene: neck(true, (t) => {
        const yes = track(t, [[0.4, 0], [1.4, 28], [2.4, -18], [3.4, 28], [4.4, 0]]), no = track(t, [[5.2, 0], [6.2, 40], [7.4, -40], [8.6, 40], [9.6, 0]]);
        return { left: yes + no, right: yes - no };
      }, (viz) => {
        const says = viz.label('', 'goal').at(new Vector3(0, 0, Z + 0.42)), how = viz.label('', 'velocity').at(new Vector3(0, -0.1, Z - 0.17));
        return (t) => {
          says.text = t < 4.8 ? 'Yes!' : 'No!';
          how.text = t < 4.8 ? 'same way' : 'opposite ways';
        };
      }),
    },
  ],

  live: {
    formula: 'nod = (left + right) / 2',
    say: ({ turn }) => `The turn is half of their difference: {goal:${num(turn)}°}.`,
  },
  won: ({ left, right, nod, turn }) => `At the last pop your motors stood at ${num(left)}° and ${num(right)}°. Their middle is a {nod:nod} of ${num(nod)}°, half of their difference a {goal:turn} of ${num(turn)}°. Both motors worked for both moves.`,
});
