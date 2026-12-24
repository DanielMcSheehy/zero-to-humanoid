import { BoxGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, TorusGeometry } from 'three';
import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { aim, openArm, sixAxisArm } from '../../kits/arm/index.ts';

const WALL = 0.38; // y of the wall, the arm stands at y = 0
const DECK = 0.15, WHEEL = 0.05; // height of the cart, radius of its wheels
const LINKS = [0.24, 0.3, 0.26, 0.09] as const, ROLLER = 0.085; // the roller touches the wall this far from the mount
const CELLS = 26, CELL = 0.05; // pieces of one stripe, and their width
const SMEAR = 6; // pieces that are lost when the arm is stretched out
const STRIPES = [0.52, 0.85]; // heights: the first at the shoulder, the second far above it
const SHOULDER = DECK + LINKS[0];
/** With the roller straight at the wall, the wrist stands this far in front of it. The stretched arm draws a circle there. */
const CIRCLE = Math.sqrt((LINKS[1] + LINKS[2]) ** 2 - (WALL - LINKS[3] - ROLLER) ** 2);

const tool = {
  body: `<geom type="box" size=".008 .05 .006" pos="0 0 .012" mass=".03" material="steel"/><geom type="box" size=".006 .004 .026" pos="0 .052 .034" mass=".02" material="steel"/><geom type="box" size=".006 .004 .026" pos="0 -.052 .034" mass=".02" material="steel"/>
    <body name="roller" pos="0 0 ${ROLLER - 0.028}"><joint name="roller" axis="0 1 0" damping=".002" armature=".0005"/>
      <geom name="roller" type="cylinder" size=".028 .046" euler="90 0 0" mass=".08" material="goal" friction=".8" solref=".04 1" solimp=".05 .6 .02" priority="1"/></body>`,
  tip: [0, 0, ROLLER] as const,
};
const model = sixAxisArm({ pos: [0, 0, DECK], yaw: 90, links: LINKS, tool, home: [0, 80, -95, 0, 105, -90] });
const wheel = (name: string, x: number, y: number) => `<body name="${name}" pos="${x} ${y} ${WHEEL}"><joint name="${name}" axis="0 1 0" armature=".01" damping=".02"/>
  <geom type="cylinder" size="${WHEEL} .014" euler="90 0 0" mass=".4" material="rubber" friction="1.2"/><geom class="ghost" type="cylinder" size=".025 .016" euler="90 0 0" mass=".05" material="steel"/></body>`;
const WHEELS = [['fl', 0.14, -0.13], ['fr', 0.14, 0.13], ['bl', -0.14, -0.13], ['br', -0.14, 0.13]] as const;

