import { bench, defineChallenge, v } from '@kit';
import { SHOW, towards, wheel, wrap, yawOf } from './l7a-wheels-parts.ts';

const N = 10, LINK = 0.085, R = 0.022, HALF = 0.032; // links, metres: length, wheel radius, middle to wheel
const DELAY = 0.36; // seconds until a joint copies the one in front of it
const BEND = 48, SWING = 220; // degrees that the head turns at full stick, degrees per second
const EVEN = 1.2; // how much the head gives way to a body that curls to one side: a press that is a little too long must not turn the snake round
const HEAD = -0.28; // x of the head at the start
const LANE = 0.12, MOUTH = 0.24, END = 0.78, WIDE = 0.1; // the dead end: how far beside the start, where it begins and ends, half its width
const FEEL = 4; // steps between two looks at the forces: only the arrows use them
const HOME = v(0.06, 0, 0.03), NEAR = 0.15; // the green spot in front of it, and how close is close enough
const BITE = 0.058; // from the middle of the head to the ball in its mouth
const DEG = 180 / Math.PI;

const link = (i: number): string => i === N ? '' : `<body name="link${i}" pos="${i ? -LINK : HEAD} 0 ${i ? 0 : R}">
  ${i ? `<joint name="bend${i}" axis="0 0 1" pos="${LINK / 2} 0 0" range="-60 60" damping=".01" armature=".0005"/>` : '<joint name="x" type="slide" axis="1 0 0"/><joint name="y" type="slide" axis="0 1 0"/><joint name="z" type="slide" axis="0 0 1"/><joint name="yaw" axis="0 0 1"/>'}
  <geom name="link${i}" class="show" type="box" size="${LINK * 0.36} .017 .013" pos="0 0 .008" mass=".12" material="${i ? (i % 2 ? 'mint' : 'sky') : 'shell'}"/>
  <geom class="skin" type="sphere" size=".036" mass=".001" rgba="0 0 0 0"/>
  <geom class="show" type="cylinder" size=".013 .012" pos="${LINK / 2} 0 .004" material="graphite"/>
  <body name="turn${i}"><joint name="turn${i}" axis="0 0 1" damping=".002" armature=".0002"/><geom class="show" type="cylinder" size=".012 .004" pos="0 0 -.008" mass=".01" material="steel"/>
    ${[1, -1].map((s) => wheel(`w${i}_${s}`, `0 ${s * HALF} 0`, R, 0.004, 'conaffinity="0" priority="1"')).join('')}</body>
  ${i ? '' : `<body name="face" pos="0 0 .03"><geom class="show" type="box" size=".034 .032 .016" material="shell"/></body>`}
  ${link(i + 1)}</body>`;

/** The dead end: two walls that open like a funnel, and a back wall. */
const walls = (y: number) => {
  const wall = (x0: number, y0: number, x1: number, y1: number) => `<geom class="wall" type="box" size="${Math.hypot(x1 - x0, y1 - y0) / 2} .012 .03" pos="${(x0 + x1) / 2} ${(y0 + y1) / 2} .03" euler="0 0 ${Math.atan2(y1 - y0, x1 - x0) * DEG}" material="stone"/>`;
  return [1, -1].map((s) => wall(MOUTH, y + s * WIDE, END, y + s * WIDE) + wall(MOUTH - 0.13, y + s * (WIDE + 0.13), MOUTH, y + s * WIDE)).join('') + wall(END, y - WIDE, END, y + WIDE);
};

