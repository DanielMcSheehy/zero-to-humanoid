import { Vector3 } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';

const HIGH = 0.58, LOW = 0.22, MID = (HIGH + LOW) / 2; // heights of the 3.3 V rail, of ground, and of the pins
const BOARD = 0.12, FRONT = 0.085; // y of the board's middle and of the parts on it
const SOCKET = 0.36, SWITCH = 0.49, METER = 0.235; // x of each pin's sockets, switch and voltage tube
const SPAN = 0.24, BOTTOM = MID - SPAN / 2; // the voltage tube: 0 V to 3.3 V
const WALL = 0.62, TURNS = 4;
/** How firmly things hold a pin's voltage, as springs in N/m: this is 1/R. */
const NOISE = 4, RESISTOR = 60, WIRE = 900, SWITCH_ON = 1200;
const LAG = 1.5; // N s/m, slows the voltage down a little, like the capacitance of a pin
const PARTS = [{ name: 'r1', x: -0.09 }, { name: 'wire', x: 0 }, { name: 'r2', x: 0.09 }] as const;
const SIDES = [-1, 1] as const;

export default defineChallenge({
  hook: 'Nobody touches the bumpers, yet the robot feels bumps.',
  goal: `Wire both pins so that it turns ${TURNS} times at the walls and nowhere else.`,
  why: 'An open switch connects a pin to nothing, so it picks up noise. Limit switches and emergency stops all need a defined level.',
  hints: [
    'A pin that is connected to nothing drifts. Drag a part between it and a power rail.',
    'A pressed bumper pulls its pin to ground. So at rest something must hold it at 3.3 V.',
    'One 10 kΩ resistor from each pin up to 3.3 V. A bare wire there would be a short circuit.',
  ],
  simplified: 'The circuit is a spring model: a pin is a small mass, a resistor is a soft spring and a closed switch is a stiff one.',
  camera: { from: [0, -1.95, 0.78], look: [0, 0, 0.31] },
  mat: { size: [1.6, 0.9] },
  controls: {
    hand: { type: 'grab', label: 'Drag a part', bodies: { r1: 'Resistor 1', r2: 'Resistor 2', wire: 'Wire' }, maxForce: 8, arrowScale: 0.004 },
  },
  mjcf: bench(`
    <default><geom contype="0" conaffinity="0"/>
      <default class="solid"><geom contype="1" conaffinity="1" friction=".5" solref=".01 1"/></default>
      <default class="part"><joint type="slide" damping="3" armature=".05"/></default>
    </default>
    <worldbody>
      <geom type="box" size=".6 .012 ${(HIGH - LOW) / 2 + 0.05}" pos="0 ${BOARD} ${MID}" material="shell"/>
      <geom type="box" size=".57 .008 .012" pos="0 ${FRONT + 0.015} ${HIGH}" material="brass" name="rail_high"/>
      <geom type="box" size=".57 .008 .012" pos="0 ${FRONT + 0.015} ${LOW}" material="graphite"/>
      ${SIDES.map((s) => `<geom type="box" size=".03 .02 .07" pos="${s * 0.55} ${BOARD} .07" material="graphite"/>
        <geom type="box" size="${(SWITCH - METER) / 2 - 0.012} .006 .007" pos="${s * (SWITCH + METER + 0.024) / 2} ${FRONT + 0.017} ${MID}" material="steel"/>
        ${[HIGH - 0.028, MID + 0.02, MID - 0.02, LOW + 0.028].map((z) => `<geom type="cylinder" size=".013 .005" pos="${s * SOCKET} ${FRONT + 0.018} ${z}" euler="90 0 0" material="steel"/>`).join('')}
        <geom type="cylinder" size=".02 ${SPAN / 2 + 0.018}" pos="${s * METER} ${FRONT} ${MID}" material="glass"/>
        <geom type="cylinder" size=".022 .0015" pos="${s * METER} ${FRONT} ${MID}" material="graphite"/>
        <body name="pin${s}" pos="${s * METER} ${FRONT} ${BOTTOM}" gravcomp="1">
          <joint name="pin${s}" type="slide" axis="0 0 1" range="0 ${SPAN}" limited="true" damping="${LAG}"/>
          <geom name="pin${s}" type="sphere" size=".017" mass=".02" material="steel"/></body>
        <geom name="wall${s}" class="solid" type="box" size=".02 .1 .06" pos="${s * WALL} -.17 .06" material="wood"/>`).join('')}
      ${PARTS.map(({ name, x }) => `<body name="${name}" pos="${x} ${FRONT - 0.01} ${MID}" gravcomp="1">
        <joint class="part" name="${name}_x" axis="1 0 0"/><joint class="part" name="${name}_z" axis="0 0 1"/>
        <geom type="capsule" size="${name === 'wire' ? 0.007 : 0.0035}" fromto="0 0 -.068 0 0 .068" mass=".05" material="${name === 'wire' ? 'player' : 'steel'}"/>
        ${name === 'wire' ? '' : `<geom type="cylinder" size=".018 .036" mass=".05" material="player"/>
          ${[[-0.02, 'wood'], [-0.004, 'graphite'], [0.012, 'brass']].map(([z, m]) => `<geom type="cylinder" size=".0186 .004" pos="0 0 ${z}" mass=".001" material="${m}"/>`).join('')}`}
      </body>`).join('')}
      <body name="robot" pos="0 -.17 .05">
        <joint name="drive" type="slide" axis="1 0 0"/>
        <geom type="box" size=".08 .06 .03" pos="0 0 .015" mass="1" material="sky"/>
        <geom type="box" size=".05 .045 .025" pos="0 0 .07" mass=".2" material="shell"/>
        ${[-1, 1].map((a) => [-1, 1].map((b) => `<geom type="cylinder" size=".028 .01" pos="${a * 0.05} ${b * 0.065} -.022" euler="90 0 0" mass=".02" material="rubber"/>`).join('')).join('')}
        ${SIDES.map((s) => `<body name="bumper${s}" pos="${s * 0.105} 0 .01">
          <joint name="bumper${s}" type="slide" axis="${-s} 0 0" range="0 .018" limited="true" stiffness="60" springref="-.006" damping="1.5"/>
          <geom name="bumper${s}" class="solid" type="box" size=".008 .055 .016" mass=".03" material="rose"/></body>`).join('')}
      </body>
    </worldbody>
    <actuator><velocity name="drive" joint="drive" kv="14"/>
      ${PARTS.map(({ name }) => ['x', 'z'].map((a) => `<position name="${name}_${a}" joint="${name}_${a}" kp="60" dampratio="1" forcerange="-5 5"/>`).join('')).join('')}</actuator>`),

  start({ sim, controls, viz, hud, rng, tell, fail, sfx }) {
    const hand = controls.hand.value, robot = sim.body('robot'), drive = sim.actuator('drive');
    const face = viz.face(robot, v(0, -0.047, 0.07), 0.038);
    const sides = SIDES.map((s) => ({
      s, pin: sim.joint(`pin${s}`), ball: sim.body(`pin${s}`), bumper: sim.joint(`bumper${s}`), geom: `bumper${s}`,
      // The switch on the board copies the bumper: closed, it joins the pin to ground.
      blade: viz.line('signal', { width: 0.006 }), post: v(s * SWITCH, FRONT, LOW + 0.012), end: v(s * SWITCH, FRONT, MID),
      phase: rng.range(0, 6), pull: 0, down: 0, u: 0.5, low: false, pressed: false, since: 9,
    }));
    const parts = PARTS.map(({ name, x }) => ({
      name, body: sim.body(name), home: x, jx: sim.joint(`${name}_x`), jz: sim.joint(`${name}_z`), ax: sim.actuator(`${name}_x`), az: sim.actuator(`${name}_z`),
      label: name === 'r1' ? viz.label('2 x 10 kΩ', 'player') : undefined, socket: -1, was: false,
    }));
    /** Sockets: left up, left down, right up, right down. */
    const sockets = SIDES.flatMap((s) => [1, -1].map((up) => ({ x: s * SOCKET, z: MID + up * (HIGH - LOW) / 4, used: false })));
    viz.label('3.3 V', 'electric').at(v(0, FRONT, HIGH), 0.055);
    viz.label('Ground', 'signal').at(v(0, FRONT, LOW), -0.045);
    const plot = hud.plot({ label: 'Pin voltage', unit: 'V', min: 0, max: 3.3, lines: [{ label: 'Left', color: 'electric' }, { label: 'Right', color: 'signal' }] });
    const above = new Vector3(0, -0.17, 0.2);
    for (const side of sides) side.pin.pos = SPAN / 2;
    let turns = 0, going = 1, quiet = 0, lastWall = 0, dead = 0, shown = sides[0], peak = 0; // `shown`: the pin pressed last, for the formula
    /** Volts across the resistor of a pin, and the amperes through it. A loose resistor has none of both. */
    const across = ({ pull, down, u }: typeof sides[number]) => 3.3 * Math.min(1, Math.max(0, pull > 0 ? 1 - u : down > 0 ? u : 0));
    const current = (side: typeof sides[number]) => across(side) / ohms(side);
    const ohms = ({ pull, down }: typeof sides[number]) => (pull + down >= WIRE ? 0.1 : 10_000);
    return {
      turns: () => turns,
      step(dt) {
        for (const side of sides) side.pull = side.down = 0;
        for (const part of parts) {
          const held = hand.body === part.name, x = part.body.pos.x, z = part.body.pos.z;
          if (held && !part.was && part.socket >= 0) {
            sockets[part.socket].used = false;
            part.socket = -1;
          } else if (!held && part.was) {
            for (let i = 0; i < sockets.length; i++) {
              const { used, x: sx, z: sz } = sockets[i];
              if (used || Math.hypot(sx - x, sz - z) > 0.085) continue;
              part.socket = i;
              sockets[i].used = true;
              sfx('tap');
              break;
            }
          }
          part.was = held;
          const plug = part.socket < 0 ? undefined : sockets[part.socket];
          part.ax.ctrl = held ? part.jx.pos : (plug ? plug.x : part.home) - part.home;
          part.az.ctrl = held ? part.jz.pos : plug ? plug.z - MID : 0;
          // It conducts once its ends really sit in the holes.
          if (plug && Math.hypot(plug.x - x, plug.z - z) < 0.01) {
            const side = sides[part.socket >> 1], k = part.name === 'wire' ? WIRE : RESISTOR;
            if (part.socket % 2 === 0) side.pull += k;
            else side.down += k;
          }
        }
        quiet = Math.max(0, quiet - dt);
        const { time } = sim, last = going;
        for (const side of sides) {
          side.u = side.pin.pos / SPAN;
          side.pressed = side.bumper.pos > 0.006;
          side.since = side.pressed ? 0 : side.since + dt;
          const noise = 0.5 + 0.8 * Math.sin(2.9 * time + side.phase) + 0.5 * Math.sin(5.3 * time + 2 * side.phase);
          const ground = side.down + (side.pressed ? SWITCH_ON : 0);
          side.pin.push(SPAN * (NOISE * (noise - side.u) + side.pull * (1 - side.u) - ground * side.u));
          if (side.pressed) {
            shown = side;
            peak = Math.max(peak, current(side));
          }
          const low = side.u < 0.4 || (side.low && side.u < 0.5);
          if (low && !side.low) {
            if (side.since < 0.1) {
              if (lastWall !== side.s && turns < TURNS) {
                turns++;
                sfx('pop');
                viz.pop(`Turn ${turns}`, above.setX(robot.pos.x), 'goal');
              }
              lastWall = side.s;
              face.mood = 'happy';
            } else if (turns < TURNS) {
              turns = 0;
              lastWall = 0;
              face.mood = 'dizzy';
              if (quiet === 0) {
                quiet = 2.5;
                viz.pop('Ghost bump!', above.setX(robot.pos.x), 'danger');
                plot.mark('danger');
                sfx('thud', 0.5);
                tell('No wall there: a pin drifted down to 0 V by itself.');
              }
            }
            going = -side.s;
          }
          side.low = low;
          if (side.pressed && side.pull >= WIRE) {
            viz.puff(side.end, undefined, { count: 20, size: 0.05, spread: 0.6 });
            fail('Short circuit: the bumper joined 3.3 V to ground through a bare wire.');
          }
        }
        // Both bumpers at once makes no sense, so the robot waits.
        const stuck = sides[0].low && sides[1].low;
        // A part that holds a pin low hides every bump.
        dead = turns < TURNS && sides.some((side) => side.low && side.down > side.pull) ? dead + dt : 0;
        if (dead > 1.5) {
          dead = -4;
          tell('A pin tied to ground reads 0 V all the time, so a bump changes nothing.');
        }
        drive.ctrl = stuck ? 0 : going * 0.42;
        if (last !== going) sfx('whoosh', 0.2);
        plot.push(sides[0].u * 3.3, sides[1].u * 3.3);
      },
      live(n) {
        n.U = across(shown);
        n.R = ohms(shown);
        n.I = n.U / n.R;
        n.left = (sides[0].pull > 0 ? 1 : 0) + (sides[0].down > 0 ? 2 : 0);
        n.right = (sides[1].pull > 0 ? 1 : 0) + (sides[1].down > 0 ? 2 : 0);
        n.peak = peak;
      },
      progress: () => turns / TURNS,
      frame() {
        viz.tint('rail_high', QUANTITY.electric, 0.4);
        for (const side of sides) {
          side.end.x = side.s * (side.pressed ? SWITCH : SWITCH + 0.055);
          side.end.z = side.pressed ? MID - 0.005 : MID - 0.03;
          side.blade.set(side.post, side.end);
          viz.tint(`pin${side.s}`, side.low ? QUANTITY.danger : QUANTITY.electric, 0.4);
          viz.tint(side.geom, side.pressed ? QUANTITY.danger : 0xe8b4b8, side.pressed ? 0.5 : 0);
        }
        for (const part of parts) {
          if (!part.label) continue;
          part.label.at(part.body.pos, 0.1);
          part.label.visible = part.socket < 0 && !part.was;
        }
      },
    };
  },

  *solution(s) {
    s.say('Both pins hang in the air. Motor noise moves them, and the robot turns at nothing.');
    yield s.wait(4);
    s.say('A resistor up to 3.3 V holds the pin high while the bumper is open.');
    yield s.drag('hand', 'r1', [-SOCKET, FRONT - 0.01, MID + (HIGH - LOW) / 4], 1.2);
    yield s.wait(0.5);
    yield s.drop('hand');
    yield s.wait(0.5);
    yield s.drag('hand', 'r2', [SOCKET, FRONT - 0.01, MID + (HIGH - LOW) / 4], 1.2);
    yield s.wait(0.5);
    yield s.drop('hand');
    s.say('A pressed bumper still wins: the switch pulls much harder than 10 kΩ.');
    yield s.until(() => s.run.turns() === TURNS, 25);
  },
});
