import { bench, defineChallenge, heat, v } from '@kit';

const MIDDLE = 0.62, HALF = 0.09; // the green window: middle and half height, metres
const REACH = 0.24; // how far from the middle a line can go
const FULL = 15; // N, the fans together. They know full and off, nothing between
const NEED = 8; // seconds in a row inside the window
const CLICK = 0.205, COOL = 2.5; // relay heat per click, and the seconds in which it cools off to a third
const REST = 2.5; // seconds that a hot relay stays off
const TOP = 1.2, WEIGHT_X = -0.27;

const fan = (name: string, x: number) => `<body name="${name}" pos="${x} 0 .035">
  <joint name="${name}" axis="0 0 1" damping=".00002"/>
  <geom class="ghost" type="box" size=".056 .007 .0025" euler="14 0 0" mass=".004" material="graphite"/>
  <geom class="ghost" type="box" size=".007 .056 .0025" euler="0 14 0" mass=".004" material="graphite"/>
  <geom class="ghost" type="cylinder" size=".011 .008" mass=".002" material="brass"/></body>`;
/** A line of the player: from the left of the robot to its knob at `right`. */
const line = (name: string, at: number, right: number) => `<body name="${name}" mocap="true" pos="0 -.02 ${at}">
  <geom name="${name}" class="ghost" type="box" size="${(right + 0.22) / 2} .003 .003" pos="${(right - 0.22) / 2} 0 0" material="player"/></body>`;