export default defineChallenge({
  hook: 'No legs, and nothing drives it. Yet this snake can crawl.',
  goal: 'Fetch both balls from the dead end, and bring them back to the green spot.',
  why: 'Snake robots crawl into pipes and rubble. What grips one way and glides the other turns a wave into a way, in or out.',
  hints: ['Swing the head left and right. Each joint copies the one before it, a moment later.', 'Swing longer to the side where you want to go. Then again to both sides.', 'No room to turn round? Turn the wheels across: the same wave now pushes it backwards.'],
  camera: { from: [0.05, -1.35, 1.35], look: [0.05, -0.04, 0] },
  mat: { size: [2.2, 1.2] },
  controls: {
    left: { type: 'hold', label: 'Head left', key: 'ArrowLeft' },
    right: { type: 'hold', label: 'Head right', key: 'ArrowRight' },
    wheels: { type: 'choice', label: 'Belly', options: { along: 'Wheels along', across: 'Wheels across' }, value: 'along' },
  },
  mjcf: (_, rng) => {
    const lane = LANE * rng.pick([1, -1]);
    return bench(`${SHOW}<default><default class="skin"><geom contype="2" conaffinity="0" friction=".1 .005 .0001"/></default><default class="wall"><geom contype="0" conaffinity="2" friction=".1 .005 .0001"/></default></default>
  <worldbody>${link(0)}${walls(lane)}
    ${[0, 1].map((i) => `<body name="ball${i}" pos="${END - 0.11 + 0.06 * i} ${lane} .024"><freejoint/><geom type="sphere" size=".024" mass=".01" conaffinity="0" material="rose"/></body>`).join('')}
  </worldbody>
  <equality>${[0, 1].map((i) => `<weld name="bite${i}" body1="link0" body2="ball${i}" active="false" solref=".03 1"/>`).join('')}</equality>
  <actuator>${Array.from({ length: N - 1 }, (_x, i) => `<position name="bend${i + 1}" joint="bend${i + 1}" kp="3" kv=".12" forcerange="-1.5 1.5"/>`).join('')}
    ${Array.from({ length: N }, (_x, i) => `<position name="turn${i}" joint="turn${i}" kp="1" kv=".03" forcerange="-.4 .4"/>`).join('')}</actuator>`, { memory: '8M' });
  },
  start({ sim, controls, viz, hud, tell, sfx }) {
    const balls = [0, 1].map((i) => ({ body: sim.body(`ball${i}`), bite: sim.equality(`bite${i}`) })), lane = balls[0].body.pos.y, turns = Array.from({ length: N }, (_, i) => sim.actuator(`turn${i}`));
    const root = (['x', 'y', 'yaw'] as const).map((name) => sim.joint(name)), bends = Array.from({ length: N - 1 }, (_, i) => sim.joint(`bend${i + 1}`));
    const joints = Array.from({ length: N - 1 }, (_, i) => sim.actuator(`bend${i + 1}`));
    const links = Array.from({ length: N }, (_, i) => ({ body: sim.body(`link${i}`), fx: 0, fy: 0, nx: 0, ny: 0, arrow: viz.arrow('force', { scale: 0.05, width: 0.007 }) }));
    const { ngeom } = sim.rawModel, floor = sim.geom('floor').id;
    const owner = Array.from({ length: ngeom }, (_, g) => links.findIndex((_l, i) => links[i].body.owns(g) && (i === N - 1 || !links[i + 1].body.owns(g))));
    const face = viz.face(sim.body('face'), v(0, -0.034, 0), 0.03), top = links[0].body;
    const zone = viz.zone('disc', v(NEAR, 0, 0.03), v(HOME.x, lane, HOME.z));
    const trail = viz.trail('velocity', { beads: 90, every: 0.1, size: 0.006 });
    const pace = hud.gauge({ label: 'Middle of the body', unit: 'cm/s', min: 0, max: 30, digits: 0, color: 'velocity' });
    const past = new Float32Array(Math.ceil((DELAY * N) / sim.dt));
    const ahead = v(0, 0, 0), chord = v(0, 0, 0), at = v(0, 0, 0), force = v(0, 0, 0), com = v(0, 0, 0), before = v(0, 0, 0);
    let now = 0, head = 0, side = 0, same = 0, told = 0, speed = 0, home = 0, carries = false, stuck = 0, wavy = false;
    let wave = LINK / DELAY, crawl = 0, fast = 0, back = 0; // m/s: the wave down the body, the body the other way, and its fastest ways forwards and backwards
    before.copy(top.com);
    /** How the floor pushes each link, smoothed over the `dt` seconds since the last look. */
    const feel = (dt: number) => {
      for (const l of links) l.nx = l.ny = 0;
      const { contacts } = sim;
      for (let i = 0; i < contacts.length; i++) {
        const c = contacts[i], onto = c.geom1 === floor ? c.geom2 : c.geom2 === floor ? c.geom1 : -1;
        if (onto < 0 || owner[onto] < 0) continue;
        const sign = c.geom1 === floor ? 1 : -1, l = links[owner[onto]], { x, y } = c.force;
        l.nx += sign * x;
        l.ny += sign * y;
      }
      const k = Math.min(1, dt / 0.05);
      for (const l of links) {
        l.fx += (l.nx - l.fx) * k;
        l.fy += (l.ny - l.fy) * k;
      }
    };
    /** Straight again: at the start, or in the dead end with the ball. */
    const again = () => {
      const [x, y, yaw] = root;
      x.pos = carries ? END - 0.2 - HEAD : 0;
      y.pos = carries ? lane : 0;
      yaw.pos = head = 0;
      for (const joint of [...root, ...bends]) joint.vel = 0;
      for (const joint of bends) joint.pos = 0;
      past.fill(0);
      sim.forward();
      if (carries) balls[home].body.place(at.copy(top.pos).setX(top.pos.x + BITE));
      before.copy(top.com);
      sfx('thud');
    };
    return {
      home: () => home, carries: () => carries,
      step(dt) {
        const wish = Number(controls.left.value) - Number(controls.right.value);
        let bent = 0; // the mean of all joints: 0 for an even wave
        for (const joint of joints) bent += joint.ctrl / joints.length;
        head = towards(head, (-wish * BEND) / DEG - EVEN * bent, (SWING / DEG) * dt);
        now = (now + 1) % past.length;
        past[now] = head;
        for (let i = 0; i < joints.length; i++) joints[i].ctrl = past[(now - Math.round((i * DELAY) / dt) + 2 * past.length) % past.length];
        for (const t of turns) t.ctrl = controls.wheels.value === 'across' ? Math.PI / 2 : 0;

        com.copy(top.com);
        speed += (Math.hypot(com.x - before.x, com.y - before.y) / dt - speed) * Math.min(1, dt / 0.6);
        chord.set(0, 0, 0);
        wavy = false;
        for (let i = 0; i < N; i++) {
          chord.add(ahead.set(1 / N, 0, 0).applyQuaternion(links[i].body.quat));
          wavy ||= i > 0 && Math.abs(joints[i - 1].ctrl) > 0.05;
        }
        // Without any slip each link would follow the one in front of it, a link further every DELAY.
        wave += ((LINK / DELAY) * chord.length() - wave) * Math.min(1, dt / 0.6);
        crawl += (com.sub(before).dot(chord.normalize()) / dt - crawl) * Math.min(1, dt / 0.6);
        if (home < 2 && wavy) {
          fast = Math.max(fast, crawl);
          back = Math.min(back, crawl);
        }
        before.copy(top.com);
        trail.add(top.com, dt);
        if (now % FEEL === 0) feel(FEEL * dt);

        if (home === 2) return;
        if (wish !== 0 && wish !== side) {
          side = wish;
          same = 0;
        }
        same = wish === 0 ? 0 : same + dt;
        if (told < 1 && same > 2) {
          told = 1;
          tell('Held to one side it only curls up. Swing the head to the other side.');
        }
        const { x, y } = top.pos;
        if (Math.abs(x) > 1.12 || Math.abs(y) > 0.64) {
          tell(controls.wheels.value === 'across' ? 'It crawled off backwards. Which way do the wheels grip now?' : y > zone.pos.y ? 'It crawled off to the left. Hold right a little longer than left.' : 'It crawled off to the right. Hold left a little longer than right.');
          again();
          return;
        }
        const { body: ball, bite } = balls[home];
        if (!carries) {
          if (Math.hypot(x - ball.pos.x, y - ball.pos.y) > BITE + 0.03) return;
          bite.active = carries = true;
          sim.model.eq_data.set([0, 0, 0, BITE, 0, 0.002, 1, 0, 0, 0], bite.address);
          viz.pop('Got it!', ball.pos, 'goal');
        } else {
          stuck = told < 2 && controls.wheels.value === 'along' ? stuck + dt : 0;
          if (stuck > 3) {
            told = 2;
            tell('No room to turn round. The wave pushes against the grip: which way do the wheels grip?');
          }
          if (Math.hypot(ball.pos.x - zone.pos.x, ball.pos.y - zone.pos.y) > NEAR) return;
          bite.active = carries = false;
          ball.place(at.set(MOUTH + 0.08 + 0.07 * home, lane - 1.9 * WIDE * Math.sign(lane), 0.024));
          home++;
          viz.pop(home === 2 ? 'Both!' : 'One more!', zone.pos, 'goal');
        }
        sfx('ding');
      },
      live(n) {
        n.w = Math.round(100 * wave) / 100; // whole cm/s, so that the sum on the strip is right as well
        n.v = Math.round(100 * crawl) / 100;
        n.s = n.w - n.v;
        n.wavy = +wavy;
        n.fast = fast;
        n.back = -back;
        return wavy ? undefined : { unknown: ['v', 's'] };
      },
      progress: () => (home + (carries ? 0.5 : 0)) / 2,
      frame() {
        for (const l of links) {
          at.copy(l.body.pos).setZ(0.045);
          l.arrow.visible = Math.hypot(l.fx, l.fy) > 0.12;
          l.arrow.set(at, force.set(l.fx, l.fy, 0));
        }
        pace.set(speed * 100);
        zone.fill = home / 2;
        face.mood = home === 2 ? 'happy' : stuck > 1.5 ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    const { run } = s;
    /** Swings the head around a heading, in degrees, until something happens. Positive is left. */
    const crawl = function* (aim: () => number, done: () => boolean) {
      const face = s.sim.body('face'), off = () => wrap(yawOf(face.quat) - aim()) * DEG;
      while (!done()) {
        yield s.hold('left', () => done() || off() > 40);
        yield s.hold('right', () => done() || off() < -40);
      }
    };
    const face = s.sim.body('face'), { y } = s.sim.body('ball0').pos.clone();
    s.say('Swing the head: the wave runs to the tail, and the wheels grip sideways.');
    yield* crawl(() => Math.atan2(y - face.pos.y, MOUTH + 0.05 - face.pos.x), () => face.pos.x > MOUTH - 0.08);
    for (let i = 0; i < 2; i++) {
      s.say(i ? 'Wheels along again, and in for the second ball.' : 'Into the dead end, to the ball.');
      yield s.set('wheels', 'along');
      yield* crawl(() => Math.atan2(y - face.pos.y, END + 0.15 - face.pos.x), () => run.carries());
      s.say('No room to turn round. With the wheels across, the same wave pushes it backwards.');
      yield s.set('wheels', 'across');
      while (run.home() === i) {
        yield s.hold('left', 0.9);
        yield s.hold('right', 0.9);
      }
    }
  },
});
