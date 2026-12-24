import { Mesh, MeshBasicMaterial, PlaneGeometry, RingGeometry } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { BalanceView, PlanarBiped, planarBiped, RobotFace } from '../../kits/legged/index.ts';

const START = -0.85;
const DISCS = [[0.6, 0.85], [-0.45, -0.15]] as const; // x between which the places to stop lie: another one in every try
const R = 0.2;
const EDGE = 1.35; // half length of the mat
const STEP = 0.4; // seconds of one step of the kit's flat walker
const FASTEST = 0.78; // m/s that its legs can still catch
const EVEN = 0.5; // cm: closer than this, the foot is on the ring

/** The player only says where each foot lands, measured from the point that would stop the fall. */
export default defineChallenge({
  hook: 'Walking is falling, and catching yourself with every step.',
  goal: 'Walk to the right disc and stand there, then come back to the left one.',
  why: 'A humanoid steers its speed with footholds: a step short of the catch point keeps it falling forward.',
  hints: ['Land a little short of the big ring: the body falls on, and the robot walks.', 'The small ring is where a foot would stop the fall now. It runs off until the foot lands.', 'About 5 cm short to go right, 0 cm to stop, 3 cm too far (-3) to go back.'],
  simplified: 'Rails keep this flat robot from falling sideways, and it knows its own position and speed exactly.',
  camera: { from: [0, -3.1, 1.2], look: [0, 0, 0.42] },
  mat: { size: [2 * EDGE, 1] },
  controls: {
    short: { type: 'slider', label: 'Land short of ring', min: -8, max: 12, value: 0, step: 0.5, unit: 'cm', keys: ['ArrowLeft', 'ArrowRight'] },
  },
  mjcf: bench(planarBiped({ x: START })),
  start({ sim, controls, viz, hud, rng, fail, tell, sfx, hold }) {
    const robot = new PlanarBiped(sim), { feet, capture, command, footholdError } = robot, places = DISCS.map(([from, to]) => rng.range(from, to));
    const balance = new BalanceView(viz, robot, { support: false }), face = new RobotFace(viz, robot);
    const discs = places.map((x) => viz.zone('disc', v(R, 0, 0.03), v(x, 0, 0.03)));
    const print = viz.add(new Mesh(new PlaneGeometry(0.17, 0.09), new MeshBasicMaterial({ color: QUANTITY.player, transparent: true, opacity: 0.9, depthWrite: false })));
    // Where the small ring will be when the foot lands: the player's offset is measured from here.
    const ring = viz.add(new Mesh(new RingGeometry(0.05, 0.064, 40), new MeshBasicMaterial({ color: QUANTITY.signal, transparent: true, depthTest: false })));
    ring.renderOrder = 6;
    const plot = hud.plot({ label: 'Catch ring ahead of the foot', unit: 'cm', min: -30, max: 40, lines: [{ label: 'Ring', color: 'signal' }], seconds: 5 });
    // Seen from the foot, the ring runs away as e^(omega t). To repeat a step, it must start this much ahead of it.
    const gain = (Math.exp(Math.sqrt(9.81 / robot.com.z) * STEP) - 1) / STEP;
    const still = hold(1), height = robot.com.z;
    let turn = 0, on = 0, stance = 0, landed = 0, off = 0, there = 0, back = 0, over = false;
    discs[1].visible = false;

    return {
      robot, places,
      turn: () => turn,
      step() {
        const short = Math.abs(controls.short.value) <= EVEN ? 0 : controls.short.value / 100;
        const speed = Math.max(-FASTEST / 2, Math.min(FASTEST, short * gain));
        command.forward = speed;
        footholdError.forward = speed / gain - short; // beyond what its legs can catch, the foot really lands wrong
        robot.step();
        off = short;
        stance = feet[0].swing ? 1 : feet[1].swing ? 0 : stance;
        plot.push((capture.x - feet[stance].pos.x) * 100);
        if (robot.steps !== landed) {
          landed = robot.steps;
          if (turn === 0 && short > 0) there = short;
          if (turn === 1 && short < 0) back = short;
          sfx('tap', 0.3);
        }
        if (over || turn === DISCS.length) return;
        if (robot.fallen) {
          over = true;
          fail(short > 0 ? 'Too far short of the ring: the next foot came too late for this fall.' : 'Too far past the ring: the foot pushed the robot over backwards.');
        } else if (Math.abs(robot.com.x) > EDGE - 0.08) {
          over = true;
          fail('Off the mat. Land on the ring (0 cm) to stop in time.');
        }
        on = still(robot.mode === 'stand' && short === 0 && Math.abs(robot.com.x - places[turn]) < R);
        discs[turn].fill = on;
        if (on < 1) return;
        still(false);
        sfx('ding');
        viz.pop('Caught!', robot.head.pos, 'goal');
        if (++turn === DISCS.length) return;
        discs[turn].visible = true;
        tell('Now back to the left disc.');
      },
      progress: () => (turn + (turn < DISCS.length ? on * 0.99 : 0)) / DISCS.length,
      live(n) {
        n.g = 9.81;
        n.h = height;
        n.v = robot.comVel.x;
        n.d = n.v * Math.sqrt(height / 9.81);
        n.off = 100 * off;
        n.there = 100 * there;
        n.back = 100 * back;
      },
      frame() {
        balance.update();
        face.update();
        if (turn === DISCS.length) face.face.mood = 'happy';
        const foot = feet[1 - stance];
        print.visible = robot.mode === 'walk';
        ring.visible = print.visible;
        if (!print.visible) return;
        print.position.set(foot.target.x, foot.target.y, 0.004);
        ring.position.set(foot.target.x + off, foot.target.y, 0.006);
      },
    };
  },
  *solution(s) {
    const { robot, places } = s.run;
    s.say('Land short of the ring: the body falls on, so it walks.');
    yield s.set('short', 5, 0.6);
    yield s.until(() => robot.com.x > places[0] - 0.42);
    s.say('Land on the ring: the fall is over.');
    yield s.set('short', 0, 0.3);
    yield s.until(() => robot.mode === 'stand');
    if (robot.com.x < places[0] - 0.15) {
      yield s.set('short', 2, 0.1);
      yield s.wait(0.6);
      yield s.set('short', 0, 0.1);
    }
    yield s.until(() => s.run.turn() === 1);
    s.say('Land past the ring: the body falls back.');
    yield s.set('short', -3, 0.6);
    yield s.until(() => robot.com.x < places[1] + 0.25);
    s.say('And on the ring again.');
    yield s.set('short', 0, 0.3);
    yield s.wait(4);
  },
});