export default defineChallenge({
  hook: 'The wall is 1.3 m long. The arm reaches only half a metre.',
  goal: 'Paint both stripes from end to end. A stretched arm smears the last piece.',
  why: 'Wheels carry the reach of the arm to any place, so one robot can work all over a warehouse or a home.',
  hints: ['The dark circle on the wall is all that the arm can reach from here.', 'Drive to the next place. The hand stays where it is, and the joints make up for it.', 'High up the circle is narrow, so stop at about -0.45, 0 and 0.45 m.'],
  camera: { from: [0, -2.0, 0.95], look: [0, 0.1, 0.5] },
  mat: { size: [1.6, 0.9], grid: 0.1 },
  controls: {
    hand: { type: 'handle', label: 'Roller', at: [0, WALL - 0.17, 0.66], x: [-0.72, 0.72], z: [0.35, 0.95] },
    drive: { type: 'slider', label: 'Drive to', min: -0.7, max: 0.7, value: 0, step: 0.01, unit: 'm', keys: ['ArrowLeft', 'ArrowRight'] },
  },
  mjcf: bench(`<default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody><geom name="wall" type="box" size=".78 .02 .51" pos="0 ${WALL + 0.02} .51" material="shell"/>
      <body name="cart"><freejoint/>
        <geom class="ghost" type="box" size=".19 .11 .035" pos="0 0 .105" mass="16" material="sky"/><geom class="ghost" type="box" size=".12 .1 .006" pos="0 0 .143" mass="1" material="graphite"/>
        ${WHEELS.map(([name, x, y]) => wheel(name, x, y)).join('')}${model.body}
      </body></worldbody>${model.sections}
    <actuator>${WHEELS.map(([name]) => `<velocity name="${name}" joint="${name}" kv="1.5" forcerange="-3 3"/>`).join('')}</actuator>`, { memory: '8M' }),
  start({ sim, viz, hud, controls, tell, sfx }) {
    // The elbow stays below the hand: bent the other way, the wrist would have to turn over on its way up.
    sim.model.jnt_range[2 * sim.joint('arm_j3').id + 1] = -0.05;
    const arm = openArm({ sim, viz }, model), { tip } = arm, cart = sim.body('cart');
    const motors = WHEELS.map(([name]) => sim.actuator(name)), roller = sim.geom('roller'), wall = sim.geom('wall');
    const turn = aim(v(0, 1, 0), undefined, v(0, 0, 1)), to = v(0, WALL + 0.004, 0.66); // a little into the wall: the arm presses
    arm.handSpeed = 0.6;
    arm.detours = false;
    arm.place(arm.solve(v(0, WALL - 0.01, 0.66), turn).q.slice());
    const face = viz.face(cart, v(0, -0.112, 0.105), 0.055);
    const circle = viz.add(new Mesh(new TorusGeometry(CIRCLE, 0.005, 8, 100).rotateX(Math.PI / 2), new MeshBasicMaterial({ color: QUANTITY.signal, transparent: true, opacity: 0.55 })));
    const gauge = hud.gauge({ label: 'Out of reach', unit: 'cm', min: 0, max: 40, color: 'danger' }), miss = viz.line('danger', { width: 0.005 });
    const press = hud.gauge({ label: 'Roller presses', unit: 'N', min: 0, max: 40, color: 'force' });
    const plain = new MeshBasicMaterial({ color: QUANTITY.goal, transparent: true, opacity: 0.22, depthWrite: false }), paint = new MeshStandardMaterial({ color: QUANTITY.goal, roughness: 0.6 });
    const shape = new BoxGeometry(CELL * 0.98, 0.004, 0.1);
    const x = (i: number) => (i - (CELLS - 1) / 2) * CELL;
    const cells = STRIPES.map((z) => Array.from({ length: CELLS }, (_, i) => {
      const cell = viz.add(new Mesh<BoxGeometry, MeshBasicMaterial | MeshStandardMaterial>(shape, plain));
      cell.position.set(x(i), WALL - 0.002, z);
      return cell;
    }));
    const done = new Uint8Array(CELLS), order = new Uint8Array(CELLS); // what is painted, and in which order
    let stripe = 0, painted = 0, far = 0, force = 0, drove = 0, was = 0, most = 0, smeared = false;
    return {
      stripe: () => stripe,
      cart: () => cart.pos.x,
      step(dt) {
        const speed = Math.max(-0.35, Math.min(0.35, 4 * (controls.drive.value - cart.pos.x)));
        for (let i = 0; i < motors.length; i++) motors[i].ctrl += Math.max(-12 * dt, Math.min(12 * dt, speed / WHEEL - motors[i].ctrl));
        // The hand's order is a place on the wall. Whatever the wheels do, the joints keep the roller there.
        to.x = controls.hand.value.x;
        to.z = controls.hand.value.z;
        arm.toHand(to, turn);
        arm.step();
        force = sim.contactForce(roller, wall);
        if (stripe === STRIPES.length) return;
        drove += Math.abs(cart.pos.x - was);
        was = cart.pos.x;
        far = arm.miss > 0.03 ? far + dt : 0;
        if (far > 0.5 && !smeared) { // once each time the hand is asked for too much
          smeared = true;
          const lost = Math.min(SMEAR, painted);
          for (let k = 0; k < lost; k++) {
            const i = order[--painted];
            done[i] = 0;
            cells[stripe][i].material = plain;
          }
          if (lost > 0) {
            viz.pop('Smeared!', tip.pos, 'danger');
            sfx('thud', 0.6);
          }
          tell(lost > 0 ? 'The arm was stretched out and smeared the paint. Drive the cart closer first.' : 'The arm is stretched out. Drive the cart closer.');
        }
        if (far === 0) smeared = false;
        const { pos } = tip;
        if (force < 0.5 || Math.abs(pos.z - STRIPES[stripe]) > 0.045) return;
        const i = Math.round(pos.x / CELL + (CELLS - 1) / 2);
        if (i < 0 || i >= CELLS || done[i]) return;
        done[i] = 1;
        most = Math.max(most, Math.abs(pos.x - cart.pos.x));
        cells[stripe][i].material = paint;
        order[painted] = i;
        if (++painted % 4 === 0) sfx('tap', 0.4);
        if (painted < CELLS) return;
        sfx('ding');
        viz.pop('Done!', pos, 'goal');
        stripe++;
        painted = 0;
        done.fill(0);
        if (stripe < STRIPES.length) tell('Now high up. There the circle is narrower: you need more stops.');
      },
      progress: () => (stripe + painted / CELLS) / STRIPES.length,
      live(n) {
        // Whole centimetres, so that the sum on the screen adds up.
        n.h = Math.round(tip.pos.x * 100) / 100;
        n.c = Math.round(cart.pos.x * 100) / 100;
        n.a = n.h - n.c;
        n.span = Math.sqrt(Math.max(0, CIRCLE ** 2 - (tip.pos.z - SHOULDER) ** 2));
        n.drove = drove;
        n.most = most;
      },
      frame() {
        circle.position.set(cart.pos.x, WALL - 0.004, SHOULDER);
        const short = arm.miss > 0.01;
        gauge.set(short ? arm.miss * 100 : 0);
        press.set(force);
        if (short) miss.set(tip.pos, to);
        else miss.hide();
        for (let i = 0; i < CELLS; i++) cells[1][i].visible = stripe > 0;
        face.mood = stripe === STRIPES.length ? 'happy' : short ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    const y = WALL, [low, high] = STRIPES;
    const parked = (x: number) => s.until(() => Math.abs(s.run.cart() - x) < 0.02);
    s.say('From the middle the arm stretches, but it cannot reach the end of the stripe.');
    yield s.set('hand', [-0.72, y, low], 1.6);
    yield s.wait(1);
    s.say('Drive: the circle comes along. The hand stays, and the joints make up for the wheels.');
    yield s.set('drive', -0.35, 0.8);
    yield parked(-0.35);
    yield s.wait(0.6);
    yield s.set('hand', [0, y, low], 2.2);
    yield s.set('drive', 0.35, 1);
    yield parked(0.35);
    yield s.set('hand', [0.7, y, low], 2.2);
    yield s.until(() => s.run.stripe() > 0);
    s.say('High up the circle is narrow: three stops.');
    yield s.set('drive', 0.45, 0.4);
    yield s.set('hand', [0.7, y, high], 1.2);
    yield parked(0.45);
    yield s.wait(0.5);
    yield s.set('hand', [0.23, y, high], 1.6);
    yield s.set('drive', 0, 0.8);
    yield parked(0);
    yield s.set('hand', [-0.23, y, high], 1.6);
    yield s.set('drive', -0.45, 0.8);
    yield parked(-0.45);
    yield s.set('hand', [-0.7, y, high], 1.6);
    yield s.until(() => s.run.stripe() > 1);
  },
});
