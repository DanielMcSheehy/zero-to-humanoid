import { arm, axes, battery, beam, bench, bolt, chip, coil, crate, cross, DEG, defineLesson, flag, gear, gripper, head, heat, meshed, motor, num, onAxes, resistor, rings, robot, rover, spring, sweat, swing, TAU, tick, wheel, wire } from '@lesson';
import type { Axes, P } from '@lesson';

const GRAPH: Axes = { x: 0, y: 1.7, w: 11, h: 5.4, from: [0, -1.5], to: [6, 1.5], names: ['time, s', 'm/s'], marksX: [0, 2, 4], marksY: [-1, 0, 1] };
const wave = (x: number) => Math.sin(x * 2);

/** Every part of the drawing kit, and a 3D picture. Copy from here; a real lesson needs far less. */
export default defineLesson({
  symbols: {
    a: { name: 'joint angle', color: 'signal', unit: '°', digits: 0, times: 1 / DEG },
    L: { name: 'arm length', color: 'signal', unit: 'm', digits: 2 },
    W: { name: 'weight', color: 'force', unit: 'N', digits: 1 },
    m: { name: 'mass', color: 'signal', unit: 'kg', digits: 1 },
    g: { name: 'gravity', color: 'acceleration', unit: 'm/s²', digits: 1 },
    M: { name: 'tipping torque', color: 'torque', unit: 'N·m', digits: 2 },
    F: { name: 'wind', color: 'force', unit: 'N', digits: 2 },
    H: { name: 'height', color: 'signal', unit: 'm', digits: 2 },
    v: { name: 'speed', color: 'velocity', unit: 'm/s', digits: 2 },
    w: { name: 'turning speed', color: 'velocity', unit: 'rad/s', digits: 1, sign: 'ω' },
    h: { name: 'height', color: 'goal', unit: 'm', digits: 2 },
  },
  steps: [
    {
      say: 'Robots: `robot`, `head`, `rover`, `arm` with a gripper, `crate`, `flag`, `tick`, `cross` and `sweat`.',
      alt: 'A robot that waves, a robot head, a rover, and an arm that holds a crate.',
      draw(p, t) {
        const k = swing(t, 6);
        p.floor(-3.6);
        robot(p, -4, -3.6, { size: 4.6, mood: 'happy', right: [-2.2, -0.2 + 0.8 * Math.sin(t * 6)] });
        rover(p, -0.6 + 1.2 * k, -3.6, { size: 2 });
        flag(p, 1.9, -3.6);
        head(p, -0.9, 0.2, 1.3, 'worried', k * 2 - 1);
        sweat(p, -0.9, 1, t);
        const hand: P = [2.4, 1.4 + 0.8 * k];
        crate(p, 1.5, hand[1], 0.8, '2 kg');
        arm(p, [[5, -3.3], [5, 1], hand], { grip: 0.4 });
        tick(p, -4.6, 3.9, t - 1);
        cross(p, -3.2, 3.9, t - 2);
      },
    },
    {
      say: 'Machines: `gear` with `meshed`, `spring`, `motor`, `bolt`, `wheel`, `gripper`. Arrows, `twist`, `spin` and `measure` show quantities.',
      alt: 'Two gears turn against each other, a spring stretches under a force, a motor, a bolt and a wheel turn.',
      draw(p, t) {
        const a = t * (TAU / 6), k = swing(t, 3);
        p.mat();
        gear(p, -3.8, 2, 12, 0.24, a);
        gear(p, -3.8 + 0.12 * 32, 2, 20, 0.24, meshed(a, 12, 20), { fill: 'sky' });
        p.twist(-3.8, 2, 1.95, 2.2, 1.4, 'velocity');
        spring(p, [-5.2, -1.2], [-2.8 + k, -1.2]);
        p.arrow(-2.8 + k, -1.2, 0.4 + k, 0, 'force');
        p.measure([-5.2, -1.2], [-2.8 + k, -1.2], `${num(24 + 10 * k)} cm`, 'signal', { off: -0.7, side: 'down' });
        motor(p, 0.6, -2.9, 0.9, a);
        p.bar([-4, -4.6], [-4, -2.8], 0.4, { fill: heat(t / 6) });
        p.spin(-4, -3.6, 1.1, 4, 'velocity');
        bolt(p, 3, -2.9, 0.6, a);
        wheel(p, 4.9, -2.9, 0.8, -a);
        gripper(p, 3.4, 0.2 - 0.6, 0, k);
      },
    },
    {
      say: 'Electronics: `wire` with flowing beads, `battery`, `resistor`, `chip` and `coil`. Drag the knob: a second page of numbers.',
      alt: 'A battery drives current through a resistor and a coil, and a chip sits next to it.',
      drag: { on: { label: 'Current', min: 0, max: 1, value: 0.5, unit: 'A', digits: 2, at: ({ on }) => [-3 + 6 * on, -4.2] } },
      draw(p, t, { on }) {
        const loop: P[] = [[-4, 0.9], [-4, 2.6], [3.6, 2.6], [3.6, -1.8], [-4, -1.8], [-4, -0.9]];
        p.mat();
        wire(p, loop, { flow: t * 0.25 * Math.ceil(on * 2), beads: on > 0.02 ? 14 : 0 });
        battery(p, -4, 0, { size: 1.9, charge: 0.8 });
        resistor(p, 0, 2.6, { size: 1.8 });
        coil(p, 3.6, 0.4, { turn: 90 * DEG, on });
        chip(p, 0, 0.3, 'CPU');
        p.label(`${num(on, 2)} A`, 0, 2.2, 'electric', 'down');
        p.line([[-3, -4.2], [3, -4.2]], 'white', { width: 0.2 });
      },
    },
    {
      say: 'Graphs: `axes` gives `curve`, `under`, `band`, `dot` and `now`. `onAxes` puts a knob on a curve. `beam` and `rings` are for sensors.',
      alt: 'A wave is drawn in a graph while time runs. Below, a rover sends out rings.',
      drag: { a: { label: 'Place on the curve', min: 0, max: 6, value: 4, digits: 1, unit: 's', at: ({ a }) => onAxes(GRAPH)(a, wave(a)) } },
      rule: 'Use {v:colours} with their meaning, and the same ones in the text.',
      draw(p, t, { a }) {
        const graph = axes(p, GRAPH);
        p.floor(-4);
        graph.band(-0.5, 0.5);
        graph.under((x) => Math.max(0, wave(x)), 'velocity', 0.2, 0, t);
        graph.curve(wave, 'velocity', { until: t });
        graph.curve(wave, 'velocity', { width: 0.03 });
        p.label(`${num(wave(a), 1)} m/s`, ...graph.at(a, wave(a)), 'velocity', 'up');
        graph.dot(t, wave(t), 'velocity');
        graph.now(t);
        rover(p, -3.5, -4);
        beam(p, -2.4, -2.8, 0, 4, 0.4);
        rings(p, -2.4, -2.8, t, { r: 3, from: -0.5, to: 0.5 });
      },
    },
    {
      say: 'A 3D picture uses the MJCF and the arrows of a challenge. Drag the knob to turn the arm, and beside it to look around.',
      alt: 'An arm on the game mat, with a blue arrow for the speed of its tip.',
      drag: { a: { label: 'Joint angle', min: 0, max: 1.5, value: 0.6, step: 0.01, on: 'tip' } },
      numbers: ({ a }) => ({ a, L: 0.5, h: 0.5 * Math.sin(a), w: 2, v: 1 }),
      formula: 'h = L * sin(a)',
      twice: 'Twice the {L:length}: twice the {h:height}.',
      scene: {
        camera: { from: [0.3, -1.5, 0.9], look: [0.2, 0, 0.25] },
        mat: { size: [1.2, 0.8] },
        mjcf: bench(`<worldbody><geom type="cylinder" size=".05 .03" pos="0 0 .03" material="graphite"/>
          <body name="arm" pos="0 0 .08"><joint name="arm" axis="0 -1 0"/><geom type="capsule" size=".025" fromto="0 0 0 .5 0 0" material="sky"/><site name="tip" pos=".5 0 0"/></body></worldbody>`),
        start({ sim, viz }) {
          const joint = sim.joint('arm'), tip = sim.site('tip'), arrow = viz.arrow('velocity', { scale: 0.25, unit: 'm/s', digits: 1 }), line = viz.line('goal', { measure: true });
          const speed = tip.pos.clone(), foot = tip.pos.clone();
          return (_, { a, v }) => {
            joint.pos = a;
            arrow.set(tip.pos, speed.set(-Math.sin(a) * v, 0, Math.cos(a) * v));
            line.set(foot.copy(tip.pos).setZ(0.08), tip.pos);
          };
        },
      },
    },
  ],
  // Two formulas: `live` in the challenge says which one fits now.
  live: { formula: { lift: 'W = m * g', tip: 'M = F * H' }, say: () => 'Try everything in the box.' },
  won: () => 'You used every control of the kit.',
});
