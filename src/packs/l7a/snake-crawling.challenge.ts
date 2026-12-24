import { bench, defineChallenge, v } from '@kit';
import { SHOW, towards, wheel, wrap, yawOf } from './l7a-wheels-parts.ts';

const N = 10, LINK = 0.085, R = 0.022, HALF = 0.032; // links, metres: length, wheel radius, middle to wheel
const DELAY = 0.28; // seconds until a joint copies the one in front of it
const BEND = 48, SWING = 220; // degrees that the head turns at full stick, degrees per second
const HEAD = -0.28; // x of the head at the start
const SPOTS = [v(0.2, 0.26, 0.03), v(0.76, -0.3, 0.03)], NEAR = 0.15; // where the head must go, and how close
const DEG = 180 / Math.PI, TRY = 15; // seconds of waving on the smooth belly

const link = (i: number, wheels: boolean): string => i === N ? '' : `<body name="link${i}" pos="${i ? -LINK : HEAD} 0 ${i ? 0 : R}">
  ${i ? `<joint name="bend${i}" axis="0 0 1" pos="${LINK / 2} 0 0" range="-60 60" damping=".01" armature=".0005"/>` : '<joint name="x" type="slide" axis="1 0 0"/><joint name="y" type="slide" axis="0 1 0"/><joint name="z" type="slide" axis="0 0 1"/><joint name="yaw" axis="0 0 1"/>'}
  <geom name="link${i}" class="skin" type="box" size="${LINK * 0.36} .017 .013" pos="0 0 ${wheels ? 0.004 : 0}" mass=".12" material="${i ? (i % 2 ? 'mint' : 'sky') : 'shell'}"/>
  <geom class="show" type="cylinder" size=".013 .012" pos="${LINK / 2} 0 0" material="graphite"/>
  ${wheels ? [1, -1].map((s) => wheel(`w${i}_${s}`, `0 ${s * HALF} 0`, R, 0.004, 'conaffinity="0" priority="1"')).join('')
    : `<geom type="sphere" size="${R}" mass=".08" conaffinity="0" friction=".06 .005 .0001" priority="1" material="shell"/>`}
  ${i ? '' : `<body name="face" pos="0 0 .03"><geom class="show" type="box" size=".034 .032 .016" material="shell"/></body>`}
  ${link(i + 1, wheels)}</body>`;

