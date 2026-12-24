import { bench, defineChallenge, QUANTITY, Quaternion, v } from '@kit';
import { Lines } from './l6-models-lines.ts';

const FROM = -0.65, TO = 0.65, WAY = TO - FROM; // metres along the track
const DECK = 0.17; // height of the tray
/** What to carry, in order. `limit` is the longest time in seconds that the trip may take. */
const LOADS = [
  { name: 'jar', limit: 1.4, up: 0.09 },
  { name: 'tower', limit: 1.7, up: 0.15 },
  { name: 'dish', limit: 2, up: 0.012 },
] as const;
const PEAS = 3, PEA = 0.016;
// The board behind the track: time runs to the right, speed runs up.
const BOARD = { x: -0.3, y: 0.3, z: 0.36, perSecond: 0.33, perSpeed: 0.24 };
const T_MAX = 1.5, V_MIN = 0.4, V_MAX = 2;
const boardX = (t: number) => BOARD.x + t * BOARD.perSecond, boardZ = (speed: number) => BOARD.z + speed * BOARD.perSpeed;
const START = { ramp: 0.12, speed: 1.6 };

// A shallow rim, and peas that roll heavily: so the push alone decides if they stay, and not how fast the cart gets. They leave at about 1.65 m/s².
const RIM = 0.14;
const rim = Array.from({ length: 16 }, (_, i) => {
  const a = (i * Math.PI) / 8;
  return `<geom class="solid" type="box" size=".034 .016 .0025" pos="${0.05 * Math.cos(a)} ${0.05 * Math.sin(a)} ${0.0008 + 0.034 * RIM}" xyaxes="${Math.cos(a)} ${Math.sin(a)} ${RIM} ${-Math.sin(a)} ${Math.cos(a)} 0" mass=".01" friction=".3" material="sky"/>`;
}).join('');