export default defineChallenge({
  hook: 'These fans know only two things: full power, or off.',
  goal: 'Stay in the green window for 8 s. Then do it again with a crate on board.',
  why: 'Fridges, heaters and air tanks work like this: cheap and simple, but never perfectly still.',
  hints: [
    'It flies on past each line, because fans and weight need time to turn around.',
    'Lines close together: less wobble, but more clicks. The relay gets hot.',
    'Keep both lines inside the window. With the crate it sinks further: move them up.',
  ],
  simplified: 'The fans push with a force that rises and fades in a moment. The air, and the heat of the relay, are small models.',
  camera: { from: [0.05, -2.05, 0.85], look: [0.05, 0, 0.62] },
  mat: { size: [1.15, 0.8] },
  controls: {
    off: { type: 'handle', label: 'Off above', at: [0.28, -0.02, MIDDLE + 0.17], z: [MIDDLE - REACH, MIDDLE + REACH], geoms: ['off'] },
    on: { type: 'handle', label: 'On below', at: [0.4, -0.02, MIDDLE - 0.17], z: [MIDDLE - REACH, MIDDLE + REACH], geoms: ['on'] },
  },
  // Robot and counterweight hang on one rope. So the fans lift only the difference, but must move both.
  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <geom class="ghost" type="box" size=".02 .02 ${TOP / 2}" pos="0 .1 ${TOP / 2}" material="graphite"/>
      <geom class="ghost" type="box" size=".3 .14 .012" pos="-.1 .1 .012" material="graphite"/>
      <geom class="ghost" type="box" size="${-WEIGHT_X / 2 + 0.03} .015 .015" pos="${WEIGHT_X / 2} .1 ${TOP}" material="graphite"/>
      <geom class="ghost" type="cylinder" size=".03 .01" pos="0 .07 ${TOP}" euler="90 0 0" material="brass"/>
      <geom class="ghost" type="cylinder" size=".03 .01" pos="${WEIGHT_X} .07 ${TOP}" euler="90 0 0" material="brass"/>
      <site name="right" pos="0 .07 ${TOP + 0.032}" group="4"/><site name="left" pos="${WEIGHT_X} .07 ${TOP + 0.032}" group="4"/>
      <body name="robot" pos="0 0 .12">
        <joint name="lift" type="slide" axis="0 0 1" range="0 .86" damping="15"/>
        <geom class="ghost" type="box" size=".062 .042 .05" mass="1.96" material="shell"/>
        <geom class="ghost" type="box" size=".03 .02 .03" pos="0 .06 0" mass="0" material="iron"/>
        <geom class="ghost" type="box" size=".2 .012 .006" pos="0 .01 0" mass="0" material="sky"/>
        <geom class="ghost" type="cylinder" size=".006 .018" pos="-.15 0 .015" mass="0" material="steel"/>
        <geom class="ghost" type="cylinder" size=".006 .018" pos=".15 0 .015" mass="0" material="steel"/>
        <geom name="relay" class="ghost" type="box" size=".017 .008 .012" pos="0 -.043 -.03" mass="0" material="sky"/>
        <geom name="tray" type="box" size=".062 .05 .004" pos="0 0 .056" mass=".01" material="mint"/>
        <geom type="box" size=".004 .05 .012" pos="-.062 0 .068" mass=".005" material="mint"/>
        <geom type="box" size=".004 .05 .012" pos=".062 0 .068" mass=".005" material="mint"/>
        <site name="hook" pos="0 .07 .03" group="4"/>
        ${fan('fanLeft', -0.15)}${fan('fanRight', 0.15)}
      </body>
      <body name="weight" pos="${WEIGHT_X} .07 1.02">
        <joint name="weight" type="slide" axis="0 0 1" damping="0"/>
        <geom class="ghost" type="cylinder" size=".04 .05" mass="1.2" material="iron"/>
        <site name="eye" pos="0 0 .05" group="4"/>
      </body>
      <body name="crate" pos=".4 .1 .045"><freejoint/>
        <geom type="box" size=".045 .04 .04" mass=".4" material="card"/></body>
      ${line('off', MIDDLE + 0.17, 0.28)}${line('on', MIDDLE - 0.17, 0.4)}
    </worldbody>
    <tendon><spatial width=".004" rgba=".2 .23 .32 1"><site site="hook"/><site site="right"/><site site="left"/><site site="eye"/></spatial></tendon>
    <equality><joint joint1="weight" joint2="lift" polycoef="0 -1 0 0 0" solref=".004 1"/></equality>
    <actuator>
      <general name="fans" joint="lift" gainprm="${FULL}" dyntype="filter" dynprm=".07" ctrlrange="0 1"/>
      <velocity name="spinLeft" joint="fanLeft" kv=".0004"/><velocity name="spinRight" joint="fanRight" kv=".0004"/>
    </actuator>`),
  start({ sim, controls, viz, hud, hold, tell, sfx }) {
    const robot = sim.body('robot'), crate = sim.body('crate'), fans = sim.actuator('fans');
    const spinners = [sim.actuator('spinLeft'), sim.actuator('spinRight')];
    const marks = [sim.body('on'), sim.body('off')], spot = v(0, -0.02, 0);
    const face = viz.face(robot, v(0, -0.043, 0.012), 0.05);
    const zone = viz.zone('box', v(0.21, 0.05, HALF), v(0, 0, MIDDLE));
    const thrust = viz.arrow('force', { scale: 0.016, unit: 'N' });
    const plot = hud.plot({
      label: 'Height', unit: 'm', min: MIDDLE - 0.3, max: MIDDLE + 0.3, seconds: 8,
      lines: [{ label: 'Robot', color: 'signal' }], goal: [MIDDLE - HALF, MIDDLE + HALF],
    });
    const heatGauge = hud.gauge({ label: 'Relay heat', unit: '%', min: 0, max: 100, color: 'danger', goal: [0, 85] });
    const steady = hold(NEED), up = v(0, 0, 0), from = v(0, 0, 0), wind = v(0, 0, -1.6), drop = v(0, 0, 0);
    let on = false, relay = 0, resting = 0, round = 0, held = 0, puff = 0;
    let outside = 0, tops = 0, bottoms = 0, quiet = 0, lines = 0; // how it left the window since the lines were moved
    let climbing = false, over = 0, under = 0; // how far it went past each line the last time, metres
    const flip = (next: boolean) => {
      if (on === next) return;
      on = next;
      relay += CLICK;
      sfx('tap', 0.5);
      plot.mark(on ? 'force' : undefined);
    };
    return {
      round: () => round,
      step(dt) {
        const low = controls.on.value.z, high = controls.off.value.z, { z } = robot.pos;
        if (robot.vel.z > 0 !== climbing) {
          climbing = !climbing;
          if (climbing) under = Math.max(0, low - z);
          else over = Math.max(0, z - high);
        }
        marks[0].place(spot.setZ(low));
        marks[1].place(spot.setZ(high));
        relay *= 1 - dt / COOL;
        if (resting > 0) {
          resting -= dt;
          flip(false);
        } else if (z < low) flip(true); // the whole controller is these two lines
        else if (z > high) flip(false);
        if (relay > 1 && resting <= 0) {
          resting = REST;
          relay = 0.9;
          tell('Too many clicks: the relay got hot and switched off. Give it more room.');
          sfx('fail', 0.5);
        }
        fans.ctrl = +on;
        spinners[0].ctrl = on ? 60 : 8;
        spinners[1].ctrl = -spinners[0].ctrl;
        plot.push(z);
        if (on && (puff -= dt) < 0) {
          puff = 0.07;
          viz.puff(from.set(0.15, 0, z - 0.02), wind, { size: 0.018, spread: 0.1 });
          viz.puff(from.setX(-0.15), wind, { size: 0.018, spread: 0.1 });
        }
        if (round === 2) return;
        held = steady(held < 1 && Math.abs(z - MIDDLE) < HALF && resting <= 0); // starts again after a win
        quiet -= dt;
        const side = z > MIDDLE + HALF ? 1 : z < MIDDLE - HALF ? -1 : 0;
        if (low + 3 * high !== lines || resting > 0) {
          lines = low + 3 * high;
          tops = bottoms = 0;
        } else if (outside === 0 && side > 0) tops++;
        else if (outside === 0 && side < 0) bottoms++;
        outside = side;
        if (tops + bottoms > 1 && quiet <= 0) {
          tell(tops && bottoms ? 'Out on both sides: it flies on past each line. Bring the lines closer together.'
            : tops ? 'Out at the top: it flies on after the fans stop. Lower the lines.'
              : 'Out at the bottom: the fans need time to catch it. Raise the lines.');
          tops = bottoms = 0;
          quiet = 7;
        }
        if (held < 1) return;
        round++;
        sfx('ding');
        viz.pop('8 s!', robot.pos, 'goal');
        if (round > 1) return;
        tops = bottoms = 0;
        quiet = 4;
        crate.place(drop.copy(robot.pos).setZ(z + 0.16));
        tell('A crate: now it sinks fast and climbs slowly.');
      },
      live(n) {
        // Whole millimetres, so that the numbers on the strip add up.
        n.g = Math.round(1000 * (controls.off.value.z - controls.on.value.z)) / 1000;
        n.u = Math.round(1000 * over) / 1000;
        n.d = Math.round(1000 * under) / 1000;
        n.W = n.g + n.u + n.d;
      },
      progress: () => (round === 2 ? 1 : (round + (held < 1 ? held : 0)) / 2),
      frame() {
        zone.fill = round === 2 ? 1 : held;
        thrust.set(from.set(0, -0.06, robot.pos.z + 0.06), up.setZ(fans.force));
        viz.tint('relay', heat(relay), Math.max(0, relay - 0.4));
        heatGauge.set(relay * 100);
        face.mood = resting > 0 ? 'dizzy' : Math.abs(robot.pos.z - MIDDLE) < HALF ? 'happy' : 'worried';
      },
    };
  },
  *solution(s) {
    s.say('Lines at the edge of the window: it flies out on both sides.');
    yield s.wait(4);
    s.say('Both lines further in. The wobble stays, but inside the window.');
    yield s.all(s.set('off', [0, 0, MIDDLE + 0.027], 1), s.set('on', [0, 0, MIDDLE - 0.027], 1));
    yield s.until(() => s.run.round() === 1, 15);
    s.say('Heavier: it falls faster and climbs slower. Both lines go up.');
    yield s.all(s.set('off', [0, 0, MIDDLE + 0.07], 0.8), s.set('on', [0, 0, MIDDLE + 0.03], 0.8));
    yield s.until(() => s.run.round() === 2, 15);
  },
});