export default defineChallenge({
  hook: 'No legs, and nothing drives it. Yet this snake can crawl.',
  goal: 'Wave the head and crawl to both green spots.',
  why: 'Snake robots crawl into pipes and rubble. They need a skin or wheels that grip sideways and glide lengthwise.',
  hints: ['Swing the head left and right. Each joint copies the one before it, a moment later.', 'On the smooth belly the wave slips. It needs something that grips sideways.', 'Free wheels. Then swing the head to both sides of the spot, again and again.'],
  camera: { from: [0.05, -1.35, 1.35], look: [0.05, -0.04, 0] },
  mat: { size: [2.2, 1.2] },
  controls: {
    left: { type: 'hold', label: 'Head left', key: 'ArrowLeft' },
    right: { type: 'hold', label: 'Head right', key: 'ArrowRight' },
    belly: { type: 'choice', label: 'Belly', options: { smooth: 'Smooth', wheels: 'Free wheels' }, value: 'smooth', rebuild: true },
  },
  mjcf: ({ belly }) => bench(`${SHOW}<default><default class="skin"><geom contype="2" conaffinity="0"/></default></default>
  <worldbody>${link(0, belly.value === 'wheels')}
  </worldbody>
  <actuator>${Array.from({ length: N - 1 }, (_, i) => `<position name="bend${i + 1}" joint="bend${i + 1}" kp="3" kv=".12" forcerange="-1.5 1.5"/>`).join('')}</actuator>`, { memory: '8M' }),
  start({ sim, controls, viz, hud, tell, fail, sfx }) {
    const wheels = controls.belly.value === 'wheels';
    const joints = Array.from({ length: N - 1 }, (_, i) => sim.actuator(`bend${i + 1}`));
    const links = Array.from({ length: N }, (_, i) => ({ body: sim.body(`link${i}`), fx: 0, fy: 0, nx: 0, ny: 0, arrow: viz.arrow('force', { scale: 0.09, width: 0.007 }) }));
    const { ngeom } = sim.rawModel, floor = sim.geom('floor').id;
    const owner = Array.from({ length: ngeom }, (_, g) => links.findIndex((_l, i) => links[i].body.owns(g) && (i === N - 1 || !links[i + 1].body.owns(g))));
    const face = viz.face(sim.body('face'), v(0, -0.034, 0), 0.03), top = links[0].body;
    const zone = viz.zone('disc', v(NEAR, 0, 0.03), SPOTS[0]);
    const trail = viz.trail('velocity', { beads: 90, every: 0.1, size: 0.006 });
    const pace = hud.gauge({ label: 'Middle of the body', unit: 'cm/s', min: 0, max: 30, digits: 0, color: 'velocity' });
    const past = new Float32Array(Math.ceil((DELAY * N) / sim.dt));
    const ahead = v(0, 0, 0), chord = v(0, 0, 0), at = v(0, 0, 0), force = v(0, 0, 0), com = v(0, 0, 0), before = v(0, 0, 0);
    let now = 0, head = 0, over = false, side = 0, same = 0, waves = 0, told = 0, speed = 0, turn = 0, waved = 0, wavy = false;
    let wave = LINK / DELAY, crawl = 0, fast = 0, ran = 0; // m/s: the wave down the body, the body the other way, and both at its fastest
    before.copy(top.com);
    return {
      turn: () => turn,
      step(dt) {
        const wish = Number(controls.left.value) - Number(controls.right.value);
        head = towards(head, (-wish * BEND) / DEG, (SWING / DEG) * dt);
        now = (now + 1) % past.length;
        past[now] = head;
        for (let i = 0; i < joints.length; i++) joints[i].ctrl = past[(now - Math.round((i * DELAY) / dt) + 2 * past.length) % past.length];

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
        if (crawl > fast && turn < SPOTS.length) {
          fast = crawl;
          ran = wave;
        }
        before.copy(top.com);
        trail.add(top.com, dt);
        for (const l of links) l.nx = l.ny = 0;
        const { contacts } = sim;
        for (let i = 0; i < contacts.length; i++) {
          const c = contacts[i], onto = c.geom1 === floor ? c.geom2 : c.geom2 === floor ? c.geom1 : -1;
          if (onto < 0 || owner[onto] < 0) continue;
          const sign = c.geom1 === floor ? 1 : -1, l = links[owner[onto]];
          l.nx += sign * c.force.x;
          l.ny += sign * c.force.y;
        }
        for (const l of links) {
          l.fx += (l.nx - l.fx) * Math.min(1, dt / 0.05);
          l.fy += (l.ny - l.fy) * Math.min(1, dt / 0.05);
        }

        if (turn === SPOTS.length || over) return;
        if (wish !== 0 && wish !== side) {
          side = wish;
          same = 0;
          waves++;
        }
        same = wish === 0 ? 0 : same + dt;
        if (told < 1 && !wheels && waves > 5) {
          told = 1;
          tell('It wriggles on the spot: a smooth belly slips sideways too.');
        } else if (told < 2 && same > 2) {
          told = 2;
          tell('Held to one side it only curls up. Swing the head to the other side.');
        }
        if (waves > 0) waved += dt;
        if (!wheels && waved > TRY) {
          over = true;
          fail('The smooth belly slips, so the wave hardly moves it. Give it a grip sideways.');
        }
        const { x, y } = top.pos;
        if (Math.abs(x) > 1.12 || Math.abs(y) > 0.64) {
          over = true;
          fail(y > zone.pos.y ? 'It crawled off to the left. Hold right a little longer than left.' : 'It crawled off to the right. Hold left a little longer than right.');
        }
        if (over || Math.hypot(x - zone.pos.x, y - zone.pos.y) > NEAR) return;
        sfx('ding');
        viz.pop(turn ? 'There!' : 'One more!', zone.pos, 'goal');
        turn++;
        if (turn < SPOTS.length) zone.pos.copy(SPOTS[turn]);
      },
      live(n) {
        n.w = wave;
        n.v = crawl;
        n.s = n.w - n.v;
        n.waves = waves;
        n.wavy = +wavy;
        n.fast = fast;
        n.ran = ran;
        return wavy ? undefined : { unknown: ['v', 's'] };
      },
      progress: () => (turn === SPOTS.length ? 1 : turn / SPOTS.length),
      frame() {
        for (const l of links) {
          at.copy(l.body.pos).setZ(0.045);
          l.arrow.visible = Math.hypot(l.fx, l.fy) > 0.12;
          l.arrow.set(at, force.set(l.fx, l.fy, 0));
        }
        pace.set(speed * 100);
        zone.visible = turn < SPOTS.length;
        face.mood = turn === SPOTS.length ? 'happy' : over ? 'dizzy' : told === 1 && !wheels ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    const swing = function* (left: number, right: number) {
      yield s.hold('left', left);
      yield s.hold('right', right);
    };
    s.say('Swing the head. The wave runs to the tail, but a smooth belly slips.');
    for (let i = 0; i < 3; i++) yield* swing(0.8, 0.8);
    s.say('Free wheels roll lengthwise and grip sideways. Now each bend pushes it on.');
    yield s.set('belly', 'wheels', 0.5);
    /** How far the head points to the left of the spot, in degrees. */
    const off = () => {
      const face = s.sim.body('face'); // each belly is another model
      const { x, y } = SPOTS[Math.min(s.run.turn(), SPOTS.length - 1)];
      return wrap(yawOf(face.quat) - Math.atan2(y - face.pos.y, x - face.pos.x)) * DEG;
    };
    while (s.run.turn() < SPOTS.length) {
      if (s.run.turn() === 1) s.say('Longer on the right side: it turns right.');
      yield s.hold('left', () => off() > 40);
      yield s.hold('right', () => off() < -40);
    }
  },
});
