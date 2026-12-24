import { bench, defineChallenge, v } from '@kit';
import { Dots, SHOW, towards, yawOf } from './l7a-wheels-parts.ts';

const R = 0.055, SIDE = 0.13, HIGH = 0.09; // metres: wheel radius, middle to wheel, pivots of the hull above the axles
const START = -0.72, END = 0.6, SPEED = 0.15; // metres, m/s
const GAP = 0.1; // metres that a wheel may hang on the whole way
const KEEP = 0.03; // seconds without contact before a wheel counts as hanging
const FOLDED = 0.6; // radians: a leg that bends this far no longer carries
const DOT = 0.015, DOTS = 540; // metres between the dots of a track

/** Half-buried rocks: x, side (1 is the far one), height. Left and right never match. */
const ROCKS = [
  [-0.38, -1, 0.045], [-0.24, 1, 0.05], [-0.05, -1, 0.055], [0.12, 1, 0.05], [0.3, -1, 0.045],
] as const;

/**
 * Two rovers. Each side is an arm on the pin at the hull. On the first it carries one wheel at each end.
 * On the second a short beam with two wheels, the bogie, hangs at its rear end.
 */
const ROVERS = [
  { name: 'four', y: -0.42, wheels: 4, front: 0.15, rear: -0.15 },
  { name: 'six', y: 0.42, wheels: 6, front: 0.2, rear: -0.1 },
] as const;
type Rover = (typeof ROVERS)[number];
const PINS = ['front', 'middle', 'rear'] as const;
const KNEE = 0.72; // where the leg of a wheel bends down, as a share of its distance

const names = ({ name, wheels }: Rover) => [-1, 1].flatMap((s) => (wheels === 4 ? ['front', 'rear'] : ['front', 'middle', 'rear']).map((at) => `${name}_${at}${s}`));
const wheel = (name: string, x: number, z: number) => `<body name="${name}" pos="${x} 0 ${z}"><joint name="${name}" axis="0 1 0" armature=".0008"/>
  <geom name="${name}" class="robot" type="cylinder" size="${R} .012" euler="90 0 0" mass=".15" friction="1.2 .005 .0001" priority="1" solref=".01 1" material="rubber"/>
  <geom class="show" type="cylinder" size="${R * 0.98} .024" euler="90 0 0" material="rubber"/>
  <geom name="hub_${name}" class="show" type="cylinder" size="${R * 0.62} .026" euler="90 0 0" material="steel"/>
  ${[0, 60, 120].map((a) => `<geom class="show" type="box" size="${R * 0.99} .025 .004" euler="0 ${a} 0" material="graphite"/>`).join('')}</body>`;
const bar = (x0: number, z0: number, x1: number, z1: number) => `<geom class="show" type="capsule" size=".009" fromto="${x0} 0 ${z0} ${x1} 0 ${z1}" material="brass"/>`;
const hinge = (name: string, range: number, damping: number) => `<joint name="${name}" axis="0 1 0" range="${-range} ${range}" damping="${damping}" armature=".001"/>`;

const side = (rover: Rover, s: number) => {
  const { name, front, rear } = rover, six = rover.wheels === 6, knee = front * KNEE, back = six ? rear : rear * KNEE, low = six ? -0.05 : 0;
  return `<body name="${name}_arm${s}" pos="0 ${s * SIDE} 0">${hinge(`${name}_pin_middle${s}`, 40, 0.05)}
    ${bar(0, 0, knee, 0)}${bar(0, 0, back, low)}
    <geom class="robot" type="capsule" size=".005" fromto="${back} 0 ${low} ${knee} 0 0" mass=".1" material="brass"/>
    <body name="${name}_leg${s}" pos="${knee} 0 0">${hinge(`${name}_pin_front${s}`, 55, 0.05)}
      ${bar(0, 0, front - knee, -HIGH)}<geom class="robot" type="sphere" size=".008" mass=".03" material="brass"/>${wheel(`${name}_front${s}`, front - knee, -HIGH)}
    </body>
    <body name="${name}_back${s}" pos="${back} 0 ${low}">${hinge(`${name}_pin_rear${s}`, 55, 0.03)}
      <geom class="robot" type="sphere" size=".008" mass=".05" material="brass"/>
      ${six ? `${bar(0, 0, -rear, -HIGH - low)}${bar(0, 0, rear, -HIGH - low)}${wheel(`${name}_middle${s}`, -rear, -HIGH - low)}${wheel(`${name}_rear${s}`, rear, -HIGH - low)}`
        : `${bar(0, 0, rear - back, -HIGH)}${wheel(`${name}_rear${s}`, rear - back, -HIGH)}`}
    </body></body>`;
};

