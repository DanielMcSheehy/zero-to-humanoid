import { bench, defineChallenge, QUANTITY, v } from '@kit';

const TOP = 1.2; // height of the beam
const SHORT = 0.55, LONG = 1; // rope lengths in metres
const PUSH = 2.4, PUFF = 0.2; // newtons, seconds
const BELL = 45; // degrees: how far the robot must swing to kick a bell
const BELLS = ['low', 'high'] as const;
const DEG = 180 / Math.PI;

/** Where the feet arrive when ropes of this length lean over by BELL degrees. */
function bell(name: string, rope: number): string {
  const ahead = 0.294, below = rope - 0.03, sin = Math.sin(BELL / DEG), cos = Math.cos(BELL / DEG);
  const x = ahead * cos + below * sin, drop = below * cos - ahead * sin;
  return `
    <body name="${name}" pos="${x} 0 ${TOP}">
      <joint axis="0 -1 0" damping=".0004"/>
      <geom type="capsule" size=".004" fromto="0 0 0 0 0 ${-drop}" mass=".005" material="steel"/>
      <geom name="${name}" class="solid" type="sphere" size=".05" pos="0 0 ${-drop}" mass=".03" material="brass"/>
      <geom type="cylinder" size=".064 .01" pos="0 0 ${-drop - 0.035}" mass=".01" material="brass"/>
      <geom type="sphere" size=".017" pos="0 0 ${-drop - 0.055}" mass=".005" material="graphite"/>
      <site name="${name}" pos="0 0 ${-drop}"/>
    </body>`;
}

