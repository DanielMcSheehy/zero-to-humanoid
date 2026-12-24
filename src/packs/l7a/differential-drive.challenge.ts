import { bench, defineChallenge, v } from '@kit';
import { Dots, driveGraph, SHOW, wheel, yawOf } from './l7a-wheels-parts.ts';

const R = 0.03, TRACK = 0.16, HULL = 0.095; // metres: wheel radius, distance between the wheels, robot radius
const LEG = v(-0.5, -0.02, 0), RING = 0.24; // the table leg and the dust around it
const LOW = LEG.y - RING, TURN = 0.33, HIGH = 0.2; // the corridor goes right along LOW, up at TURN, right along HIGH
const DOCK = v(0.78, HIGH, 0.03), GAP = 0.125; // half the width of the corridor
const MOUTH = 0.05;
/** Crumbs: a ring around the table leg, then a line through the corridor. */
const CRUMBS = [
  ...Array.from({ length: 14 }, (_, i) => [LEG.x + RING * Math.sin((2 * Math.PI * (i + 1)) / 15), LEG.y - RING * Math.cos((2 * Math.PI * (i + 1)) / 15)] as const),
  [0.12, LOW], [0.22, LOW], [TURN, LOW], [TURN, LOW + 0.12], [TURN, HIGH - 0.12], [TURN, HIGH], [0.45, HIGH], [0.57, HIGH],
] as const;
const wall = (x0: number, y0: number, x1: number, y1: number) =>
  `<geom type="box" size="${(x1 - x0) / 2} ${(y1 - y0) / 2} .025" pos="${(x0 + x1) / 2} ${(y0 + y1) / 2} .025" material="wood"/>`;