export default defineChallenge({
  hook: 'Mars has no road. A wheel in the air pushes nothing.',
  goal: 'Loosen the right pins, so that every wheel leaves a track without a gap.',
  why: 'Mars rovers bend at exactly these pins. All six wheels push, with no springs at all.',
  hints: ['Red wheels hang in the air. Tap a yellow pin: the frame can bend there.', 'A leg with a loose knee folds. Beams that rock like a seesaw carry the hull.', 'Four wheels: only the middle pin. Six wheels: the middle and the rear pin.'],
  camera: { from: [START + 0.13, -1.62, 0.52], look: [START + 0.13, -0.42, 0.1], follow: 'view' },
  mat: { size: [2.1, 1.5] },
  controls: {
    pins: { type: 'grab', label: 'Tap', bodies: { front: 'Front pin', middle: 'Middle pin', rear: 'Rear pin' }, tap: true, maxForce: 0.05, arrowScale: 0.001 },
    drive: { type: 'hold', label: 'Drive', key: 'Space' },
  },
  mjcf: bench(`${SHOW}<default><default class="robot"><geom contype="1" conaffinity="0"/></default></default>
    <worldbody>
      <body name="view" mocap="true" pos="${START} ${ROVERS[0].y} 0"/>
      ${PINS.map((pin) => `<body name="${pin}" mocap="true" pos="0 0 1"><geom name="pin_${pin}" class="show" type="cylinder" size=".021 .01" euler="90 0 0" material="player"/>
        <geom name="bolt_${pin}" class="show" type="box" size=".015 .0115 .0045" euler="0 45 0" material="graphite"/></body>`).join('')}
      ${ROVERS.map((rover) => `${ROCKS.map(([x, s, h]) => `<geom type="ellipsoid" size=".075 .115 ${h}" pos="${x} ${rover.y + s * SIDE} 0" material="stone"/>`).join('')}
      <body name="${rover.name}" pos="${START} ${rover.y} ${R + HIGH}"><freejoint/>
        <geom class="robot" type="box" size=".13 .085 .03" pos="0 0 .035" mass="${rover.wheels === 4 ? 1.8 : 2.2}" material="shell"/>
        <geom class="show" type="box" size=".17 .1 .004" pos="-.02 0 .069" material="sky"/>
        <geom class="show" type="cylinder" size=".008 .04" pos=".1 0 .11" material="steel"/>
        <body name="${rover.name}_head" pos=".1 0 .17"><geom class="show" type="box" size=".035 .03 .025" material="shell"/></body>
        ${side(rover, -1)}${side(rover, 1)}
      </body>`).join('')}
    </worldbody>
    <equality>${ROVERS.map(({ name }) => `<joint joint1="${name}_pin_middle1" joint2="${name}_pin_middle-1" polycoef="0 -1 0 0 0" solref=".004 1" solimp=".99 .999 .001"/>
      ${PINS.flatMap((pin) => [-1, 1].map((s) => `<joint name="${name}_${pin}${s}" joint1="${name}_pin_${pin}${s}" solref=".03 1" solimp=".99 .999 .001"/>`)).join('')}`).join('')}</equality>
    <actuator>${ROVERS.flatMap(names).map((w) => `<velocity name="${w}" joint="${w}" kv=".2" forcerange="-.6 .6"/>`).join('')}</actuator>`),
  start({ sim, controls, viz, hud, tell, sfx }) {
    const rovers = ROVERS.map((rover) => ({
      ...rover, body: sim.body(rover.name), face: viz.face(sim.body(`${rover.name}_head`), v(0, -0.031, 0), 0.04), home: v(START, rover.y, R + HIGH),
      pins: PINS.map((pin) => sim.joint(`${rover.name}_pin_${pin}-1`)),
      joints: PINS.flatMap((pin) => [-1, 1].map((s) => sim.joint(`${rover.name}_pin_${pin}${s}`))),
      locks: PINS.map((pin) => [-1, 1].map((s) => sim.equality(`${rover.name}_${pin}${s}`))),
      zone: viz.zone('box', v(0.12, 0.2, 0.05), v(END + 0.05, rover.y, 0.05)),
      wheels: names(rover).map((name) => ({ geom: sim.geom(name), motor: sim.actuator(name), left: name.endsWith('-1') ? -1 : 1, joint: sim.joint(name), hub: `hub_${name}`, at: name.split('_')[1].replace(/-?1$/, ''), air: 0, gap: 0, marked: START, shown: -1 })),
    }));
    const view = sim.body('view'), pins = PINS.map((pin) => sim.body(pin)), loose = [false, false, false];
    const tags = PINS.map(() => viz.label('loose', 'player')), bolts = [-1, -1, -1];
    const firm = new Dots(DOTS, 'goal', 0.007), gaps = new Dots(DOTS, 'danger', 0.01);
    viz.add(firm.mesh);
    viz.add(gaps.mesh);
    const touching = hud.gauge({ label: 'Wheels on the ground', min: 0, max: 6, digits: 0, color: 'signal' });
    const longest = hud.gauge({ label: 'Gaps in one track', unit: 'cm', min: 0, max: 100 * GAP, color: 'danger', digits: 0 });
    const at = v(0, 0, 0), eye = v(START, ROVERS[0].y, 0), level = view.quat.clone().identity();
    let turn = 0, speed = 0, held: string | null = null, down = 4, gap = 0, dots = 0, stuck = false, fresh = true, folded = false, told = false, rough = 0, bent = 0; // of this drive: gaps of the worst wheel in metres, largest angle of a loose pin
    const wipe = () => {
      for (let i = 0; i < DOTS; i++) {
        firm.set(i, 0, 0, 0, 0);
        gaps.set(i, 0, 0, 0, 0);
      }
      dots = 0;
    };
    wipe();
    /** Puts the rover back on the start line. The pins stay as they are. */
    const again = (rover: (typeof rovers)[number]) => {
      rover.body.place(rover.home, level);
      for (const joint of rover.joints) joint.pos = joint.vel = 0;
      for (const w of rover.wheels) {
        w.joint.vel = w.air = w.gap = 0;
        w.marked = START;
      }
      sim.forward();
      wipe();
      gap = speed = bent = 0;
      stuck = false;
    };
    return {
      turn: () => turn, x: () => rovers[Math.min(turn, 1)].body.pos.x, stuck: () => stuck, loose, gap: () => gap,
      step(dt) {
        const rover = rovers[Math.min(turn, 1)], { x } = rover.body.pos;
        const { body } = controls.pins.value;
        if (body !== held) {
          held = body;
          const i = PINS.indexOf(body as (typeof PINS)[number]);
          if (i >= 0 && turn < 2) {
            loose[i] = !loose[i];
            for (const lock of rover.locks[i]) lock.active = !loose[i];
            if (!stuck) again(rover); // one track is drawn with one choice of pins
            told = false;
            sfx('tap');
          }
        }
        // Legs with a loose knee. On the six-wheeler the rear pin carries a beam with two wheels, which cannot fold.
        folded = (loose[0] && Math.abs(rover.pins[0].pos) > FOLDED) || (loose[2] && turn === 0 && Math.abs(rover.pins[2].pos) > FOLDED);
        if (folded && !told) {
          told = true;
          sfx('thud');
          tell(`With a loose knee the ${Math.abs(rover.pins[0].pos) > FOLDED ? 'front' : 'rear'} leg folds and carries nothing. Tap that pin again.`);
        }
        if (!controls.drive.value) fresh = true;
        const go = controls.drive.value && fresh && turn < 2 && !folded;
        if (stuck && go) again(rover);
        speed = stuck || folded || turn === 2 ? 0 : towards(speed, go ? SPEED : 0, 1.5 * dt);
        down = 0;
        // It steers itself: a side that hangs back at a rock would else turn it past the next ones.
        const steer = Math.max(-0.6, Math.min(0.6, 3 * yawOf(rover.body.quat) + 6 * (rover.body.pos.y - rover.home.y)));
        const way = Math.abs(rover.body.vel.x) * dt; // also while it rolls on after the button: a wheel hangs there just the same
        for (const w of rover.wheels) {
          w.motor.ctrl = (speed * (1 + w.left * steer)) / R; // when the motor stops, its gears hold the wheel
          w.air = sim.contactForce(w.geom) > 0 ? 0 : w.air + dt;
          if (w.air > KEEP) w.gap += way; // all gaps of a track count: a stiff rover driven in jerks rocks from wheel to wheel
          else down++;
          gap = Math.max(gap, w.gap);
          const { pos } = w.geom;
          if (dots < DOTS && pos.x > w.marked + DOT) {
            w.marked = pos.x;
            (w.air > KEEP ? gaps : firm).set(dots++, pos.x, pos.y, pos.z - R + 0.004);
          }
          if (w.gap > GAP && !stuck) {
            stuck = true;
            fresh = false;
            sfx('thud');
            tell(`The ${w.at} wheel hung in the air: ${loose[0] ? 'the front leg has a loose knee and carries nothing'
              : !loose[1] ? (loose[2] ? 'the left and right arms cannot tilt apart' : 'a stiff frame wobbles like a table on a stone')
                : 'the pair behind is still one stiff piece'}. Change a pin, then drive again.`);
          }
        }
        if (speed > 0) for (const pin of rover.pins) bent = Math.max(bent, Math.abs(pin.pos));
        if (turn < 2 && !stuck && !folded && x > END) {
          sfx('ding');
          viz.pop(`${rover.wheels.length} tracks, no gap`, rover.body.pos, 'goal');
          rover.zone.fill = 1;
          turn++;
          rough = gap;
          speed = gap = 0;
          fresh = false; // the next rover waits until the button is pressed again
          if (turn === 1) {
            bent = 0;
            loose.fill(false);
            wipe();
            tell('This one has six wheels. The rear pin now holds a beam with two of them.');
          }
        }
        // The yellow pins and the view belong to the rover whose turn it is.
        const now = rovers[Math.min(turn, 1)];
        for (let i = 0; i < 3; i++) {
          const k = 3 * now.pins[i].id, { xanchor } = sim.data;
          pins[i].place(at.set(xanchor[k], xanchor[k + 1] - 0.024, xanchor[k + 2]), level);
        }
        const follow = Math.min(1, dt / 0.3);
        eye.x += (Math.max(START, Math.min(END, now.body.pos.x)) - eye.x) * follow;
        eye.y += (now.y - eye.y) * follow;
        view.place(eye);
      },
      progress: () => (turn === 2 ? 1 : (turn + 0.95 * Math.max(0, Math.min(1, (rovers[turn].body.pos.x - START) / (END - START)))) / 2),
      frame() {
        const now = rovers[Math.min(turn, 1)];
        for (const w of now.wheels) {
          const state = w.air > KEEP ? 1 : 0;
          if (state !== w.shown) viz.tint(w.hub, state ? 0xe5484d : 0x3fb573, state ? 0.5 : 0.1);
          w.shown = state;
        }
        for (let i = 0; i < 3; i++) {
          tags[i].visible = loose[i] && turn < 2;
          tags[i].at(pins[i].pos, 0.05);
          if (+loose[i] !== bolts[i]) viz.tint(`bolt_${PINS[i]}`, loose[i] ? 0xffc53d : 0x3b4252, 0.1);
          bolts[i] = +loose[i];
        }
        touching.set(down);
        longest.set(100 * gap);
        now.face.mood = turn === 2 ? 'happy' : folded ? 'dizzy' : stuck ? 'worried' : 'calm';
      },
      live(n) {
        n.w = n.wheels = rovers[Math.min(turn, 1)].wheels.length;
        n.s = n.w - 3;
        n.down = down;
        n.rough = Math.ceil(100 * rough);
        n.bent = (bent * 180) / Math.PI;
      },
    };
  },
  *solution(s) {
    const { run } = s;
    const tap = function* (pin: (typeof PINS)[number]) {
      const { x, y, z } = s.sim.body(pin).pos;
      yield s.drag('pins', pin, [x, y, z], 0.1);
      yield s.drop('pins');
      yield s.wait(0.3);
    };
    s.say('A stiff frame first: on a rock, one wheel always hangs.');
    yield s.hold('drive', () => run.stuck());
    s.say('Loosen the middle pin: both arms rock, and the wheel drops.');
    yield s.wait(0.6);
    yield* tap('middle');
    yield s.wait(1);
    yield s.hold('drive', () => run.turn() === 1);
    s.say('Six wheels: the pair behind needs a pin of its own.');
    yield s.wait(0.8);
    yield* tap('middle');
    yield* tap('rear');
    yield s.hold('drive', () => run.turn() === 2);
  },
});
