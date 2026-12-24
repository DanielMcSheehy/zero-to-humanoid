import { Mesh, MeshBasicMaterial, RingGeometry } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { quadruped, RobotFace } from '../../kits/legged/index.ts';
import { HOME, PairGait } from './l7a-legs-gait.ts';

const DISCS = [0.5, -0.5, 0.5] as const; // x of the places to stay in, one after the other
const START = -0.5, RADIUS = 0.2, EDGE = 1.05;
const BEAT = 0.31; // s on two feet: long enough to tip
const GOOSE = 3; // kg
const SEAT = { x: 0.21, z: 0.115 } as const; // above the front or the rear hips
const FLIGHT = 1.5, SETTLES = 1.2; // s in the air, and s until it stops flapping
const SLEW = 0.2; // m/s: how fast the feet follow the slider
const BALANCED = 0.015; // m that the weight may be away from the ring
const DOWN = 1.1; // s on the floor after a fall

const wing = (side: number) => `
  <body name="wing_${side}" pos="-.01 ${side * 0.04} .025">
    <joint name="wing_${side}" axis="${side} 0 0" range="-80 60" damping=".002" armature=".0002"/>
    <geom type="ellipsoid" size=".05 .07 .008" pos="-.01 ${side * 0.06} 0" mass=".03" material="steel" contype="0" conaffinity="0"/>
  </body>`;
const BIRD = `
  <body name="goose" pos="0 -6 1"><freejoint/>
    <geom type="ellipsoid" size=".085 .052 .046" mass="${GOOSE - 0.16}" material="shell" contype="0" conaffinity="0"/>
    <geom type="capsule" size=".015" fromto=".06 0 .02 .085 0 .12" mass=".05" material="shell" contype="0" conaffinity="0"/>
    <geom type="sphere" size=".024" pos=".09 0 .13" mass=".04" material="shell" contype="0" conaffinity="0"/>
    <geom type="ellipsoid" size=".022 .009 .008" pos=".12 0 .127" mass=".01" material="brass" contype="0" conaffinity="0"/>
    <geom type="sphere" size=".005" pos=".098 -.021 .137" mass=".001" material="graphite" contype="0" conaffinity="0"/>
    ${wing(1)}${wing(-1)}
  </body>`;

const PARTNER = { none: 0, front_right: 1, rear_left: 2, rear_right: 3 } as const;
const WRONG = ['', 'Both front feet up: nothing holds the nose, and it dives.', 'Both left feet up: nothing holds that side, and it rolls over.', 'The weight was too far from the ring, and the feet could not catch up.'] as const;