export default defineChallenge({
  hook: 'It has two wheels and no steering wheel. So how does it turn?',
  goal: 'Vacuum up every crumb, then park on the green dock.',
  why: 'Two motors do both jobs, driving and steering. That is why robot vacuums and most warehouse robots work this way.',
  simplified: 'Crumbs disappear when the robot drives over them. There is no airflow.',
  hints: ['The slower wheel is on the inside of the curve. The blue dots show where it will go.', 'Around the table leg: left wheel at half the speed of the right one.', 'In a tight corner run the wheels in opposite directions. It turns on the spot.'],
  camera: { from: [0.05, -1.5, 1.6], look: [0.05, 0.02, 0] },
  mat: { size: [2, 1.1] },
  controls: {
    left: { type: 'slider', label: 'Left wheel', min: -0.3, max: 0.3, value: 0.3, step: 0.01, unit: 'm/s', keys: ['KeyA', 'KeyQ'] },
    right: { type: 'slider', label: 'Right wheel', min: -0.3, max: 0.3, value: 0.2, step: 0.01, unit: 'm/s', keys: ['KeyD', 'KeyE'] },
    go: { type: 'hold', label: 'Go', key: 'Space' },
  },
  mjcf: bench(`${SHOW}
    <worldbody>
      <geom name="leg" type="cylinder" size=".045 .025" pos="${LEG.x} ${LEG.y} .025" material="wood"/>
      ${wall(0.02, LOW - GAP - 0.02, TURN + GAP + 0.02, LOW - GAP)}
      ${wall(TURN + GAP, LOW - GAP, TURN + GAP + 0.02, HIGH - GAP)}
      ${wall(TURN + GAP, HIGH - GAP - 0.02, 0.93, HIGH - GAP)}
      ${wall(0.02, LOW + GAP, TURN - GAP, LOW + GAP + 0.02)}
      ${wall(TURN - GAP - 0.02, LOW + GAP, TURN - GAP, HIGH + GAP)}
      ${wall(TURN - GAP - 0.02, HIGH + GAP, 0.93, HIGH + GAP + 0.02)}
      ${wall(0.91, HIGH - GAP, 0.93, HIGH + GAP)}
      <body name="robot" pos="${LEG.x} ${LOW} ${R}"><freejoint/>
        <geom name="hull" type="cylinder" size="${HULL} .018" pos="0 0 .008" mass=".8" friction=".08 .005 .0001" priority="1" material="shell"/>
        <geom class="show" type="cylinder" size=".06 .004" pos="0 0 .029" material="mint"/>
        <geom class="show" type="cylinder" size=".018 .012" pos="0 0 .04" material="graphite"/>
        <geom class="show" type="box" size=".012 .05 .012" pos=".078 0 .01" material="sky"/>
        ${[-1, 1].map((s) => `<geom type="sphere" size=".01" pos="${s * 0.06} 0 -.0195" mass=".01" condim="1" priority="1" material="steel"/>`).join('')}
        <body name="head" pos=".04 0 .04" euler="0 0 90"/>
        ${wheel('left', `0 ${TRACK / 2} 0`, R, 0.009)}${wheel('right', `0 ${-TRACK / 2} 0`, R, 0.009)}
      </body>
    </worldbody>
    <actuator>
      <velocity name="left" joint="left" kv=".05" forcerange="-.12 .12"/>
      <velocity name="right" joint="right" kv=".05" forcerange="-.12 .12"/>
    </actuator>`),

  start({ sim, controls, viz, hud, ros, sfx, tell, fail, hold }) {
    const robot = sim.body('robot'), hull = sim.geom('hull'), floor = sim.geom('floor');
    const joints = [sim.joint('left'), sim.joint('right')], motors = [sim.actuator('left'), sim.actuator('right')];
    const graph = driveGraph(ros, robot.pos);

    const dust = new Dots(CRUMBS.length, 0x7a5230, 0.017);
    viz.add(dust.mesh);
    CRUMBS.forEach(([x, y], i) => dust.set(i, x, y, 0.006));
    const path = new Dots(22, 'velocity', 0.007);
    viz.add(path.mesh);
    const face = viz.face(sim.body('head'), v(0, -0.02, 0.012), 0.032);
    const speeds = [viz.arrow('velocity', { scale: 0.45, width: 0.008 }), viz.arrow('velocity', { scale: 0.45, width: 0.008 })];
    const arm = viz.line('signal', { width: 0.003 }), pivot = viz.label('Turning point', 'signal');
    const dock = viz.zone('box', v(0.1, 0.1, 0.03), DOCK), parked = hold(0.6);
    const count = hud.gauge({ label: 'Crumbs left', min: 0, max: CRUMBS.length, digits: 0, color: 'signal' });
    const there = CRUMBS.map(() => true), at = v(0, 0, 0), arrow = v(0, 0, 0);
    let left = CRUMBS.length, held = 0, bumped = 0, told = false, wayL = 0, wayR = 0;

    return {
      left: () => left,
      yaw: () => yawOf(robot.quat),
      step(dt) {
        const go = controls.go.value, l = go ? controls.left.value : 0, r = go ? controls.right.value : 0;
        graph.wish.linear.x = (l + r) / 2;
        graph.wish.angular.z = (r - l) / TRACK;
        const wish = graph.heard();
        if (wish) {
          motors[0].ctrl = (wish.linear.x - (wish.angular.z * TRACK) / 2) / R;
          motors[1].ctrl = (wish.linear.x + (wish.angular.z * TRACK) / 2) / R;
        }
        const rolledL = joints[0].vel * R, rolledR = joints[1].vel * R;
        graph.count((rolledL + rolledR) / 2, 0, (rolledR - rolledL) / TRACK, dt);

        if (held < 1) {
          wayL += rolledL * dt;
          wayR += rolledR * dt;
        }

        const { x, y } = robot.pos;
        for (let i = 0; i < CRUMBS.length; i++) {
          if (!there[i] || Math.hypot(CRUMBS[i][0] - x, CRUMBS[i][1] - y) > MOUTH) continue;
          there[i] = false;
          dust.set(i, 0, 0, -1, 0);
          sfx('pop', 0.35);
          if (--left === 0) tell('All clean. Now the dock.');
        }
        bumped -= dt;
        if (bumped < 0 && sim.touching(hull) && !sim.touching(hull, floor)) {
          bumped = 1.5;
          sfx('thud', 0.4);
        }
        if (Math.abs(x) > 1.05 || Math.abs(y) > 0.65) fail('It drove off the floor. It always curves towards the slower wheel.');
        const home = dock.contains(robot.pos);
        if (home && left > 0 && !told) {
          told = true;
          tell(`Not yet: ${left} crumbs left.`);
        }
        held = parked(home && left === 0);
      },
      progress: () => (held === 1 ? 1 : 0.9 * (1 - left / CRUMBS.length) + 0.09 * held),
      live(n) {
        n.v_l = controls.left.value;
        n.v_r = controls.right.value;
        n.b = TRACK;
        n.w = (n.v_r - n.v_l) / TRACK;
        n.straight = Math.abs(n.w) < 1e-3 ? 1 : 0;
        n.away = n.straight ? 0 : (n.v_l + n.v_r) / 2 / n.w;
        n.left = wayL;
        n.right = wayR;
      },
      frame() {
        const p = robot.pos, yaw = yawOf(robot.quat), cos = Math.cos(yaw), sin = Math.sin(yaw);
        const l = controls.left.value, r = controls.right.value, ahead = (l + r) / 2, turn = (r - l) / TRACK;
        for (let i = 0; i < 22; i++) {
          const t = (i + 1) * 0.1, a = turn * t;
          const forward = Math.abs(turn) < 1e-3 ? ahead * t : (ahead / turn) * Math.sin(a), side = Math.abs(turn) < 1e-3 ? 0 : (ahead / turn) * (1 - Math.cos(a));
          path.set(i, p.x + forward * cos - side * sin, p.y + forward * sin + side * cos, 0.004, Math.abs(a) > 6.1 ? 0 : 1);
        }
        for (let i = 0; i < 2; i++) {
          const side = i ? -TRACK / 2 - 0.03 : TRACK / 2 + 0.03, speed = i ? r : l;
          speeds[i].set(at.set(p.x - side * sin, p.y + side * cos, 0.05), arrow.set(speed * cos, speed * sin, 0));
        }
        const away = Math.abs(turn) < 1e-3 ? Infinity : ahead / turn;
        arm.visible = pivot.visible = Math.abs(away) < 0.6;
        if (arm.visible) {
          at.set(p.x, p.y, 0.075);
          arrow.set(p.x - away * sin, p.y + away * cos, 0.075);
          arm.set(at, arrow);
          pivot.at(arrow.setY(arrow.y - 0.1), -0.07);
        }
        count.set(left);
        dock.fill = held;
        face.mood = held > 0 ? 'happy' : bumped > 0.8 ? 'dizzy' : 'calm';
      },
    };
  },

  *solution(s) {
    const robot = s.sim.body('robot'), { run } = s;
    const wheels = (l: number, r: number) => s.all(s.set('left', l, 0.3), s.set('right', r, 0.3));
    s.say('The left wheel at half speed: it circles to the left.');
    yield wheels(0.15, 0.3);
    yield s.hold('go', () => robot.pos.y > 0);
    yield s.hold('go', () => run.left() <= 8 && run.yaw() > -0.06);
    s.say('Same speed on both sides: straight on.');
    yield wheels(0.25, 0.25);
    yield s.hold('go', () => robot.pos.x > TURN - 0.01);
    s.say('No room for a curve. Opposite wheels turn it on the spot.');
    yield wheels(-0.12, 0.12);
    yield s.hold('go', () => run.yaw() > Math.PI / 2 - 0.05);
    yield wheels(0.25, 0.25);
    yield s.hold('go', () => robot.pos.y > HIGH - 0.01);
    s.say('And the other way round.');
    yield wheels(0.12, -0.12);
    yield s.hold('go', () => run.yaw() < 0.05);
    yield wheels(0.25, 0.25);
    yield s.hold('go', () => robot.pos.x > DOCK.x - 0.01);
    yield s.wait(1);
  },
});
