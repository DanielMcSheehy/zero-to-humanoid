import { Mesh, MeshStandardMaterial, SphereGeometry, Vector3 } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';

const TURN = 1.6; // s for one turn of the robot, and between two balls
const TICKS = 16; // ticks the chip counts for one turn: the fork must tick 10 times a second
const NEEDED = 3; // forks in a row
const LOOK = 2, RUN = 3; // turns of the test, and turns with a ball
const NOTCH = 8; // degrees between two marks around the robot
const MOST = 4; // turns of the screw, up or down
const FORK = -0.42, ROBOT = 0.2; // x of the clock and of the robot
const PIVOT = 0.12, GOLD = 0.185; // height of the tines' roots; gold above the roots at 0 mm
const TABLE = 0.1, REACH = 0.23, CUP = 0.17, RING = 0.042; // height of the round table; the cup: distance from the axis, height, radius
const DROP = 0.56, FALL = Math.sqrt((2 * (DROP - CUP - 0.02)) / 9.81);
const SWING = 0.1; // rad, how far the tines swing
const DEGREES = 360 / TICKS;

/** kg m2 of a tine around its root without its gold, kg of the gold, m where the gold sits in the middle of its screw. */
const TINE = 0.001567, WEIGHT = 0.15, MIDDLE = 0.02;
const inertia = (up: number) => TINE + WEIGHT * (GOLD + up) ** 2;
/** How high the gold sits after `n` turns of its screw: every turn makes the fork so much slower that the cup loses one mark per turn. */
const height = (n: number) => Math.sqrt((inertia(MIDDLE) * Math.exp((2 * n * NOTCH) / 360) - TINE) / WEIGHT) - GOLD;
/** Stiffness of a tine, in N m/rad, that makes the fork exact with its gold at `n`. */
const exact = (n: number) => inertia(height(n)) * ((Math.PI * TICKS) / TURN) ** 2;

const around = (angle: number, r: number) => `${ROBOT + r * Math.sin((angle * Math.PI) / 180)} ${-r * Math.cos((angle * Math.PI) / 180)}`;
const tine = (name: string, side: number) => `
  <body name="${name}" pos="${FORK + side * 0.05} 0 ${PIVOT}" gravcomp="1">
    <joint name="${name}" axis="0 1 0" stiffness="${exact(0)}" damping=".002"/>
    <geom type="box" size=".014 .02 .15" pos="0 0 .15" mass=".05" material="glass"/>
    <geom type="box" size=".015 .008 .14" pos="0 0 .145" mass="0.001" material="sky"/>
    <body name="${name}_gold" pos="0 0 ${GOLD}" gravcomp="1">
      <joint name="${name}_gold" type="slide" axis="0 0 1" range="-.005 .05" limited="true"/>
      <geom type="box" size=".022 .028 .016" mass="${WEIGHT}" material="player"/>
    </body>
  </body>`;

