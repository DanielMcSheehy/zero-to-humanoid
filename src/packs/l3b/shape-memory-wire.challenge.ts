import { bench, defineChallenge, heat, v } from '@kit';
import { Rod } from './l3b-soft-strands.ts';

const SHRINK = 0.04; // share of its length that nickel-titanium wire can shrink, again and again
const ROOM = 25, HOTTEST = 170; // °C
const POWER = 125; // °C per second while the current flows
const COOLING = 2.4; // s, time constant in still air
const WARM = [86, 98] as const, COLD = [72, 60] as const; // °C: shrinks while warming, grows back while cooling

const DOOR = 0.075, SLOPE = 4; // half length of the door (m), slope of the chute (degrees)
const TAIL = 0.046; // m, lever from the hinge to the wire
const CHUTE = 0.52, RADIUS = 0.033; // height of the chute at the hinge, ball radius
const TUBE = -0.62; // x of the tube with the waiting balls
const PULLEY = v(-0.115, 0.075, 0.98), ANCHOR = v(0.66, 0.075, 0.98);
const EVERY = 3.6; // s between balls
/** true: this ball belongs in the green bin. */
const ORDER = [true, false, true, true, false] as const;
const tilt = (x: number) => CHUTE - Math.tan((SLOPE * Math.PI) / 180) * x;

/** A sloped piece of chute from x = a to b, its top on the line of the chute. */
const slab = (a: number, b: number, extra = '') => `<geom class="chute" type="box" size="${(b - a) / 2} .045 .006" pos="${(a + b) / 2} 0 ${tilt((a + b) / 2) - 0.006}" euler="0 ${SLOPE} 0" ${extra}/>`;
const bin = (x: number, half: number, material: string) => `
  <geom type="box" size="${half} .07 .006" pos="${x} 0 .006" material="${material}"/>
  <geom type="box" size=".006 .07 .07" pos="${x - half} 0 .07" material="${material}"/><geom type="box" size=".006 .07 .07" pos="${x + half} 0 .07" material="${material}"/>
  <geom type="box" size="${half} .005 .07" pos="${x} .07 .07" material="${material}"/><geom type="box" size="${half} .005 .035" pos="${x} -.07 .035" material="${material}"/>`;