export default defineChallenge({
  hook: 'This waiter robot starts and stops like a hammer.',
  goal: 'Deliver all three loads in time. If one falls, you go back one.',
  why: 'Robot arms and lifts ramp their speed up and down, so that nothing shakes, spills or wears out.',
  hints: ['A steep line is a hard push. A flat ramp is a gentle one.', 'Drag the yellow corner to the right for a longer ramp. Too late? Raise it.', 'Corner at about 0.45 s and 1.6 m/s, then 0.75 s and 1.45 m/s, then 0.9 s and 1.35 m/s.'],
  camera: { from: [0, -2.1, 0.95], look: [0, 0, 0.4] },
  mat: { size: [1.9, 1.1] },
  controls: {
    corner: { type: 'handle', label: 'Speed curve', at: [boardX(START.ramp), BOARD.y - 0.02, boardZ(START.speed)], x: [boardX(0.05), boardX(T_MAX)], z: [boardZ(V_MIN), boardZ(V_MAX)] },
    go: { type: 'tap', label: 'Go', key: 'Space' },
  },
  mjcf: bench(`
    <default>
      <default class="ghost"><geom contype="0" conaffinity="0"/></default>
      <default class="solid"><geom solref=".006 1" condim="4"/></default>
    </default>
    <worldbody>
      <geom class="ghost" type="box" size=".85 .012 .012" pos="0 -.05 .012" material="steel"/>
      <geom class="ghost" type="box" size=".85 .012 .012" pos="0 .05 .012" material="steel"/>
      <geom class="ghost" type="box" size=".57 .008 .29" pos="${BOARD.x + 0.51} ${BOARD.y + 0.02} ${BOARD.z + 0.24}" material="shell"/>
      <geom class="ghost" type="cylinder" size=".012 .16" pos="-.2 ${BOARD.y + 0.02} .16" material="steel"/>
      <geom class="ghost" type="cylinder" size=".012 .16" pos=".62 ${BOARD.y + 0.02} .16" material="steel"/>
      <body name="cart" pos="${FROM} 0 0">
        <joint name="cart" type="slide" axis="1 0 0"/>
        <geom class="ghost" type="box" size=".1 .075 .045" pos="0 0 .08" mass="8" material="shell"/>
        <geom class="ghost" type="cylinder" size=".035 .014" pos="-.06 0 .035" mass=".5" material="rubber" euler="0 0 0"/>
        <geom class="ghost" type="cylinder" size=".03 .085" pos=".065 0 .035" euler="90 0 0" mass=".5" material="rubber"/>
        <geom class="ghost" type="cylinder" size=".03 .085" pos="-.065 0 .035" euler="90 0 0" mass=".5" material="rubber"/>
        <geom class="ghost" type="cylinder" size=".03 .02" pos="0 0 .14" mass=".2" material="graphite"/>
        <geom name="tray" class="solid" type="cylinder" size=".115 .006" pos="0 0 ${DECK - 0.006}" mass=".5" material="steel"/>
      </body>
      <body name="jar" pos="-.3 -.3 .09"><freejoint/>
        <geom class="solid" type="cylinder" size=".042 .09" mass=".4" material="rose"/>
        <geom class="ghost" type="cylinder" size=".034 .008" pos="0 0 .098" mass=".001" material="brass"/>
      </body>
      <body name="tower" pos="0 -.3 .15"><freejoint/>
        <geom class="solid" type="box" size=".036 .036 .15" mass=".5" material="wood"/>
        <geom class="ghost" type="box" size=".0365 .0365 .025" pos="0 0 .05" mass=".001" material="mint"/>
        <geom class="ghost" type="box" size=".0365 .0365 .025" pos="0 0 -.05" mass=".001" material="mint"/>
      </body>
      <body name="dish" pos=".3 -.3 .012"><freejoint/>
        <geom class="solid" type="cylinder" size=".045 .006" pos="0 0 -.006" mass=".3" material="sky"/>
        <geom class="solid" type="cylinder" size=".02 .001" pos="0 0 .001" mass=".01" friction=".3" material="sky"/>
        ${rim}
      </body>
      ${Array.from({ length: PEAS }, (_, i) => `<body name="pea${i}" pos="${0.3 + 0.019 * Math.cos(i * 2.094)} ${-0.3 + 0.019 * Math.sin(i * 2.094)} .034"><freejoint/><geom class="solid" type="sphere" size="${PEA}" mass=".02" condim="6" friction=".3 .005 .0022" material="mint"/></body>`).join('')}
    </worldbody>
    <actuator><position name="cart" joint="cart" kp="40000" dampratio="1"/></actuator>`),

  start({ sim, controls, viz, hud, tell, sfx }) {
    const { corner, go } = controls, knob = corner.value;
    const cart = sim.body('cart'), rail = sim.joint('cart'), servo = sim.actuator('cart'), floor = sim.geom('floor');
    const loads = LOADS.map((load) => ({ ...load, body: sim.body(load.name) }));
    const peas = Array.from({ length: PEAS }, (_, i) => sim.body(`pea${i}`));
    const face = viz.face(cart, v(0, -0.078, 0.085), 0.05);
    const bay = viz.zone('disc', v(0.14, 0, 0.012), v(TO, 0, 0.012));
    const pull = viz.arrow('acceleration', { scale: 0.05 });
    const curve = viz.add(new Lines(12)), limit = viz.line('goal', { width: 0.006 }), now = viz.line('velocity', { width: 0.007 });
    const limitTag = viz.label('', 'goal'), endTag = viz.label('', 'signal');
    viz.label('Speed', 'velocity').at(v(boardX(0), BOARD.y, boardZ(2.1)), 0.05);
    const plot = hud.plot({ label: 'Speed of the cart', unit: 'm/s', min: 0, max: 2.2, seconds: 5, lines: [{ label: 'Speed', color: 'velocity' }] });
    const up = v(0, 0, 0), at = v(0, 0, 0), a = v(0, 0, 0), b = v(0, 0, 0), accel = v(0, 0, 0), upright = new Quaternion();
    let turn = 0, t = 0, fell = false, before = 0, smooth = 0;
    let phase: 'ready' | 'run' | 'judge' | 'back' = 'ready';
    // The plan: ramp up, cruise, ramp down. The area under it is always the length of the way.
    let ramp = 0, top = 0, trip = 0;
    const pushes = [0, 0, 0]; // m/s² that each load took

    const plan = () => {
      const wanted = (knob.z - BOARD.z) / BOARD.perSpeed, slope = wanted / ((knob.x - BOARD.x) / BOARD.perSecond);
      top = Math.min(wanted, Math.sqrt(slope * WAY)); // no time to reach the wanted speed: a triangle
      ramp = top / slope;
      trip = WAY / top + ramp;
    };
    /** Judged by the tenths of a second that the board shows. */
    const isLate = (i: number) => Math.round(10 * trip) > Math.round(10 * LOADS[i].limit);
    const travelled = (s: number): number => {
      if (s <= 0) return 0;
      if (s >= trip) return WAY;
      if (s < ramp) return (top * s * s) / (2 * ramp);
      if (s > trip - ramp) return WAY - (top * (trip - s) ** 2) / (2 * ramp);
      return top * (s - ramp / 2);
    };
    /** Puts the load, and the peas for the dish, on the tray or on the ground. */
    const put = (i: number, x: number, y: number, z: number) => {
      loads[i].body.place(at.set(x, y, z + loads[i].up), upright);
      if (LOADS[i].name !== 'dish') return;
      for (let k = 0; k < PEAS; k++) peas[k].place(at.set(x + 0.019 * Math.cos(k * 2.094), y + 0.019 * Math.sin(k * 2.094), z + loads[i].up + 0.02));
    };
    const lost = (i: number): boolean => {
      const { body } = loads[i];
      if (up.set(0, 0, 1).applyQuaternion(body.quat).z < 0.9 || sim.touching(body, floor)) return true;
      if (LOADS[i].name !== 'dish') return false;
      for (let k = 0; k < PEAS; k++) if (peas[k].pos.distanceTo(body.pos) > 0.1 || peas[k].pos.z < DECK) return true;
      return false;
    };
    plan();
    put(0, FROM, 0, DECK + 0.001);

    return {
      turn: () => turn,
      ready: () => phase === 'ready',
      step(dt) {
        const over = turn === LOADS.length;
        corner.enabled = go.enabled = phase === 'ready' && !over;
        smooth += (((rail.vel - before) / dt) - smooth) * Math.min(1, dt / 0.03);
        before = rail.vel;
        plot.push(Math.abs(rail.vel));
        if (over) return;
        if (phase === 'ready') {
          plan();
          if (!go.value) return;
          phase = 'run';
          t = 0;
          fell = false;
          plot.mark();
          sfx('whoosh', 0.5);
          return;
        }
        t += dt;
        if (phase === 'back') {
          const s = Math.min(1, t / 1.1);
          servo.ctrl = WAY * (1 - s * s * (3 - 2 * s));
          if (t < 1.3) return;
          put(turn, FROM, 0, DECK + 0.001);
          sfx('pop');
          phase = 'ready';
          return;
        }
        servo.ctrl = travelled(t);
        if (!fell && lost(turn)) {
          fell = true;
          sfx('thud');
          viz.pop('Oh no!', at.copy(cart.pos).setZ(0.42), 'danger');
          tell(`${t < ramp + 0.35 ? 'It fell at the start: the ramp up is too steep.' : 'It fell while braking: the ramp down is too steep.'}${turn > 0 ? ' One load back.' : ''}`);
        }
        if (phase === 'run' && t > trip) {
          phase = 'judge';
          if (!fell && isLate(turn)) tell(`Safe, but late: ${trip.toFixed(1)} s. The limit is ${LOADS[turn].limit.toFixed(1)} s.`);
        }
        if (phase !== 'judge' || t < trip + 0.7) return;
        if (!fell && !isLate(turn)) {
          viz.pop('Served!', at.copy(cart.pos).setZ(0.45), 'goal');
          sfx('ding');
          put(turn, 0.3 * turn - 0.3, -0.3, 0.001);
          pushes[turn] = top / ramp;
          turn++;
          if (turn < LOADS.length) tell(turn === 1 ? 'Next: a tall tower. It tips more easily.' : 'Next: loose peas in a flat dish. Very gentle now.');
        } else if (fell && turn > 0) turn--; // late costs only time, a fallen load costs the one before
        for (let i = turn; i < LOADS.length; i++) put(i, 0.3 * i - 0.3, -0.3, 0.001); // a falling load may have hit the others
        phase = 'back';
        t = 0;
      },
      progress: () => turn / LOADS.length,
      live(n) {
        n.v = top;
        n.t_ramp = ramp;
        n.a = top / ramp;
        n.load = turn;
        [n.jar, n.tower, n.peas] = pushes;
      },
      frame() {
        const load = Math.min(turn, LOADS.length - 1), { limit: most } = LOADS[load], late = isLate(load);
        const y = BOARD.y - 0.004;
        curve.empty();
        curve.piece(a.set(boardX(0), y + 0.008, BOARD.z), b.set(boardX(3.1), y + 0.008, BOARD.z), 0.003, QUANTITY.signal);
        curve.piece(a, b.set(boardX(0), y + 0.008, boardZ(2.1)), 0.003, QUANTITY.signal);
        curve.piece(a.set(boardX(0), y, BOARD.z), b.set(boardX(ramp), y, boardZ(top)), 0.006, QUANTITY.acceleration);
        curve.piece(b, a.set(boardX(trip - ramp), y, boardZ(top)), 0.006, QUANTITY.velocity);
        curve.piece(a, b.set(boardX(trip), y, BOARD.z), 0.006, QUANTITY.acceleration);
        endTag.number(trip, 's trip', 1).at(b, -0.05);
        endTag.color = late ? 'danger' : 'signal';
        limit.set(a.set(boardX(most), y, BOARD.z), b.set(boardX(most), y, boardZ(2.05)));
        limitTag.text = `${most.toFixed(1)} s limit`;
        limitTag.at(b, 0.05);
        if (phase === 'run' && t < trip) now.set(a.set(boardX(t), y - 0.01, BOARD.z), b.set(boardX(t), y - 0.01, boardZ(Math.abs(rail.vel))));
        else now.hide();
        accel.set(smooth, 0, 0);
        pull.set(at.copy(cart.pos).setY(-0.13).setZ(0.03), accel);
        pull.visible = pull.visible && phase === 'run' && Math.abs(smooth) > 0.5;
        bay.visible = turn < LOADS.length;
        face.mood = fell && phase !== 'ready' ? 'worried' : phase === 'run' ? 'calm' : 'happy';
      },
    };
  },

  *solution(s) {
    const to = (ramp: number, speed: number) => s.set('corner', [boardX(ramp), 0, boardZ(speed)], 0.8);
    s.say('An almost vertical line: the jar cannot follow.');
    yield s.tap('go');
    yield s.wait(0.5);
    yield s.until(() => s.run.ready());
    for (const [ramp, speed, text] of [
      [0.45, 1.6, 'A longer ramp pushes more gently.'],
      [0.75, 1.45, 'A tall tower tips sooner: flatter ramps.'],
      [0.9, 1.35, 'Peas roll at the smallest push: one long, gentle hill.'],
    ] as const) {
      s.say(text);
      yield s.wait(0.05);
      yield to(ramp, speed);
      yield s.wait(0.4);
      yield s.tap('go');
      yield s.wait(0.5);
      yield s.until(() => s.run.ready() || s.run.turn() === 3);
    }
  },
});