export default defineChallenge({
  hook: 'This robot is blind. It only counts the ticks of its clock.',
  goal: `Watch two test turns, trim the fork, catch ${RUN} balls. ${NEEDED} forks in a row.`,
  why: 'A robot runs on one beat. A quartz clock is off by under a minute a month, a plain RC clock by minutes a day.',
  hints: [
    'The cup runs ahead: the fork is too fast. Gold further up makes it slower.',
    'The error adds up: 2 is twice as far off as 1. What counts is the error of a single turn.',
    'One turn of the screw takes away one mark per turn. Count the marks from green to dot 1.',
  ],
  simplified: 'A real crystal swings 32,768 times a second, 6,500 times faster than this one. Makers trim its gold with a laser, not a screw.',
  camera: { from: [0, -1.5, 0.98], look: [-0.01, 0, 0.23] },
  mat: { size: [1.24, 0.86] },
  controls: {
    gold: { type: 'slider', label: 'Gold up', min: -MOST, max: MOST, value: 0, step: 1, unit: 'turns', keys: ['ArrowDown', 'ArrowUp'] },
    go: { type: 'tap', label: 'Drop the balls', key: 'Space' },
  },
  mjcf: bench(`
    <default><geom contype="0" conaffinity="0"/>
      <default class="solid"><geom contype="1" conaffinity="1" friction=".6" solref=".006 1"/></default>
    </default>
    <worldbody>
      <geom type="box" size=".1 .06 .035" pos="${FORK} 0 .035" material="graphite"/>
      <geom type="box" size=".066 .022 .025" pos="${FORK} 0 .095" material="glass"/>
      ${tine('left', -1)}${tine('right', 1)}
      <geom class="solid" type="cylinder" size=".34 ${TABLE / 2}" pos="${ROBOT} 0 ${TABLE / 2}" material="shell"/>
      ${Array.from({ length: 360 / NOTCH }, (_, i) => `<geom type="box" size="${i ? 0.003 : 0.006} ${i ? 0.017 : 0.024} .001" pos="${around(i * NOTCH, i ? 0.31 : 0.306)} ${TABLE + 0.001}" euler="0 0 ${i * NOTCH}" material="${i ? 'graphite' : 'goal'}"/>`).join('')}
      <body name="robot" pos="${ROBOT} 0 ${TABLE}">
        <joint name="turn" axis="0 0 1" armature=".02"/>
        <geom type="cylinder" size=".06 .015" pos="0 0 .015" mass=".3" material="graphite"/>
        <geom type="box" size=".06 .055 .05" pos="0 0 .08" mass=".2" material="sky"/>
        <geom type="capsule" size=".01" fromto="0 -.04 .03 0 ${-REACH + RING + 0.005} .025" mass=".03" material="steel"/>
        <body name="cup" pos="0 ${-REACH} ${CUP - TABLE - 0.05}">
          <geom class="solid" type="cylinder" size="${RING + 0.006} .005" mass=".02" material="mint"/>
          ${Array.from({ length: 12 }, (_, i) => `<geom class="solid" type="box" size=".0125 .003 .028"
            pos="${(RING + 0.003) * Math.sin(i * Math.PI / 6)} ${-(RING + 0.003) * Math.cos(i * Math.PI / 6)} .03" euler="0 0 ${i * 30}" mass=".002" material="mint"/>`).join('')}
        </body>
      </body>
      <geom type="cylinder" size=".03 .05" pos="${ROBOT} ${-REACH} ${DROP + 0.075}" material="steel"/>
      <geom type="capsule" size=".01" fromto="${ROBOT} ${-REACH} ${DROP + 0.1} ${ROBOT} .37 ${DROP + 0.1}" material="steel"/>
      <geom type="capsule" size=".01" fromto="${ROBOT} .37 ${DROP + 0.1} ${ROBOT} .37 0" material="steel"/>
      <body name="ball" pos="${ROBOT} ${-REACH} ${DROP}"><freejoint/>
        <geom class="solid" type="sphere" size=".018" mass=".02" condim="4" friction=".6 .01 .002" material="rose"/></body>
    </worldbody>
    <equality><joint joint1="left" joint2="right" polycoef="0 -1 0 0 0" solref=".004 1"/></equality>
    <actuator>
      <position name="left_gold" joint="left_gold" kp="900" dampratio="1"/>
      <position name="right_gold" joint="right_gold" kp="900" dampratio="1"/>
      <position name="turn" joint="turn" kp="700" dampratio="1"/>
    </actuator>`),

  start({ sim, controls, viz, hud, rng, tell, sfx }) {
    const fork = sim.joint('left'), other = sim.joint('right'), robot = sim.body('robot'), cup = sim.body('cup'), ball = sim.body('ball');
    const servo = sim.actuator('turn'), golds = [sim.actuator('left_gold'), sim.actuator('right_gold')];
    const face = viz.face(robot, v(0, -0.057, 0.085), 0.045);
    const plot = hud.plot({ label: 'Cup ahead of the green line', unit: '°', min: -72, max: 72, seconds: 9, lines: [{ label: 'Drift', color: 'signal' }], goal: [-9, 9] });
    const state = viz.label('', 'goal'), nest = v(ROBOT, -REACH, DROP), above = v(ROBOT, -REACH, CUP + 0.12), top = v(ROBOT, 0, 0.27);
    /** Where the cup was after each test turn. */
    const marks = Array.from({ length: LOOK }, (_, i) => ({ label: viz.label(String(i + 1), 'signal'), peg: viz.add(new Mesh(new SphereGeometry(0.013, 16, 12), new MeshStandardMaterial({ color: QUANTITY.signal, roughness: 0.4 }))), at: new Vector3(), set: false }));
    fork.pos = SWING * 0.8;
    other.pos = -SWING * 0.8;
    for (const name of ['left_gold', 'right_gold']) sim.joint(name).pos = height(controls.gold.value);
    let count = 0, half = TURN / TICKS, last = -half / 2, // the fork starts at the end of a swing, half a tick before the middle
      before = fork.pos, ticks = 0, base = 0, began = 0;
    let phase: 'test' | 'set' | 'run' | 'over' = 'test', turned = 0, caught = 0, good = 0, extra = 0, drift = 0, rate = 0, shownDrift = 0, shownTurn = 0, was = 0, target = 0;
    const height0 = Array.from({ length: 2 * MOST + 1 }, (_, i) => height(i - MOST));
    const begin = (p: 'test' | 'run') => {
      phase = p;
      base = ticks;
      began = sim.time;
      turned = 0;
      drift = 0;
      face.mood = 'calm';
    };
    /** Another fork, always wrong for the screw as it stands now. */
    const fresh = () => {
      const now = controls.gold.value;
      let n = now;
      while (Math.abs(n - now) < 2 || Math.abs(n - now) > MOST) n = rng.int(2 * MOST + 1) - MOST;
      extra = exact(n) - exact(0);
      for (const mark of marks) mark.set = false;
      servo.ctrl = target = 0;
      begin('test');
    };
    const end = (p: 'set' | 'over') => { phase = p; began = sim.time; };
    fresh();
    return {
      good: () => good,
      ready: () => phase === 'set' && sim.time - began > 0.5,
      /** Marks that the cup ran ahead in the first test turn. */
      first: () => Math.round(rate * TURN / NOTCH),
      step(dt) {
        const { time } = sim;
        const setting = phase === 'set' && good < NEEDED;
        controls.gold.enabled = setting;
        controls.go.enabled = setting;
        for (const g of golds) g.ctrl = height0[controls.gold.value + MOST];
        // The oscillator circuit feels the swing and pushes along with it, softly, up to a set size. `extra`: each fork is cut a little stiffer or softer.
        const push = 0.012 * (1 - 4 * (fork.pos / SWING) ** 2);
        fork.push(push * fork.vel - extra * fork.pos);
        other.push(push * other.vel - extra * other.pos);
        if (fork.pos * before < 0) {
          half = Math.min(0.13, Math.max(0.08, time - last));
          last = time;
          count++;
          sfx('tap', 0.08);
        }
        before = fork.pos;
        ticks = count + Math.min(1, (time - last) / half);

        const since = time - began, moving = phase === 'test' || phase === 'run';
        if (moving) {
          drift = (ticks - base - (since / TURN) * TICKS) * DEGREES;
          shownDrift = drift;
          shownTurn = since / TURN;
          target = ((ticks - base) / TICKS) * 2 * Math.PI;
          servo.ctrl = target + 0.045 * Math.min(1, since / 0.2); // the servo trails a little
        } else {
          // Back to the green line, on the shortest way.
          const home = 2 * Math.PI * Math.round(target / (2 * Math.PI));
          servo.ctrl += Math.max(-1.6 * dt, Math.min(1.6 * dt, home - servo.ctrl));
        }
        plot.push(moving ? drift : 0);

        const beat = since % TURN;
        if (phase !== 'run') {
          if (phase !== 'over') ball.place(nest);
        } else if (beat > 0.6 && beat < TURN - FALL) ball.place(nest);

        if (phase === 'test' && since >= (turned + 1) * TURN) {
          const mark = marks[turned++], angle = (drift * Math.PI) / 180;
          mark.peg.position.set(ROBOT + 0.285 * Math.sin(angle), -0.285 * Math.cos(angle), TABLE + 0.008);
          mark.at.set(ROBOT + 0.4 * Math.sin(angle), -0.4 * Math.cos(angle), TABLE - 0.03);
          mark.set = true;
          rate = drift / since;
          was = rate * TURN / 360;
          sfx('pop', 0.6);
          if (turned === LOOK) end('set');
        } else if (phase === 'set' && setting && controls.go.value) {
          target = servo.ctrl = 0;
          sim.joint('turn').pos -= 2 * Math.PI * Math.round(sim.joint('turn').pos / (2 * Math.PI));
          begin('run');
        } else if (phase === 'run' && since > (turned + 1) * TURN + 0.25) {
          turned++;
          if (ball.pos.distanceTo(cup.pos) < 0.05) {
            caught++;
            sfx('pop');
            viz.pop(`${caught}!`, above, 'goal');
            if (turned === RUN) {
              good++;
              face.mood = 'happy';
              sfx('ding');
              end('over');
            }
          } else {
            sfx('thud');
            plot.mark('danger');
            viz.pop(drift > 0 ? 'Too early' : 'Too late', above, 'danger');
            tell(`After ${turned} ${turned === 1 ? 'turn' : 'turns'} the cup was ${Math.abs(drift).toFixed(0)}° ${drift > 0 ? 'ahead' : 'behind'}. Here is another fork.`);
            face.mood = 'dizzy';
            good = 0;
            end('over');
          }
        } else if (phase === 'over' && since > 1.4 && good < NEEDED) {
          caught = 0;
          sim.joint('turn').pos -= 2 * Math.PI * Math.round(sim.joint('turn').pos / (2 * Math.PI));
          fresh();
        }
      },
      live(n) {
        n.a = Math.max(0.01, shownTurn * 2 * Math.PI);
        n.e = (shownDrift * Math.PI) / 180;
        n.r = n.e / n.a;
        n.was = was;
      },
      progress: () => (good + (good < NEEDED ? 0.25 * caught : 0)) / NEEDED,
      frame() {
        for (const mark of marks) {
          mark.label.visible = mark.peg.visible = mark.set;
          mark.label.at(mark.at);
        }
        state.text = phase === 'test' ? 'Test turns' : phase === 'set' ? 'Trim the fork' : `${caught} of ${RUN}`;
        state.at(top);
      },
    };
  },

  *solution(s) {
    const captions = ['The cup drifts by the same step in every turn. Only the step of one turn counts.', 'Dot 2 is twice as far: the error adds up. So count to dot 1.', 'No error in one turn, and none adds up.'];
    while (s.run.good() < NEEDED) {
      s.say(captions[s.run.good()]);
      yield s.until(() => s.run.ready() || s.run.good() === NEEDED);
      if (s.run.good() === NEEDED) return;
      yield s.wait(0.6);
      yield s.set('gold', s.controls.gold.value + s.run.first(), 0.6);
      yield s.wait(0.6);
      yield s.tap('go');
      yield s.until(() => !s.run.ready());
    }
  },
});
