import { bench, defineChallenge, QUANTITY, v } from '@kit';
import { battery, Flow, wire } from './l4-drive-circuit.ts';

const CELL = 12, OHMS = 3, KE = 20; // volts, motor winding, volts per (m/s) of the cart (also newtons per amp)
const TOP = 0.86, LOW = 0.36, MID = (TOP + LOW) / 2, LEG = 0.27, BACK = 0.14; // the H: heights and half width in metres
const HINGE = 0.05, BLADE = 0.1; // a switch: below and above the middle of its gap
const PAD = 0.45, WHEEL = 0.07;
const PADS = [PAD, -PAD, 0] as const;
const UPPER = (TOP + MID) / 2, LOWER = (LOW + MID) / 2;
const SWITCHES = { tl: [-LEG, UPPER], tr: [LEG, UPPER], bl: [-LEG, LOWER], br: [LEG, LOWER] } as const;
type Leg = keyof typeof SWITCHES;
const LEGS = Object.keys(SWITCHES) as Leg[];
const CELL_X = -0.62, CELL_Z = 0.61;

/** The way of the current: down the leg at `x`, through the motor and out at the other side. */
const across = (x: number) => [[CELL_X, CELL_Z], [CELL_X, TOP], [x, TOP], [x, MID], [-x, MID], [-x, LOW], [CELL_X, LOW], [CELL_X, CELL_Z]] as const;
/** The motor's own loop when both switches at `z` are closed. */
const round = (z: number) => [[-LEG, MID], [LEG, MID], [LEG, z], [-LEG, z], [-LEG, MID]] as const;
const short = (x: number) => [[CELL_X, CELL_Z], [CELL_X, TOP], [x, TOP], [x, LOW], [CELL_X, LOW], [CELL_X, CELL_Z]] as const;

