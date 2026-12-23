import { bench, defineChallenge, v } from '@kit';
import { SHOW, towards, wheel } from './l7a-wheels-parts.ts';

const N = 10, LINK = 0.085, R = 0.022, HALF = 0.032; // links, metres: length, wheel radius, middle to wheel
const DELAY = 0.28; // seconds until a joint copies the one in front of it
const BEND = 48, SWING = 220; // degrees that the head turns at full stick, degrees per second
const HEAD = -0.28; // x of the head at the start
const SPOTS = [v(0.1, 0, 0.03), v(0.72, -0.32, 0.03)], NEAR = 0.15; // where the head must go, and how close
const DEG = 180 / Math.PI;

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
  hints: ['Swing the head left and right. Each joint copies the one before it, a moment later.', 'On the smooth belly the wave slips. It needs something that grips sideways.', 'Wheels, then left and right, about 0.8 s each. Stay longer on one side to turn there.'],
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
    const at = v(0, 0, 0), force = v(0, 0, 0), com = v(0, 0, 0), before = v(0, 0, 0), way = v(0.1, 0, 0);
    let now = 0, head = 0, over = false, side = 0, same = 0, waves = 0, told = 0, speed = 0, turn = 0;
    before.copy(top.com);
    return {
      turn: () => turn,
      /** The middle of the body, and the way it went lately. */
      middle: () => top.com,
      course: () => Math.atan2(way.y, way.x),
      step(dt) {
        const wish = Number(controls.left.value) - Number(controls.right.value);
        head = towards(head, (-wish * BEND) / DEG, (SWING / DEG) * dt);
        now = (now + 1) % past.length;
        past[now] = head;
        for (let i = 0; i < joints.length; i++) joints[i].ctrl = past[(now - Math.round((i * DELAY) / dt) + 2 * past.length) % past.length];

        com.copy(top.com);
        speed += (Math.hypot(com.x - before.x, com.y - before.y) / dt - speed) * Math.min(1, dt / 0.6);
        way.lerp(top.com.sub(before).divideScalar(dt), dt / 1.2);
        before.copy(com);
        trail.add(com, dt);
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
        const { x, y } = top.pos;
        if (Math.abs(x) > 1.12 || Math.abs(y) > 0.64) {
          over = true;
          fail('It crawled off the ground. To turn left, hold left a little longer than right.');
        }
        if (over || Math.hypot(x - zone.pos.x, y - zone.pos.y) > NEAR) return;
        sfx('ding');
        viz.pop(turn ? 'There!' : 'One more!', zone.pos, 'goal');
        turn++;
        if (turn < SPOTS.length) zone.pos.copy(SPOTS[turn]);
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
    const { run } = s;
    const swing = function* (left: number, right: number) {
      yield s.hold('left', left);
      yield s.hold('right', right);
    };
    s.say('Swing the head. The wave runs to the tail, but a smooth belly slips.');
    for (let i = 0; i < 3; i++) yield* swing(0.8, 0.8);
    s.say('Free wheels roll lengthwise and grip sideways. Now each bend pushes it on.');
    yield s.set('belly', 'wheels', 0.5);
    yield s.hold('left', 0.4);
    while (run.turn() < SPOTS.length) {
      if (run.turn() === 1) s.say('Longer on the right side: it turns right.');
      const m = run.middle(), { x, y } = SPOTS[run.turn()];
      const off = Math.atan2(y - m.y, x - m.x) - run.course();
      const most = run.turn() ? 0.25 : 0.05, more = Math.max(-most, Math.min(most, 0.5 * off));
      yield s.hold('right', 0.8 - more);
      yield s.hold('left', 0.8 + more);
    }
  },
});
