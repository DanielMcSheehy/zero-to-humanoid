import { CylinderGeometry, Mesh, MeshStandardMaterial } from 'three';
import { bench, defineChallenge, heat, QUANTITY, v } from '@kit';

const TURN = 2; // s for one turn of the robot, and between two balls
const TICKS = 16; // ticks the chip counts for one turn: the fork must tick 8 times a second
const NEEDED = 6; // balls in a row
const FORK = -0.52, RC = -0.13, ROBOT = 0.36; // x of the two clocks and of the robot
const PIVOT = 0.12, GOLD = 0.185; // height of the tines' roots; gold above the roots at 0 mm
const REACH = 0.19, CUP = 0.17, RING = 0.042; // the cup: distance from the axis, height, radius
const DROP = 0.56, FALL = Math.sqrt((2 * (DROP - CUP - 0.02)) / 9.81);
const SWING = 0.1; // rad, how far the tines swing
const DEGREES = 360 / TICKS;

const tine = (name: string, side: number) => `
  <body name="${name}" pos="${FORK + side * 0.05} 0 ${PIVOT}" gravcomp="1">
    <joint name="${name}" axis="0 1 0" stiffness="4.93" damping=".002"/>
    <geom type="box" size=".014 .02 .15" pos="0 0 .15" mass=".05" material="glass"/>
    <geom type="box" size=".015 .008 .14" pos="0 0 .145" mass="0.001" material="sky"/>
    <body name="${name}_gold" pos="0 0 ${GOLD}" gravcomp="1">
      <joint name="${name}_gold" type="slide" axis="0 0 1" range="0 .04" limited="true"/>
      <geom type="box" size=".022 .028 .016" mass=".15" material="player"/>
    </body>
  </body>`;