/** The robot swings two legs at a time. The player says which two, and then steers with the weight: the dog runs after it. */
export default defineChallenge({
  hook: 'With two feet in the air, which two should stay down?',
  goal: 'Shift the body to trot into the green disc, and stay there. Mind the goose!',
  why: 'A trotting robot stays where its weight is above the lines between its feet, so it shifts its body under a load.',
  hints: ['Front left with rear right: the line between the other two feet runs below the body.', 'The checkered ball is the weight. The dog runs to the side where the ball leaves the ring.', 'To stay, bring the ball onto the ring. With a goose, that is not the middle of the slider.'],
  simplified: 'The dog feels how heavy the goose is, but not where it sits. You see that, and shift the body.',
  camera: { from: [0.05, -2.5, 1.15], look: [0, 0, 0.18] },
  mat: { size: [2.3, 1] },
  controls: {
    shift: { type: 'slider', label: 'Shift body', min: -10, max: 10, value: 0, step: 0.5, unit: 'cm', keys: ['ArrowLeft', 'ArrowRight'] },
    partner: { type: 'choice', label: 'Front left lifts with', options: { none: 'None', rear_left: 'Rear left', front_right: 'Front right', rear_right: 'Rear right' }, value: 'none' },
  },
  mjcf: bench(`${quadruped({ x: START })}
    <worldbody>${BIRD}</worldbody>
    <equality><weld name="sits" body1="torso" body2="goose" active="false" solref=".01 1"/></equality>
    <actuator>${[1, -1].map((side) => `<position name="wing_${side}" joint="wing_${side}" kp=".3" dampratio="1"/>`).join('')}</actuator>`),
  start({ sim, controls, viz, hud, rng, tell, sfx, hold }) {
    const robot = new PairGait(sim), { feet, com } = robot, goose = sim.body('goose'), grip = sim.equality('sits');
    const wings = [sim.actuator('wing_1'), sim.actuator('wing_-1')], rootX = sim.model.jnt_qposadr[sim.model.body_jntadr[robot.trunk.id]];
    const face = new RobotFace(viz, robot), marker = viz.com(0.035);
    const disc = viz.zone('disc', v(RADIUS, 0, 0.02), v(DISCS[0], 0, 0.02));
    const good = viz.line('goal', { width: 0.009 }), bad = viz.line('danger', { width: 0.009 });
    // Both diagonals cross here, so this is where the weight must be.
    const paint = new MeshBasicMaterial({ color: QUANTITY.goal, transparent: true, depthTest: false });
    const ring = viz.add(new Mesh(new RingGeometry(0.03, 0.042, 40), paint));
    ring.renderOrder = 6;
    const plot = hud.plot({ label: 'Weight ahead of the ring', unit: 'cm', min: -10, max: 10, lines: [{ label: 'Weight', color: 'signal' }], goal: [-100 * BALANCED, 100 * BALANCED], seconds: 6 });
    const a = v(0, 0, 0), b = v(0, 0, 0), whole = v(0, 0, 0), first = rng.next() < 0.5 ? -1 : 1, stays = hold(2, { again: true });
    let turn = 0, seen = 0, wait = 0, down = 0, bird: 'away' | 'flies' | 'sits' = 'away', from = 0, end = 0, t = 0, lift = 0, ahead = 0, inside = 0, failed = 0, sum = 0, samples = 0;
    robot.beat = BEAT;

    /** Where the goose sits: 1 in front, -1 behind. */
    const seat = (side: number, out: typeof a) => out.set(side * SEAT.x, 0, SEAT.z).applyQuaternion(robot.trunk.quat).add(robot.trunk.pos);
    const send = (to: number) => {
      from = bird === 'sits' ? end : 0;
      end = to;
      bird = 'flies';
      t = lift = 0;
      grip.active = false;
      sfx('whoosh', 0.5);
    };
    /** After a fall the dog stands on its last disc again. */
    const again = () => {
      robot.reset();
      sim.data.qpos[rootX] = turn === 0 ? START : DISCS[turn - 1];
      sim.forward();
      robot.shift = down = 0;
      seen = robot.steps;
      grip.active = false;
      bird = 'away';
      if (turn > 0) send(turn === 1 ? first : -first);
      wait = turn > 0 ? FLIGHT : 0.6;
    };
    /** How far the line between the standing feet runs from the weight, as the gait plans it. Four feet need no line. */
    const offLine = () => (robot.mode !== 'walk' ? 0 : robot.partner === 3 ? (Math.abs(ahead) * HOME.y) / Math.hypot(HOME.x, HOME.y) : robot.partner === 1 ? HOME.x : HOME.y);

    return {
      robot,
      turn: () => turn,
      /** Metres that the weight is ahead of the ring. */
      ahead: () => ahead,
      target: () => DISCS[Math.min(turn, DISCS.length - 1)],
      step(dt) {
        const partner = PARTNER[controls.partner.value];
        if (partner !== failed) failed = 0;
        if (partner !== 0 && (robot.pair === 1 || robot.mode === 'stand')) robot.partner = partner;
        wait = Math.max(0, wait - dt);
        robot.trots = partner !== 0 && failed === 0 && wait === 0;
        // The body moves one way when the feet step to the other.
        robot.shift += Math.max(-SLEW * dt, Math.min(SLEW * dt, -controls.shift.value / 100 - robot.shift));
        robot.step();
        if (robot.steps !== seen) {
          seen = robot.steps;
          sfx('tap', 0.4);
        }

        t += dt;
        if (bird === 'away') goose.place(a.set(0, -6, 1));
        else if (bird === 'flies') {
          const k = Math.min(1, t / FLIGHT), left = 1 - k;
          seat(end, a);
          if (from !== 0) a.lerp(seat(from, b), left);
          else a.add(b.set(end * 0.5 * left, 0.25 * left, 0.5 * left * left + 0.1 * left));
          if (from !== 0) a.z += 0.9 * k * left;
          goose.place(a);
          if (k === 1) {
            grip.active = true;
            bird = 'sits';
            t = 0;
            sfx('pop');
            viz.pop(`${GOOSE} kg`, goose.pos, 'signal');
          }
        } else {
          // It still flaps when it lands, so its weight comes little by little.
          lift = Math.max(0, 1 - t / SETTLES);
          goose.push(a.set(0, 0, lift * GOOSE * 9.81));
        }
        wings[0].ctrl = wings[1].ctrl = bird === 'flies' || lift > 0 ? 0.7 * Math.sin(26 * t) : -1.25;

        robot.load = bird === 'sits' ? GOOSE * (1 - lift) : 0;
        whole.copy(com).lerp(goose.pos, robot.load / (robot.mass + robot.load));
        ahead = whole.x - com.x - robot.shift;
        plot.push(100 * ahead);
        if (turn === DISCS.length) return;
        if (down > 0) {
          down -= dt;
          if (down <= 0) again();
          return;
        }
        if (robot.fallen || Math.abs(com.x) > EDGE) {
          down = DOWN;
          inside = 0;
          stays(false);
          sfx('thud');
          tell(robot.fallen ? WRONG[robot.partner] : `Off the mat: the weight stayed ${ahead > 0 ? 'ahead of' : 'behind'} the ring for too long.`);
          if (robot.fallen && robot.partner !== 3) failed = robot.partner;
          return;
        }
        if (bird === 'sits' && lift === 0) {
          sum += offLine();
          samples++;
        }
        inside = stays(Math.abs(com.x - DISCS[turn]) < RADIUS && bird !== 'flies');
        disc.fill = inside;
        if (inside < 1) return;
        inside = 0;
        sfx('ding');
        if (++turn === DISCS.length) {
          viz.pop('Well balanced!', robot.head.pos, 'goal');
          return;
        }
        disc.fill = 0;
        disc.pos.x = DISCS[turn];
        send(turn === 1 ? first : -first);
        tell(turn === 1 ? 'A goose! Bring it to the left disc.' : 'It moves to the other end. Now to the right disc.');
      },
      progress: () => (turn + inside * 0.9) / DISCS.length,
      live(n) {
        n.W = (robot.mass + robot.load) * 9.81;
        n.d = offLine();
        n.T = n.W * n.d;
        n.ahead = 100 * ahead;
        n.moved = (GOOSE * SEAT.x) / (robot.mass + GOOSE);
        n.mean = samples > 0 ? sum / samples : 0;
        n.pair = robot.mode === 'walk' ? robot.partner : 0;
      },
      frame() {
        const balanced = Math.abs(ahead) < BALANCED;
        face.update();
        if (turn === DISCS.length) face.face.mood = 'happy';
        marker.set(whole, 0, balanced);
        ring.position.set(whole.x - ahead, com.y, 0.006);
        paint.color.setHex(balanced ? QUANTITY.goal : QUANTITY.danger);
        good.hide();
        bad.hide();
        let n = 0;
        for (let i = 0; i < 4; i++) if (!feet[i].swing) (n++ ? b : a).copy(feet[i].pos).setZ(0.008);
        if (n === 2) (robot.partner === 3 && balanced ? good : bad).set(a, b);
      },
    };
  },
  *solution(s) {
    s.say('Diagonal feet: their line runs below the body.');
    yield s.set('partner', 'rear_right');
    yield s.wait(0.8);
    const { run } = s;
    let said = '';
    const say = (text: string) => {
      if (text !== said) s.say(text);
      said = text;
    };
    while (run.turn() < 3) {
      // How far the weight should be ahead: a little on the way, nothing in the disc.
      const way = run.target() - run.robot.com.x - 0.5 * run.robot.comVel.x, lead = Math.max(-4.5, Math.min(4.5, 22 * way));
      say(Math.abs(way) > 0.2 ? 'The dog runs after its weight.' : 'Weight back on the ring: it stays.');
      const shift = s.controls.shift.value + lead - 100 * run.ahead();
      yield s.set('shift', Math.max(-10, Math.min(10, Math.round(shift * 2) / 2)), 0.25);
    }
  },
});