export default defineChallenge({
  hook: 'Your thruster is weak. The bells hang high.',
  goal: 'Swing high enough to kick both bells.',
  why: 'Every robot arm has a rhythm of its own. Motors that push in that rhythm can shake it apart.',
  hints: ['The blue arrow shows which way the robot moves.', 'Puff while it swings to the right. Wait while it swings back.', 'One puff per swing, just as it passes the lowest point.'],
  camera: { from: [0, -2.8, 1], look: [0, 0, 0.67] },
  mat: { size: [2.3, 1] },

  controls: {
    puff: { type: 'tap', label: 'Puff', key: 'Space' },
  },

  mjcf: bench(`
    <default>
      <geom contype="0" conaffinity="0"/>
      <default class="solid"><geom contype="1" conaffinity="1"/></default>
      <default class="leg"><geom type="capsule" size=".016" material="steel"/></default>
      <default class="limb"><geom type="capsule" size=".017" mass=".05" material="steel"/></default>
    </default>
    <worldbody>
      <geom type="capsule" size=".02" fromto="-1 0 ${TOP} 1.1 0 ${TOP}" material="shell"/>
      <geom class="leg" fromto="-1 0 ${TOP} -1 -.35 0"/><geom class="leg" fromto="-1 0 ${TOP} -1 .35 0"/>
      <geom class="leg" fromto="1.1 0 ${TOP} 1.1 -.35 0"/><geom class="leg" fromto="1.1 0 ${TOP} 1.1 .35 0"/>
      ${bell(BELLS[0], SHORT)}
      ${bell(BELLS[1], LONG)}

      <body name="winch" pos="0 0 ${TOP}">
        <joint name="swing" axis="0 -1 0" damping=".03"/>
        <geom type="cylinder" size=".04 .14" euler="90 0 0" mass=".1" material="graphite"/>
        <site name="top_l" pos="-.04 -.13 0"/><site name="top_r" pos="-.04 .13 0"/>
        <body name="robot" pos="0 0 ${-SHORT}">
          <joint name="rope" type="slide" axis="0 0 -1"/>
          <site name="seat_l" pos="-.04 -.13 0"/><site name="seat_r" pos="-.04 .13 0"/>
          <geom type="box" size=".1 .145 .013" mass=".2" material="wood"/>
          <geom type="box" size=".06 .07 .07" pos="0 0 .085" mass=".9" material="shell"/>
          <geom type="box" size=".072 .07 .058" pos=".035 0 .225" mass=".3" material="sky"/>
          <geom class="limb" fromto="0 -.08 .125 -.04 -.13 .2"/><geom class="limb" fromto="0 .08 .125 -.04 .13 .2"/>
          <geom class="limb" fromto=".05 -.045 .035 .2 -.045 .03"/><geom class="limb" fromto=".05 .045 .035 .2 .045 .03"/>
          <geom class="solid" type="box" size=".022 .078 .038" pos=".222 0 .03" mass=".05" material="rubber"/>
          <geom type="cylinder" size=".038 .045" pos="-.1 0 .1" euler="0 90 0" mass=".22" material="player"/>
          <geom type="cylinder" size=".026 .014" pos="-.155 0 .1" euler="0 90 0" mass=".05" material="graphite"/>
          <site name="nozzle" pos="-.17 0 .1"/>
        </body>
      </body>
    </worldbody>
    <tendon>
      <spatial width=".004" material="graphite"><site site="top_l"/><site site="seat_l"/></spatial>
      <spatial width=".004" material="graphite"><site site="top_r"/><site site="seat_r"/></spatial>
    </tendon>
    <actuator><position name="winch" joint="rope" kp="20000" dampratio="1"/></actuator>`),

  start({ sim, controls, viz, hud, tell, sfx }) {
    const swing = sim.joint('swing'), winch = sim.actuator('winch');
    const robot = sim.body('robot'), nozzle = sim.site('nozzle');
    const bells = BELLS.map((name) => sim.body(name)), marks = BELLS.map((name) => sim.site(name));

    const face = viz.face(robot, v(0.04, -0.072, 0.225), 0.056);
    const zone = viz.zone('ball', v(0.1, 0, 0), marks[0].pos);
    const speed = viz.arrow('velocity', { scale: 0.22 }), thrust = viz.arrow('force', { scale: 0.1 });
    const plot = hud.plot({ label: 'Swing', unit: '°', min: -60, max: 60, seconds: 8, lines: [{ label: 'Angle', color: 'signal' }], goal: [BELL, 60] });

    const ahead = v(0, 0, 0), up = v(0, 0, 0), force = v(0, 0, 0), jet = v(0, 0, 0), at = v(0, 0, 0);
    let rung = 0, left = 0, work = 0, against = 0, height = 0, before = 0;
    let puffs = 0, helped = 0, best = 0; // puffs so far, how many added energy, and the most that one gave (J)

    return {
      rung: () => rung,

      step(dt) {
        // The robot's own directions: they turn with the swing, and so does the thruster.
        ahead.set(Math.cos(swing.pos), 0, Math.sin(swing.pos));
        up.set(-ahead.z, 0, ahead.x);
        if (controls.puff.value && left <= 0) {
          left = PUFF;
          work = 0;
          sfx('whoosh', 0.5);
          viz.puff(nozzle.pos, jet.copy(ahead).negate(), { count: 14, size: 0.035, spread: 0.3 });
        }
        if (left > 0) {
          robot.push(force.copy(ahead).multiplyScalar(PUSH), nozzle.pos);
          work += force.dot(nozzle.vel) * dt;
          left -= dt;
          if (left <= 0) {
            best = Math.max(best, work);
            puffs++;
            if (work > 0) helped++;
            plot.mark(work < 0 ? 'danger' : 'goal');
            viz.pop(`${work < 0 ? '−' : '+'}${Math.abs(work).toFixed(2)} J`, at.copy(robot.pos).addScaledVector(up, 0.45), work < 0 ? 'danger' : 'goal');
            face.mood = work < 0 ? 'dizzy' : 'happy';
            if (work < 0 && against++ % 4 === 0) tell('Against the motion: that puff took energy away.');
          }
        }

        const slack = rung > 0 ? LONG - SHORT : 0;
        winch.ctrl = Math.min(slack, winch.ctrl + 0.3 * dt);
        if (swing.vel * before < 0 && winch.ctrl === slack) {
          height = Math.abs(swing.pos) * DEG;
          if (rung < 2) face.mood = 'calm';
        }
        before = swing.vel;
        plot.push(swing.pos * DEG);

        if (rung < 2 && sim.touching(robot, bells[rung])) {
          viz.pop('Ding!', at.copy(marks[rung].pos).setZ(TOP + 0.06), 'goal');
          viz.tint(BELLS[rung], QUANTITY.goal, 0.3);
          sfx('ding');
          rung++;
          height = 0;
          if (rung === 1) tell('Longer ropes, slower swing. Find the new rhythm.');
          else face.mood = 'happy';
        }
      },

      progress: () => (rung + Math.min(0.99, height / BELL)) / 2,

      live(n) {
        n.E = work; // of this puff, or of the last one
        n.F = PUSH;
        n.s = work / PUSH; // how far the thruster moved its own way during the puff
        n.puffs = puffs + Number(left > 0);
        n.helped = helped + Number(left > 0 && work > 0);
        n.best = Math.max(best, work);
      },

      frame() {
        at.copy(robot.pos).addScaledVector(up, -0.06).y = -0.16;
        speed.set(at, robot.vel);
        thrust.visible = left > 0;
        at.copy(nozzle.pos).y = -0.16;
        if (left > 0) thrust.set(at, force);
        zone.visible = rung < 2;
        if (rung < 2) zone.pos.copy(marks[rung].pos);
      },
    };
  },

  *solution(s) {
    const swing = s.sim.joint('swing');
    s.say('Puff only while it swings to the right.');
    while (s.run.rung() < 2) {
      yield s.until(() => swing.vel >= 0 && Math.abs(swing.pos) < 0.1);
      if (s.run.rung() === 1) s.say('Longer ropes: slower rhythm.');
      yield s.tap('puff');
      yield s.wait(0.5);
    }
  },
});