export default defineChallenge({
  hook: 'This robot is blind. It only counts the ticks of its clock.',
  goal: `Give it a clock so exact that it catches ${NEEDED} balls in a row.`,
  why: 'A robot runs on one beat. A quartz clock is off by under a minute a month, a plain RC clock by minutes a day.',
  hints: [
    'The RC clock slows down as it warms up. Quartz does not care.',
    'Cup too early: the fork is too fast. Slide the gold up to slow it down.',
    'Quartz with the gold at about 19 mm. Then do not touch it.',
  ],
  simplified: 'A real watch crystal swings 32,768 times a second. This fork is slowed down 8,000 times. The RC clock is a formula.',
  camera: { from: [0, -1.8, 0.88], look: [-0.04, 0, 0.27] },
  mat: { size: [1.5, 0.95] },
  controls: {
    clock: { type: 'choice', label: 'Clock', options: { rc: 'RC circuit', quartz: 'Quartz' }, value: 'rc' },
    gold: { type: 'slider', label: 'Gold height', min: 0, max: 30, value: 8, step: 0.5, unit: 'mm', keys: ['ArrowDown', 'ArrowUp'] },
  },
  mjcf: bench(`
    <default><geom contype="0" conaffinity="0"/>
      <default class="solid"><geom contype="1" conaffinity="1" friction=".6" solref=".006 1"/></default>
    </default>
    <worldbody>
      <geom type="box" size=".1 .06 .035" pos="${FORK} 0 .035" material="graphite"/>
      <geom type="box" size=".066 .022 .025" pos="${FORK} 0 .095" material="glass"/>
      ${tine('left', -1)}${tine('right', 1)}
      <geom type="box" size=".08 .06 .035" pos="${RC} 0 .035" material="graphite"/>
      <geom name="hot" type="box" size=".05 .012 .012" pos="${RC} -.062 .035" material="stone"/>
      <geom type="cylinder" size=".045 .075" pos="${RC} 0 .145" material="glass"/>
      <geom type="cylinder" size=".047 .005" pos="${RC} 0 .222" material="steel"/>
      <geom type="cylinder" size=".07 .02" pos="${ROBOT} 0 .02" material="graphite"/>
      <body name="robot" pos="${ROBOT} 0 .04">
        <joint name="turn" axis="0 0 1" armature=".02"/>
        <geom type="cylinder" size=".05 .05" pos="0 0 .05" mass=".3" material="shell"/>
        <geom type="box" size=".055 .05 .045" pos="0 0 .15" mass=".2" material="sky"/>
        <geom type="capsule" size=".01" fromto="0 -.04 .09 0 ${-REACH + RING + 0.005} ${CUP - 0.055}" mass=".03" material="steel"/>
        <body name="cup" pos="0 ${-REACH} ${CUP - 0.09}">
          <geom class="solid" type="cylinder" size="${RING + 0.006} .005" mass=".02" material="mint"/>
          ${Array.from({ length: 12 }, (_, i) => `<geom class="solid" type="box" size=".0125 .003 .028"
            pos="${(RING + 0.003) * Math.sin(i * Math.PI / 6)} ${-(RING + 0.003) * Math.cos(i * Math.PI / 6)} .03" euler="0 0 ${i * 30}" mass=".002" material="mint"/>`).join('')}
        </body>
      </body>
      <geom type="cylinder" size=".03 .05" pos="${ROBOT} ${-REACH} ${DROP + 0.075}" material="steel"/>
      <geom type="capsule" size=".01" fromto="${ROBOT} ${-REACH} ${DROP + 0.1} ${ROBOT} .22 ${DROP + 0.1}" material="steel"/>
      <geom type="capsule" size=".01" fromto="${ROBOT} .22 ${DROP + 0.1} ${ROBOT} .22 0" material="steel"/>
      <body name="ball" pos="${ROBOT} ${-REACH} ${DROP}"><freejoint/>
        <geom class="solid" type="sphere" size=".018" mass=".02" condim="4" friction=".6 .01 .002" material="rose"/></body>
    </worldbody>
    <equality><joint joint1="left" joint2="right" polycoef="0 -1 0 0 0" solref=".004 1"/></equality>
    <actuator>
      <position name="left_gold" joint="left_gold" kp="900" dampratio="1"/>
      <position name="right_gold" joint="right_gold" kp="900" dampratio="1"/>
      <position name="turn" joint="turn" kp="700" dampratio="1"/>
    </actuator>`),

  start({ sim, controls, viz, hud, tell, sfx }) {
    const fork = sim.joint('left'), other = sim.joint('right'), robot = sim.body('robot'), cup = sim.body('cup'), ball = sim.body('ball');
    const servo = sim.actuator('turn'), golds = [sim.actuator('left_gold'), sim.actuator('right_gold')];
    const face = viz.face(robot, v(0, -0.052, 0.155), 0.045);
    const charge = viz.add(new Mesh(new CylinderGeometry(0.04, 0.04, 1, 24).rotateX(Math.PI / 2),
      new MeshStandardMaterial({ color: QUANTITY.electric, roughness: 0.4 })));
    const plot = hud.plot({ label: 'Cup ahead of the ball', unit: '°', min: -45, max: 45, seconds: 12, lines: [{ label: 'Drift', color: 'signal' }], goal: [-9, 9] });
    const score = viz.label('', 'goal'), active = viz.label('', 'electric'), nest = v(ROBOT, -REACH, DROP), spot = viz.zone('disc', v(RING, 0, 0.004), v(ROBOT, -REACH, CUP + 0.02));
    const above = v(ROBOT, -REACH, CUP + 0.12), rcTop = v(RC, 0, 0.29), forkTop = v(FORK, 0, 0.5);
    fork.pos = SWING * 0.8;
    other.pos = -SWING * 0.8;
    // `ticks` is what the chip has counted, `offset` what it added when it was told the time.
    let count = 0, last = 0, half = TURN / TICKS, before = fork.pos, rc = 0, ticks = 0, offset = 0, aim = 0;
    let used: string = controls.clock.value, trim: number = controls.gold.value, streak = 0, judged = true, drift = 0, warm = 0, since = 0; // `since`: when the robot was last told the time
    for (const g of golds) g.ctrl = trim / 1000;
    const sync = () => {
      aim = (sim.time / TURN) * TICKS - ticks;
      since = sim.time;
    };
    return {
      drift: () => drift,
      streak: () => streak,
      step(dt) {
        const { time } = sim, quartz = controls.clock.value === 'quartz';
        controls.gold.enabled = quartz;
        for (let i = 0; i < 2; i++) golds[i].ctrl = controls.gold.value / 1000;
        // The oscillator circuit feels the swing and pushes along with it, softly, up to a set size.
        const push = 0.012 * (1 - 4 * (fork.pos / SWING) ** 2);
        fork.push(push * fork.vel);
        other.push(push * other.vel);
        if (fork.pos * before < 0) {
          half = Math.min(0.2, Math.max(0.08, time - last));
          last = time;
          count++;
          if (quartz) sfx('tap', 0.12);
        }
        before = fork.pos;
        warm = 1 - Math.exp(-time / 10);
        rc += (1 - 0.035 - 0.05 * warm) * (TICKS / TURN) * dt;
        ticks = quartz ? count + Math.min(1, (time - last) / half) : rc;

        if (controls.clock.value !== used || controls.gold.value !== trim) {
          if (controls.clock.value !== used) offset += (used === 'quartz' ? count : rc) - ticks;
          used = controls.clock.value;
          trim = controls.gold.value;
          streak = 0;
          sync();
        }
        offset += Math.max(-10 * dt, Math.min(10 * dt, aim - offset));
        const now = (time / TURN) * TICKS;
        drift = (ticks + aim - now) * DEGREES;
        servo.ctrl = ((ticks + offset) / TICKS) * 2 * Math.PI + 0.036; // the servo trails a little
        plot.push(drift);

        const beat = time % TURN;
        if (beat > 1.2 && beat < TURN - FALL) {
          ball.place(nest);
          judged = false;
        } else if (!judged && time > TURN && beat > 0.25 && beat < 1) {
          judged = true;
          const caught = ball.pos.distanceTo(cup.pos) < 0.05;
          if (caught) {
            if (streak < NEEDED) streak++;
            sfx('pop');
            viz.pop(`${streak}!`, above, 'goal');
          } else {
            sfx('thud');
            plot.mark('danger');
            viz.pop(drift > 0 ? 'Too early' : 'Too late', above, 'danger');
            tell(drift > 0 ? 'The clock runs fast: every turn the cup comes a bit earlier.' : 'The clock runs slow: every turn the cup comes a bit later.');
            streak = 0;
            sync();
          }
          face.mood = caught ? 'happy' : 'dizzy';
        }
      },
      live(n) {
        n.a = Math.max(0.01, ((sim.time - since) / TURN) * 2 * Math.PI);
        n.e = (drift * Math.PI) / 180;
        n.r = n.e / n.a;
        n.gold = trim;
      },
      progress: () => streak / NEEDED,
      frame() {
        const full = 1 - Math.exp(-2.2 * (rc % 1)), quartz = used === 'quartz';
        charge.scale.z = Math.max(0.001, 0.15 * full);
        charge.position.set(RC, 0, 0.071 + charge.scale.z / 2);
        viz.tint('hot', heat(warm), 0.3);
        active.text = quartz ? 'Quartz' : 'RC clock';
        active.at(quartz ? forkTop : rcTop);
        score.text = `${streak} of ${NEEDED}`;
        score.at(nest, 0.17);
        spot.fill = streak / NEEDED;
      },
    };
  },

  *solution(s) {
    s.say('The RC clock warms up and slows down. The cup comes late.');
    yield s.wait(4.6);
    s.say('Quartz is steady, but this fork is still too fast.');
    yield s.set('clock', 'quartz');
    yield s.wait(4);
    s.say('Gold higher on the tips: a slower swing.');
    yield s.set('gold', 19, 1);
    s.say('Now every tick is right, and no error adds up.');
    yield s.until(() => s.run.streak() === NEEDED, 20);
  },
});
