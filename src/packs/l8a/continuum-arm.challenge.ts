import { Mesh, MeshBasicMaterial, TorusGeometry } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';

const RAD = Math.PI / 180;
const N = 10, STEP = 0.025; // hinges in each half, metres between them
const LONG = N * STEP; // length of one half
const HIGH = 0.4, POST = 0.2, START = POST - 0.62; // height of the arm, x of its root when pulled back
const CABLE = 0.02; // from the middle of the arm to a cable
const LEVEL = 15 * RAD; // the tip looks into the pocket only if it leans less
/** Two places a straight arm cannot see: right behind the post, and inside the high pocket. */
const SPOTS = [{ x: POST + 0.1, z: HIGH }, { x: POST + 0.16, z: HIGH + 0.22 }] as const;

/** Segments from the root to the tip, each inside the one before. */
let chain = '';
for (let i = 2 * N - 1; i >= 0; i--) {
  const half = i < N ? 'sky' : 'mint', r = 0.0165 - 0.0002 * i;
  chain = `<body name="seg${i}" pos="${i === 0 ? 0.03 : STEP} 0 0"><joint name="b${i}" axis="0 -1 0" stiffness="10" damping=".12" armature=".002" range="-40 40"/>
    <geom class="arm" type="capsule" size="${r - 0.004}" fromto="0 0 0 ${STEP} 0 0" mass=".003" material="graphite"/>
    <geom class="arm" type="cylinder" size="${r + 0.004} .006" pos="${STEP / 2} 0 0" euler="0 90 0" mass=".002" material="${half}"/>
    <site name="up${i}" pos="${STEP / 2} 0 ${CABLE}" group="4"/><site name="low${i}" pos="${STEP / 2} 0 ${-CABLE}" group="4"/>
    ${i === 2 * N - 1 ? `<geom class="arm" type="sphere" size=".017" pos="${STEP} 0 0" mass=".004" material="brass"/><site name="tip" pos="${STEP} 0 0" group="4"/>` : ''}${chain}</body>`;
}
const cable = (name: string, side: string, to: number) => `<spatial name="${name}" width=".0022" rgba=".17 .19 .26 1"><site site="root_${side}"/>${Array.from({ length: to }, (_, i) => `<site site="${side}${i}"/>`).join('')}</spatial>`;
const bend = (name: string, from: number) => `<fixed name="${name}">${Array.from({ length: N }, (_, i) => `<joint joint="b${from + i}" coef="1"/>`).join('')}</fixed>`;