export default defineChallenge({
  hook: 'One battery, one motor, four switches. Where is reverse?',
  goal: 'Stop the cart on each green pad. Never short the battery.',
  why: 'Every motor driver has an H-bridge: it turns wheels and joints both ways, and brakes them without extra parts.',
  hints: ['Current must enter the motor on one side and leave it on the other.', 'Top left with low right drives one way. The other diagonal drives back.', 'Open the top one, close both low ones: the motor brakes itself.'],
  simplified: 'The current comes from a small motor and battery model. Real bridges use four MOSFETs instead of levers.',
  camera: { from: [-0.08, -2.25, 0.85], look: [-0.08, 0, 0.52] },
  mat: { size: [1.7, 0.8] },
  controls: {
    tl: { type: 'toggle', label: 'Top left', key: 'KeyQ' },
    tr: { type: 'toggle', label: 'Top right', key: 'KeyE' },
    bl: { type: 'toggle', label: 'Low left', key: 'KeyA' },
    br: { type: 'toggle', label: 'Low right', key: 'KeyD' },
  },
  mjcf: bench(`
    <default><geom contype="0" conaffinity="0"/>
      <default class="solid"><geom contype="1" conaffinity="1" condim="1" solref=".03 .5"/></default></default>
    <worldbody>
      ${battery(CELL_X, BACK, CELL_Z)}
      ${wire([[CELL_X, CELL_Z + 0.08], [CELL_X, TOP], [LEG, TOP], [LEG, UPPER + HINGE]], BACK, 'iron', 0.009)}
      ${wire([[-LEG, TOP], [-LEG, UPPER + HINGE]], BACK, 'iron', 0.009)}
      ${wire([[CELL_X, CELL_Z - 0.07], [CELL_X, LOW], [LEG, LOW], [LEG, LOWER - HINGE]], BACK, 'iron', 0.009)}
      ${wire([[-LEG, LOW], [-LEG, LOWER - HINGE]], BACK, 'iron', 0.009)}
      ${[-LEG, LEG].map((x) => wire([[x, UPPER - HINGE], [x, LOWER + HINGE]], BACK, 'iron', 0.009)).join('')}
      ${wire([[-LEG, MID], [LEG, MID]], BACK, 'iron', 0.009)}
      ${LEGS.map((name) => {
        const [x, z] = SWITCHES[name], out = Math.sign(x);
        return `<geom type="sphere" size=".016" pos="${x} ${BACK} ${z + HINGE}" material="brass"/>
          <body name="${name}" pos="${x} ${BACK - 0.01} ${z - HINGE}"><joint name="${name}" axis="0 ${out} 0" range="0 50" armature=".001"/>
          <geom type="sphere" size=".016" mass=".01" material="brass"/>
          <geom name="${name}" type="capsule" size=".011" fromto="0 0 0 0 0 ${BLADE}" mass=".02" material="player"/></body>`;
      }).join('')}
      <geom type="cylinder" size=".075 .04" pos="0 ${BACK} ${MID}" euler="90 0 0" material="graphite"/>
      <body name="pulley" pos="0 ${BACK - 0.06} ${MID}"><joint name="pulley" axis="0 1 0" armature=".0005"/>
        <geom type="cylinder" size=".055 .01" euler="90 0 0" mass=".05" material="steel"/>
        <geom type="box" size=".045 .004 .008" pos="0 -.012 0" mass=".01" material="sky"/></body>
      <geom type="box" size=".72 .012 .008" pos="0 0 .035" material="steel"/>
      <geom class="solid" type="box" size=".012 .06 .05" pos="-.72 0 .05" material="rubber"/>
      <geom class="solid" type="box" size=".012 .06 .05" pos=".72 0 .05" material="rubber"/>
      <body name="cart" pos="0 0 .1"><joint name="cart" type="slide" axis="1 0 0" damping="20"/>
        <geom class="solid" type="box" size=".08 .055 .04" mass="20" material="shell"/>
        ${[-0.05, 0.05].map((x) => `<geom type="cylinder" size=".024 .02" pos="${x} -.03 -.036" euler="90 0 0" mass=".05" material="rubber"/>`).join('')}
        <site name="roof" pos="0 0 .045"/></body>
    </worldbody>
    <equality><joint joint1="pulley" joint2="cart" polycoef="0 ${1 / WHEEL} 0 0 0" solref=".004 1"/></equality>
    <actuator><motor name="drive" joint="cart"/>
      ${LEGS.map((name) => `<position name="${name}" joint="${name}" kp=".6" dampratio="1"/>`).join('')}</actuator>`),
  start({ sim, controls, viz, hud, tell, fail, sfx, hold }) {
    const cart = sim.body('cart'), slide = sim.joint('cart'), drive = sim.actuator('drive');
    const face = viz.face(cart, v(0, -0.057, 0.004), 0.05), zone = viz.zone('box', v(0.1, 0.08, 0.075), v(PADS[0], 0, 0.085));
    const speed = viz.arrow('velocity', { scale: 0.4 }), above = v(0, 0, 0.2), way = v(0, 0, 0);
    const legs = LEGS.map((name) => ({ name, closed: controls[name], servo: sim.actuator(name), was: false }));
    const plot = hud.plot({ label: 'Motor current', unit: 'A', min: -8, max: 8, seconds: 6, lines: [{ label: 'Current', color: 'electric' }] });
    const flows = { right: new Flow(viz, across(-LEG), BACK - 0.02), left: new Flow(viz, across(LEG), BACK - 0.02), top: new Flow(viz, round(TOP), BACK - 0.02), low: new Flow(viz, round(LOW), BACK - 0.02) };
    const sparks = [-LEG, LEG].map((x) => new Flow(viz, short(x), BACK - 0.02, 'danger', 0.018)), belt = [-1, 1].map(() => viz.line('signal', { width: 0.003 }));
    const { tl, tr, bl, br } = controls;
    let parked = hold(0.8), pad = 0, current = 0, share = 0, route: keyof typeof flows | null = null, blown = -1, coasting = 0;
    const time = { right: 0, left: 0, brake: 0 }; // seconds that each way was used, for the line after a win
    const a = v(0, BACK - 0.06, MID), b = v(0, BACK - 0.06, 0.06), bang = v(0, BACK - 0.03, MID);
    return {
      pad: () => pad,
      step(dt) {
        for (const leg of legs) {
          leg.servo.ctrl = leg.closed.value ? 0 : 0.8;
          if (leg.closed.value !== leg.was) { leg.was = leg.closed.value; sfx('tap'); }
        }
        const left = tl.value && bl.value, right = tr.value && br.value;
        if ((left || right) && blown < 0 && pad < PADS.length) {
          blown = left ? 0 : 1;
          bang.x = left ? -LEG : LEG;
          viz.puff(bang, undefined, { count: 24, spread: 0.6 });
          sfx('pop');
          fail('Both switches on one side: a short circuit. The battery skips the motor.');
        }
        route = left || right ? null : tl.value && br.value ? 'right' : tr.value && bl.value ? 'left' : tl.value && tr.value ? 'top' : bl.value && br.value ? 'low' : null;
        const push = route === 'right' ? CELL : route === 'left' ? -CELL : 0;
        current = route ? (push - KE * slide.vel) / OHMS : 0;
        drive.ctrl = KE * current;
        plot.push(current);
        if (route && pad < PADS.length && Math.abs(slide.vel) > 0.03) time[route === 'right' || route === 'left' ? route : 'brake'] += dt;
        coasting = !route && Math.abs(slide.vel) > 0.3 ? coasting + dt : 0;
        if (coasting > 0.6) { coasting = -5; tell('All open: nothing drives it and nothing stops it.'); }
      },
      progress() {
        if (pad === PADS.length) return 1;
        zone.fill = share = parked(Math.abs(slide.pos - PADS[pad]) < 0.07 && Math.abs(slide.vel) < 0.03);
        if (share < 1) return (pad + share * 0.95) / PADS.length;
        viz.pop('Parked!', cart.pos, 'goal');
        sfx('ding');
        pad++;
        parked = hold(0.8);
        share = 0;
        if (pad < PADS.length) tell(pad === 1 ? 'Now the other way.' : 'Last one: the middle.');
        return pad / PADS.length;
      },
      live(n) {
        // An end that hangs on no switch shows what the rolling motor makes itself.
        const own = KE * slide.vel, end = (top: boolean, low: boolean) => (top === low ? undefined : top ? CELL : 0), l = blown < 0 ? end(tl.value, bl.value) : 0, r = blown < 0 ? end(tr.value, br.value) : 0;
        n.V_r = r ?? (l === undefined ? 0 : l - own);
        n.V_l = l ?? n.V_r + own;
        n.U = n.V_l - n.V_r;
        n.v = slide.vel;
        n.short = blown < 0 ? 0 : 1;
        n.route = route === 'right' || route === 'left' ? 1 : route ? 2 : 0;
        n.right = time.right;
        n.left = time.left;
        n.brakes = time.brake;
      },
      frame() {
        zone.pos.x = PADS[Math.min(pad, PADS.length - 1)];
        zone.visible = pad < PADS.length;
        above.x = slide.pos;
        way.x = slide.vel;
        speed.set(above, way);
        flows.right.run(route === 'right' ? current * 0.25 : 0, sim.time);
        flows.left.run(route === 'left' ? -current * 0.25 : 0, sim.time);
        flows.top.run(route === 'top' ? current * 0.25 : 0, sim.time);
        flows.low.run(route === 'low' ? current * 0.25 : 0, sim.time);
        sparks.forEach((flow, i) => flow.run(blown === i ? 1.2 : 0, sim.time));
        belt.forEach((line, i) => { a.x = b.x = (i - 0.5) * 0.11; line.set(a, b); });
        for (const { name, closed } of legs) viz.tint(name, closed.value ? QUANTITY.electric : QUANTITY.player, closed.value ? 0.4 : 0);
        face.mood = pad === PADS.length || share > 0.1 ? 'happy' : blown >= 0 ? 'dizzy' : coasting > 0.3 ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    const cart = s.sim.joint('cart');
    s.say('One diagonal: current runs left to right through the motor.');
    yield s.set('br', true);
    yield s.set('tl', true);
    yield s.until(() => cart.pos > PAD - 0.08);
    s.say('Top open, both low ones closed: the spinning motor brakes itself.');
    yield s.set('tl', false);
    yield s.set('bl', true);
    yield s.until(() => s.run.pad() === 1);
    s.say('The other diagonal turns the current round. First open, then close.');
    yield s.set('br', false);
    yield s.set('tr', true);
    yield s.until(() => cart.pos < -PAD + 0.08);
    yield s.set('tr', false);
    yield s.set('br', true);
    yield s.until(() => s.run.pad() === 2);
    s.say('And back to the middle.');
    yield s.set('bl', false);
    yield s.set('tl', true);
    yield s.until(() => cart.pos > -0.08);
    yield s.set('tl', false);
    yield s.set('bl', true);
    yield s.wait(2);
  },
});