export default defineChallenge({
  hook: 'A motor made of one thin wire. Just add heat.',
  goal: 'Drop every green ball through the trapdoor. Let the red ones roll past.',
  why: 'Shape memory wire is a silent, tiny muscle. But it cools slowly, so it is never a fast one.',
  hints: ['Hot wire shrinks and pulls the door open. Cold wire lets it close.', 'It heats in a second but cools in two. Switch off early.', 'Heat when a green ball is halfway to the door, and let go as soon as the door opens.'],
  simplified: 'Heat and shrinking are a formula for a nickel-titanium wire. MuJoCo moves the wire, door and balls.',
  camera: { from: [-0.14, -2.35, 1.05], look: [-0.14, 0, 0.5] },
  mat: { size: [1.7, 0.9] },
  controls: { current: { type: 'hold', label: 'Heat the wire', key: 'Space' } },
  mjcf: bench(`
    <default>
      <default class="chute"><geom material="shell" friction=".6"/></default>
      <default class="look"><geom contype="0" conaffinity="0"/></default>
    </default>
    <worldbody>
      ${slab(-0.68, -DOOR)}
      ${slab(DOOR + 0.004, 0.42)}
      <geom class="chute" type="box" size=".56 .004 .03" pos="-.13 .042 ${tilt(-0.13) + 0.02}" euler="0 ${SLOPE} 0"/>
      <geom class="chute" type="box" size=".56 .004 .03" pos="-.13 -.042 ${tilt(-0.13) + 0.02}" euler="0 ${SLOPE} 0" material="glass"/>
      <geom class="look" type="cylinder" size=".042 .16" pos="${TUBE} 0 .81" material="glass"/>
      <geom class="look" type="box" size=".014 .014 .27" pos="-.62 .075 .27" material="steel"/>
      <geom class="look" type="box" size=".014 .014 .245" pos=".38 .075 .245" material="steel"/>
      <geom class="look" type="box" size=".45 .01 .012" pos=".275 .1 1.02" material="graphite"/>
      <geom class="look" type="box" size=".014 .014 .51" pos=".7 .1 .51" material="steel"/>
      <geom class="look" type="box" size=".014 .02 .03" pos="${ANCHOR.x + 0.01} .085 .98" material="graphite"/>
      <geom class="look" type="cylinder" size=".02 .008" pos="${PULLEY.x - 0.02} .075 ${PULLEY.z - 0.02}" euler="90 0 0" material="brass"/>
      ${bin(0.02, 0.13, 'mint')}
      ${bin(0.52, 0.13, 'rose')}
      <body name="keeper" pos="${ANCHOR.x} .06 1.1"><geom class="look" type="box" size=".075 .055 .055" material="shell"/></body>
      <body name="door" pos="${-DOOR} 0 ${tilt(-DOOR) - 0.006}" euler="0 ${SLOPE} 0">
        <joint name="door" axis="0 1 0" range="0 75" stiffness=".2" springref="-60" damping=".006" armature=".0015"/>
        <geom type="box" size="${DOOR - 0.002} .036 .005" pos="${DOOR} 0 0" mass=".05" material="sky" friction=".6" contype="2" conaffinity="0"/>
        <geom class="look" type="box" size="${TAIL / 2 + 0.004} .008 .005" pos="${-TAIL / 2} .075 0" mass=".01" material="brass"/>
        <geom class="look" type="cylinder" size=".007 .045" pos="0 .042 0" euler="90 0 0" mass=".01" material="brass"/>
        <site name="tail" pos="${-TAIL} .075 0"/>
      </body>
      <site name="pulley" pos="${PULLEY.x} ${PULLEY.y} ${PULLEY.z}"/><site name="anchor" pos="${ANCHOR.x} ${ANCHOR.y} ${ANCHOR.z}"/>
      ${ORDER.map((good, i) => `<body name="ball${i}" pos="${TUBE} 0 ${0.68 + 0.07 * i}"><joint type="free" damping=".00017"/><geom type="sphere" size="${RADIUS}" mass=".08" conaffinity="3" rgba="${good ? '.12 .68 .39 1' : '.85 .12 .27 1'}"/>${good ? '' : `<geom class="look" type="cylinder" size="${RADIUS + 0.001} .006" mass="0" material="graphite"/>`}</body>`).join('')}
    </worldbody>
    <tendon><spatial name="wire" rgba="0 0 0 0" width=".001"><site site="tail"/><site site="pulley"/><site site="anchor"/></spatial></tendon>
    <actuator><position name="wire" tendon="wire" kp="6000" kv="30" forcerange="-80 0" ctrllimited="false"/></actuator>`),
  start({ sim, controls, viz, hud, tell, fail, sfx }) {
    const { current } = controls;
    const wire = sim.actuator('wire'), tendon = sim.tendon('wire'), tail = sim.site('tail'), door = sim.joint('door');
    const balls = ORDER.map((good, i) => ({ good, body: sim.body(`ball${i}`), spot: v(TUBE, 0, 0.68 + 0.07 * i), state: 'waiting' as 'waiting' | 'rolling' | 'done' }));
    const full = tendon.length;
    const face = viz.face(sim.body('keeper'), v(0, -0.057, 0), 0.045);
    const rods = [new Rod(0.006, 0xffffff, 0.2), new Rod(0.006, 0xffffff, 0.2)];
    for (const rod of rods) viz.add(rod.object);
    const warmth = hud.plot({ label: 'Wire', unit: '°C', min: 0, max: 180, seconds: 8, lines: [{ label: 'Temperature', color: 'danger' }], goal: [WARM[1], 150] });
    const length = hud.gauge({ label: 'Shorter by', unit: 'mm', min: 0, max: 50, color: 'signal' });
    const degrees = viz.label('', 'danger'), degreesAt = v(0.28, 0.07, 1.06);
    let temperature = ROOM, shrunk = 0, turn = 0, wait = 1.2, right = 0, open = false, burnt = false, hottest = ROOM, off = 0, lag = 0;

    return {
      temperature: () => temperature,
      ball: (i: number) => balls[i],
      step(dt) {
        temperature += ((current.value ? POWER : 0) - (temperature - ROOM) / COOLING) * dt;
        // Warming shrinks the crystal at one temperature, cooling lets it grow back at a lower one.
        const warming = Math.min(1, Math.max(0, (temperature - WARM[0]) / (WARM[1] - WARM[0])));
        const cooling = Math.min(1, Math.max(0, (temperature - COLD[1]) / (COLD[0] - COLD[1])));
        shrunk = Math.min(cooling, Math.max(warming, shrunk));
        wire.ctrl = full * (1 - SHRINK * shrunk) + (shrunk === 0 ? 0.004 : 0);
        warmth.push(temperature);
        off = current.value ? 0 : off + dt;
        if (!burnt) hottest = Math.max(hottest, temperature);
        if (temperature > HOTTEST && !burnt) {
          burnt = true;
          viz.puff(tail.pos, undefined, { count: 8 });
          fail('Overheated: the wire forgot its shape. Use short bursts.');
        }
        if (open !== door.pos > 0.5) {
          open = !open;
          if (!open) lag = off;
          sfx('tap');
        }

        wait -= dt;
        if (wait <= 0 && turn < balls.length) {
          balls[turn++].state = 'rolling';
          wait = EVERY;
          sfx('pop', 0.5);
        }
        for (let i = 0; i < balls.length; i++) {
          const ball = balls[i];
          if (ball.state === 'waiting') {
            const z = 0.68 + 0.07 * (i - turn);
            ball.spot.z += Math.max(-0.5 * dt, Math.min(0, z - ball.spot.z));
            ball.body.place(ball.spot);
          } else if (ball.state === 'rolling' && ball.body.pos.z < 0.13) {
            ball.state = 'done';
            const inGreen = ball.body.pos.x < 0.25;
            if (inGreen === ball.good) {
              right++;
              sfx('ding');
              viz.pop(ball.good ? 'Yes!' : 'Bye!', ball.body.pos, 'goal');
              if (right === 1) tell('Now close it again: a red one is coming.');
            } else fail(ball.good ? 'A green ball rolled past: the wire was not hot in time.' : 'A red ball fell in: the wire was still too hot. Switch off earlier.');
          }
        }
      },
      progress: () => right / ORDER.length,
      live(n) {
        n.T = temperature;
        n.T_room = ROOM;
        n.tau = COOLING;
        n.c = (temperature - ROOM) / COOLING;
        n.on = current.value ? 1 : 0;
        n.hottest = hottest;
        n.open = lag;
      },
      frame() {
        const color = heat((temperature - ROOM) / (HOTTEST - ROOM)), glow = Math.max(0, (temperature - 60) / 110);
        rods[0].set(tail.pos, PULLEY);
        rods[1].set(PULLEY, ANCHOR);
        for (const rod of rods) {
          rod.object.material.color.setHex(color);
          rod.object.material.emissive.setHex(color);
          rod.object.material.emissiveIntensity = glow;
        }
        length.set((full - tendon.length) * 1000);
        degrees.at(degreesAt).number(temperature, '°C');
        face.mood = temperature > 145 ? 'dizzy' : temperature > 125 ? 'worried' : right > 2 ? 'happy' : 'calm';
      },
    };
  },
  *solution(s) {
    s.say('Heat before the ball arrives: the wire needs a moment.');
    for (let i = 0; i < ORDER.length; i++) {
      const ball = s.run.ball(i);
      yield s.until(() => ball.state === 'rolling');
      if (ball.good) {
        yield s.until(() => ball.body.pos.x > -0.5);
        yield s.hold('current', () => s.run.temperature() > 104);
        s.say('Off again at once: it stays hot for a while.');
      } else s.say('Red: keep the wire cold and the door shut.');
      yield s.until(() => ball.state === 'done');
    }
  },
});