export default defineChallenge({
  hook: 'No elbow at all. This arm bends everywhere at once.',
  goal: 'Bring the brass tip behind the post, then level into the high pocket.',
  why: 'Without elbows a thin arm can snake past parts, to look inside a jet engine or a body without opening it.',
  hints: ['Straight ahead is the post. Bend the first half up and the second half down.', 'For the post: first half about 45°, second half about -150°. Then push in or pull back.', 'For the pocket the tip must point level: first half 55° up, second half as much down.'],
  simplified: 'Twenty small springy hinges stand in for one rod that bends smoothly. Cable friction is left out.',
  camera: { from: [-0.03, -1.5, 0.72], look: [-0.03, 0, 0.4] },
  mat: { size: [1.2, 0.5], grid: 0.1 },
  controls: {
    first: { type: 'slider', label: 'Bend first half', min: -90, max: 90, value: 0, step: 1, unit: '°', keys: ['KeyA', 'KeyQ'] },
    second: { type: 'slider', label: 'Bend second half', min: -180, max: 180, value: 0, step: 1, unit: '°', keys: ['KeyD', 'KeyE'] },
    feed: { type: 'slider', label: 'Push in', min: 0, max: 36, value: 0, step: 0.5, unit: 'cm', keys: ['ArrowLeft', 'ArrowRight'] },
  },
  // One motor per half pulls one cable and lets out the opposite one: the same torque on every hinge of that half.
  mjcf: bench(`<default><default class="ghost"><geom contype="0" conaffinity="0"/></default><default class="arm"><geom contype="2" conaffinity="1" friction=".2" priority="1" solref=".01 1"/></default></default>
    <worldbody>
      <geom class="ghost" type="box" size=".2 .012 .3" pos="${POST + 0.07} .13 .5" material="stone"/><geom class="ghost" type="box" size=".22 .07 .1" pos="${POST + 0.07} .13 .1" material="graphite"/>
      <geom name="post" type="cylinder" size=".042 .09" pos="${POST} .03 ${HIGH}" euler="90 0 0" material="steel"/><geom class="ghost" type="cylinder" size=".018 .092" pos="${POST} .03 ${HIGH}" euler="90 0 0" material="graphite"/>
      ${[-1, 1].map((s) => `<geom type="box" size=".07 .06 .008" pos="${SPOTS[1].x} .06 ${SPOTS[1].z + s * 0.062}" material="steel"/>`).join('')}<geom type="box" size=".008 .06 .07" pos="${SPOTS[1].x + 0.062} .06 ${SPOTS[1].z}" material="steel"/>
      <geom class="ghost" type="box" size=".25 .045 .01" pos="${START + 0.15} 0 .3" material="steel"/><geom class="ghost" type="box" size=".03 .03 .14" pos="${START + 0.02} 0 .15" material="graphite"/><geom class="ghost" type="box" size=".12 .1 .01" pos="${START + 0.02} 0 .01" material="graphite"/>
      <body name="cart" pos="${START} 0 ${HIGH}"><joint name="feed" type="slide" axis="1 0 0" range="0 .37" damping="5"/>
        <geom class="ghost" type="box" size=".06 .045 .075" pos="-.035 0 -.015" mass="1" material="shell"/><geom class="ghost" type="cylinder" size=".028 .008" pos=".03 0 0" euler="0 90 0" mass=".1" material="graphite"/>
        <site name="root_up" pos=".03 0 ${CABLE}" group="4"/><site name="root_low" pos=".03 0 ${-CABLE}" group="4"/>${chain}
      </body></worldbody>
    <tendon>${bend('first', 0)}${bend('second', N)}${cable('c1', 'up', 2 * N)}${cable('c2', 'low', 2 * N)}</tendon>
    <actuator><position name="first" tendon="first" kp="150" kv="3" forcerange="-7 7"/><position name="second" tendon="second" kp="150" kv="3" forcerange="-7 7"/>
      <position name="feed" joint="feed" kp="3000" dampratio="1.2" forcerange="-40 40"/></actuator>`, { memory: '8M' }),
  start({ sim, viz, hud, controls, tell, sfx, hold }) {
    const tip = sim.site('tip'), post = sim.geom('post'), arm = sim.body('seg0'), cart = sim.body('cart');
    const motors = [sim.actuator('first'), sim.actuator('second')], feed = sim.actuator('feed');
    const bends = [sim.tendon('first'), sim.tendon('second')], roots = [arm, sim.body(`seg${N}`)];
    const face = viz.face(cart, v(-0.035, -0.046, -0.01), 0.045);
    const zone = viz.zone('ball', v(0.044, 0, 0), v(SPOTS[0].x, 0, SPOTS[0].z)), there = hold(1);
    const pull = hud.gauge({ label: 'Hardest cable pull', unit: 'N', min: 0, max: 250, color: 'force' });
    // An even bend is a piece of a circle. The two circles show it.
    const circles = bends.map(() => viz.add(new Mesh(new TorusGeometry(1, 0.014, 6, 90).rotateX(Math.PI / 2), new MeshBasicMaterial({ color: QUANTITY.signal, transparent: true, opacity: 0.35, depthWrite: false }))));
    const labels = bends.map(() => viz.label('', 'signal')), out = v(0, 0, 0), at = v(0, 0, 0);
    let turn = 0, stuck = 0, crooked = 0, hook = 0; // hook: where the tip pointed behind the post
    return {
      turn: () => turn,
      step(dt) {
        const rate = 110 * RAD * dt;
        motors[0].ctrl += Math.max(-rate, Math.min(rate, controls.first.value * RAD - motors[0].ctrl));
        motors[1].ctrl += Math.max(-rate, Math.min(rate, controls.second.value * RAD - motors[1].ctrl));
        feed.ctrl += Math.max(-0.16 * dt, Math.min(0.16 * dt, controls.feed.value / 100 - feed.ctrl));
        if (turn === SPOTS.length) return;
        stuck = sim.touching(post, arm) && !zone.contains(tip.pos) ? stuck + dt : 0;
        if (stuck > 0.6) {
          tell(turn === 0 && tip.pos.x < POST ? 'The post is in the way. Go round it: bend one way, then the other.' : 'The arm leans on the post. Pull back first, then bend, then push in.');
          sfx('thud', 0.4);
          stuck = -6;
        }
        const points = bends[0].length + bends[1].length, resting = zone.contains(tip.pos) && tip.vel.length() < 0.05, level = turn === 0 || Math.abs(points) < LEVEL;
        crooked = resting && !level ? crooked + dt : Math.min(0, crooked + dt);
        if (crooked > 0.6) {
          tell(`There, but the tip points ${points > 0 ? 'up' : 'down'}. Level means: as much bend up as down.`);
          sfx('thud', 0.4);
          crooked = -5;
        }
        const share = there(resting && level);
        zone.fill = share;
        if (share < 1) return;
        there(false);
        sfx('ding');
        viz.pop('Seen!', tip.pos, 'goal');
        turn++;
        if (turn === 1) hook = points;
        if (turn === SPOTS.length) return;
        zone.pos.set(SPOTS[turn].x, 0, SPOTS[turn].z);
        tell('Now the pocket. It is open only to the left: come in level.');
      },
      progress: () => turn / SPOTS.length,
      live(n) {
        // Whole degrees, so that the sum on the screen adds up.
        n.a = Math.round(bends[0].length / RAD) * RAD;
        n.b = Math.round(bends[1].length / RAD) * RAD;
        n.h = n.a + n.b;
        n.hook = hook;
      },
      frame() {
        zone.visible = turn < SPOTS.length;
        pull.set(Math.max(Math.abs(motors[0].force), Math.abs(motors[1].force)) / CABLE);
        let heading = 0;
        for (let i = 0; i < 2; i++) {
          const angle = bends[i].length, big = Math.abs(angle) > 20 * RAD, radius = LONG / angle;
          circles[i].visible = big;
          out.set(-Math.sin(heading), 0, Math.cos(heading));
          at.copy(roots[i].pos);
          labels[i].at(at, i === 0 ? -0.09 : 0.09).number(angle / RAD, '°');
          if (big) circles[i].position.copy(at.addScaledVector(out, radius));
          if (big) circles[i].scale.setScalar(Math.abs(radius));
          heading += angle;
        }
        face.mood = stuck > 0.2 ? 'worried' : turn === SPOTS.length ? 'happy' : 'calm';
      },
    };
  },
  *solution(s) {
    s.say('Straight ahead the arm only runs into the post.');
    yield s.set('feed', 7, 0.8);
    yield s.wait(0.8);
    yield s.set('feed', 0, 0.6);
    s.say('First half up, second half down: the arm makes a hook.');
    yield s.all(s.set('first', 75, 1.2), s.set('second', -160, 1.8));
    s.say('Over the post, then lower the hook behind it.');
    yield s.set('feed', 33, 2.1);
    yield s.wait(0.4);
    yield s.set('first', 48, 1);
    yield s.until(() => s.run.turn() > 0);
    s.say('Back out the same way.');
    yield s.set('first', 75, 0.8);
    yield s.set('feed', 3, 1.8);
    s.say('Bend up and down by the same amount: the tip is high, and level again.');
    yield s.all(s.set('first', 55, 1.2), s.set('second', -55, 1.2));
    yield s.set('feed', 32.5, 2);
    yield s.until(() => s.run.turn() > 1);
  },
});
