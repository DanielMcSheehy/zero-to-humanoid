import { Vector3 } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';

const HIGH = 0.58, LOW = 0.22, MID = (HIGH + LOW) / 2; // heights of the 3.3 V rail, of ground, and of the pins
const BOARD = 0.12, FRONT = 0.085; // y of the board's middle and of the parts on it
const SOCKET = 0.36, SWITCH = 0.49, METER = 0.235; // x of each pin's sockets, switch and voltage tube
const SPAN = 0.24, BOTTOM = MID - SPAN / 2; // the voltage tube: 0 V to 3.3 V
const WALL = 0.62, NEEDED = 3, SPEED = 0.6; // boards in a row, m/s
/** How firmly things hold a pin's voltage, as springs in N/m: this is 1/R. */
const NOISE = 4, RESISTOR = 60, WIRE = 900, SWITCH_ON = 1200;
const LAG = 1.5; // N s/m, slows the voltage down a little, like the capacitance of a pin
const PARTS = [{ name: 'r1', x: -0.09 }, { name: 'wire', x: 0 }, { name: 'r2', x: 0.09 }] as const;
const SIDES = [-1, 1] as const;

export default defineChallenge({
  hook: 'Nobody touches the bumpers, yet the robot feels bumps.',
  goal: `Wire both pins, then test. ${NEEDED} boards in a row without a ghost bump.`,
  why: 'An open switch connects a pin to nothing, so it picks up noise. Limit switches and emergency stops all need a defined level.',
  hints: [
    'Look at each switch: to which rail does it pull its pin when the bumper is pressed?',
    'An open switch pulls nowhere. Something soft must hold the pin at the other rail.',
    'Switch to ground: resistor up to 3.3 V. Switch to 3.3 V: resistor down to ground.',
  ],
  simplified: 'The circuit is a spring model: a pin is a small mass, a resistor is a soft spring and a closed switch is a stiff one.',
  camera: { from: [0, -1.95, 0.78], look: [0, 0, 0.31] },
  mat: { size: [1.6, 0.9] },
  controls: {
    hand: { type: 'grab', label: 'Drag a part', bodies: { r1: 'Resistor 1', r2: 'Resistor 2', wire: 'Wire' }, maxForce: 8, arrowScale: 0.004 },
    test: { type: 'tap', label: 'Test drive', key: 'KeyG' },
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

  start({ sim, controls, viz, hud, rng, tell, sfx }) {
    const hand = controls.hand.value, robot = sim.body('robot'), drive = sim.actuator('drive');
    const face = viz.face(robot, v(0, -0.047, 0.07), 0.038);
    const sides = SIDES.map((s) => ({
      s, pin: sim.joint(`pin${s}`), ball: sim.body(`pin${s}`), bumper: sim.joint(`bumper${s}`), geom: `bumper${s}`,
      // The switch on the board copies the bumper: closed, it joins the pin to ground or to 3.3 V.
      blades: [viz.line('signal', { width: 0.009 }), viz.line('electric', { width: 0.009 })], posts: [v(s * SWITCH, FRONT, LOW + 0.012), v(s * SWITCH, FRONT, HIGH - 0.012)], end: v(s * SWITCH, FRONT, MID),
      /** 1 when the switch joins the pin to 3.3 V, 0 when it joins it to ground. */
      to: 0,
      phase: rng.range(0, 6), pull: 0, down: 0, u: 0.5, on: false, pressed: false, turned: false,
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
    let good = 0, board = 0, going = 1, phase: 'wire' | 'drive' | 'home' = 'wire', clock = 0, shown = sides[0], peak = 0; // `shown`: the pin pressed last, for the formula
    /** Volts across the resistor of a pin, and the amperes through it. A loose resistor has none of both. */
    const across = ({ pull, down, u }: typeof sides[number]) => 3.3 * Math.min(1, Math.max(0, pull > 0 ? 1 - u : down > 0 ? u : 0));
    const ohms = ({ pull, down }: typeof sides[number]) => (pull + down >= WIRE ? 0.1 : 10_000);
    const current = (side: typeof sides[number]) => across(side) / ohms(side);
    /** Another board: bit 0 is the left switch, bit 1 the right one. Never the same twice. */
    const fresh = () => {
      board = (board + 1 + rng.int(3)) % 4;
      sides[0].to = board & 1;
      sides[1].to = board >> 1;
      phase = 'wire';
    };
    const miss = (text: string, why: string) => {
      good = 0;
      phase = 'home';
      clock = 0;
      face.mood = 'dizzy';
      viz.pop(text, above.setX(robot.pos.x), 'danger');
      plot.mark('danger');
      sfx('thud', 0.6);
      tell(why);
    };
    return {
      good: () => good,
      wiring: () => phase === 'wire' && good < NEEDED,
      /** Which rail each switch pulls to: 0 ground, 1 3.3 V. */
      pulls: () => sides.map(({ to }) => to),
      step(dt) {
        clock += dt;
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
        const wiring = phase === 'wire' && good < NEEDED;
        controls.hand.enabled = wiring;
        controls.test.enabled = wiring && hand.body === null;
        if (controls.test.enabled && controls.test.value) {
          phase = 'drive';
          clock = 0;
          face.mood = 'calm';
          going = rng.next() < 0.5 ? -1 : 1;
          for (const side of sides) side.turned = side.on = false;
          sfx('whoosh', 0.3);
        }
        const { time } = sim;
        for (const side of sides) {
          side.u = side.pin.pos / SPAN;
          side.pressed = side.bumper.pos > 0.006;
          const noise = 0.5 + 0.8 * Math.sin(2.9 * time + side.phase) + 0.5 * Math.sin(5.3 * time + 2 * side.phase);
          side.pin.push(SPAN * (NOISE * (noise - side.u) + side.pull * (1 - side.u) - side.down * side.u + (side.pressed ? SWITCH_ON * (side.to - side.u) : 0)));
          if (side.pressed) {
            shown = side;
            peak = Math.max(peak, current(side));
          }
          // The chip reads "pressed" when the pin is near the rail of its switch.
          const near = side.to ? side.u : 1 - side.u, was = side.on;
          side.on = near > 0.6 || (was && near > 0.5);
          if (phase !== 'drive') continue;
          if (side.pressed && (side.to ? side.down : side.pull) >= WIRE) {
            viz.puff(side.end, undefined, { count: 20, size: 0.05, spread: 0.6 });
            miss('Short circuit!', 'The switch joined 3.3 V to ground through a bare wire. Nothing held the current back.');
          } else if (side.on && !side.pressed && !side.turned) {
            const stuck = (side.to ? side.pull : side.down) > 0;
            miss('Ghost bump!', stuck ? 'This pin already sits at the rail of its switch, so it always reads "pressed".' : 'No wall there: nothing holds this pin, so it drifted to "pressed" by itself.');
          } else if (side.on && side.pressed && !side.turned) {
            side.turned = true;
            going = -side.s;
            sfx('pop');
            viz.pop('Wall!', above.setX(robot.pos.x), 'goal');
          }
        }
        if (phase === 'drive' && sides[0].turned && sides[1].turned) {
          good++;
          phase = 'home';
          clock = 0;
          face.mood = 'happy';
          sfx('ding');
          viz.pop(`Board ${good} works!`, above.setX(robot.pos.x), 'goal');
        } else if (phase === 'home' && clock > 1.2 && good < NEEDED && Math.abs(robot.pos.x) < 0.05) {
          fresh();
          sfx('tap');
        }
        drive.ctrl = phase === 'drive' ? going * SPEED : Math.max(-SPEED, Math.min(SPEED, -4 * robot.pos.x));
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
      progress: () => (good + (phase === 'drive' && sides.some((side) => side.turned) ? 0.5 : 0)) / NEEDED,
      frame() {
        viz.tint('rail_high', QUANTITY.electric, 0.4);
        for (const side of sides) {
          const up = side.to ? 1 : -1;
          side.end.x = side.s * (side.pressed ? SWITCH : SWITCH + 0.055);
          side.end.z = MID + up * (side.pressed ? 0.005 : 0.03);
          side.blades[side.to].set(side.posts[side.to], side.end);
          side.blades[1 - side.to].visible = false;
          viz.tint(`pin${side.s}`, side.on ? QUANTITY.danger : QUANTITY.electric, 0.4);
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
    const at = [-1, -1], captions = ['Look where each switch goes. The resistor goes to the other rail.', 'A new board: only a pin with a new switch needs a change.', 'Closed, the switch pulls harder than 10 kΩ, and wins.'];
    while (s.run.good() < NEEDED) {
      s.say(captions[s.run.good()]);
      yield s.until(() => s.run.wiring() || s.run.good() === NEEDED);
      if (s.run.good() === NEEDED) return;
      const pulls = s.run.pulls();
      for (let i = 0; i < 2; i++) {
        if (at[i] === pulls[i]) continue;
        at[i] = pulls[i];
        yield s.drag('hand', i ? 'r2' : 'r1', [SIDES[i] * SOCKET, FRONT - 0.01, MID + (pulls[i] ? -1 : 1) * (HIGH - LOW) / 4], 1);
        yield s.wait(0.4);
        yield s.drop('hand');
      }
      yield s.wait(0.5);
      yield s.tap('test');
      yield s.until(() => !s.run.wiring());
    }
  },
});
