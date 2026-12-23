import { Curve, Mesh, MeshStandardMaterial, TubeGeometry, Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';

/** Millimetres the nut moves per turn, and how many threads run side by side to do that. */
const THREADS = { coarse: { lead: 96, starts: 4 }, medium: { lead: 32, starts: 2 }, fine: { lead: 8, starts: 1 } } as const;
const CLICKS = 8; // steps of the motor per turn: it cannot stop in between
const RATE = 24, REPEAT = 0.25; // clicks per second while a button is held, after this many seconds
const START = -0.33, END = 0.34, HALF = 0.44; // reach of the nut, half the length of the rod
/** Halfway between two clicks of the coarse thread, so that it can only jump over them. */
const HOLES = [START + 0.15, START + 0.33, START + 0.606] as const;
const PIN = 0.01, HOLE = 0.013, TOP = 0.13, ROD = 0.33, UP = TOP + 0.035; // sizes and heights in metres

class Helix extends Curve<Vector3> {
  private readonly lead: number;
  private readonly phase: number;
  constructor(lead: number, phase: number) { super(); this.lead = lead; this.phase = phase; }
  override getPoint(t: number, out = new Vector3()): Vector3 {
    const x = (2 * t - 1) * HALF, a = (x / this.lead + this.phase) * 2 * Math.PI;
    return out.set(x, 0.017 * Math.cos(a), 0.017 * Math.sin(a));
  }
}

const EDGES = [-0.4, ...HOLES, 0.4];

export default defineChallenge({
  hook: 'The motor turns in rough clicks. The pin needs millimetres.',
  goal: 'Put the pin into all three holes.',
  why: 'A 3D printer sets its layers with a lead screw: one rough motor step becomes a tiny, exact move.',
  hints: ['One click of the motor always moves the nut by the same distance.', 'The coarse thread jumps right over the hole. Try another thread.', 'Medium: hold the arrow, then tap it click by click until the number is below 3 mm.'],
  camera: { from: [0, -1.4, 0.66], look: [0, 0, 0.21] },
  mat: { size: [1.2, 0.6] },
  controls: {
    left: { type: 'hold', label: 'Turn back', key: 'ArrowLeft' },
    right: { type: 'hold', label: 'Turn', key: 'ArrowRight' },
    poke: { type: 'hold', label: 'Pin down', key: 'Space' },
    thread: { type: 'choice', label: 'Thread', options: { coarse: 'Coarse', medium: 'Medium', fine: 'Fine' }, value: 'coarse' },
  },

  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      ${EDGES.slice(1).map((to, i) => {
        const a = EDGES[i] + (i > 0 ? HOLE : 0), b = to - (i < HOLES.length ? HOLE : 0);
        return `<geom type="box" size="${(b - a) / 2} .05 .035" pos="${(a + b) / 2} 0 ${TOP - 0.035}" material="wood" friction=".1"/>`;
      }).join('')}
      <geom class="ghost" type="box" size=".4 .05 .03" pos="0 0 .03" material="graphite"/>
      <geom class="ghost" type="box" size=".05 .05 .19" pos="-.5 0 .19" material="shell"/>
      <geom class="ghost" type="box" size=".02 .05 .19" pos=".46 0 .19" material="shell"/>
      <geom class="ghost" type="capsule" size=".008" fromto="-.46 .05 ${ROD} .45 .05 ${ROD}" material="steel"/>
      <body name="screw" pos="0 0 ${ROD}">
        <joint name="screw" axis="-1 0 0" armature=".002"/>
        <geom class="ghost" type="cylinder" size=".015 ${HALF}" euler="0 90 0" mass=".5" material="steel"/>
        <geom class="ghost" type="cylinder" size=".045 .012" pos="-.565 0 0" euler="0 90 0" mass=".1" material="graphite"/>
        <geom class="ghost" type="capsule" size=".009" fromto="-.58 0 0 -.58 0 .035" mass=".01" material="brass"/>
      </body>
      <body name="nut" pos="${START} 0 ${ROD}">
        <joint name="nut" type="slide" axis="1 0 0"/>
        <geom class="ghost" type="box" size=".045 .03 .03" mass=".5" material="brass"/>
        <geom class="ghost" type="box" size=".04 .035 .035" pos="0 0 .065" mass=".3" material="shell"/>
        <geom class="ghost" type="cylinder" size=".018 .025" pos="0 -.045 -.03" mass=".1" material="graphite"/>
        <body name="pin" pos="0 -.045 0">
          <joint name="pin" type="slide" axis="0 0 1" damping="2"/>
          <geom type="capsule" size="${PIN}" fromto="0 0 0 0 0 ${UP + PIN - ROD}" mass=".1" material="player" condim="1" priority="1" solref=".004 1"/>
        </body>
      </body>
    </worldbody>
    <equality><joint name="thread" joint1="nut" joint2="screw" polycoef="0 1 0 0 0" solref=".004 1" solimp=".99 .999 .001"/></equality>
    <actuator>
      <position name="motor" joint="screw" kp="40" dampratio="1"/>
      <position name="pin" joint="pin" kp="400" dampratio="1" forcerange="-12 12"/>
    </actuator>`),

  start({ sim, controls, viz, hud, tell, sfx }) {
    const nut = sim.body('nut'), slide = sim.joint('nut'), turned = sim.joint('screw'), grip = sim.equality('thread'), pin = sim.joint('pin'), screw = sim.body('screw'), motor = sim.actuator('motor'), push = sim.actuator('pin');
    const steel = new MeshStandardMaterial({ color: 0x8f9bad, metalness: 0.7, roughness: 0.3 });
    const threads = Object.entries(THREADS).flatMap(([name, { lead, starts }]) => Array.from({ length: starts }, (_, i) => {
      const curve = new Helix(lead / 1000, i / starts), turns = (2 * HALF * 1000) / lead;
      const mesh = viz.add(new Mesh(new TubeGeometry(curve, Math.ceil(turns * 14), 0.0028, 5), steel));
      mesh.position.set(0, 0, ROD);
      mesh.castShadow = true;
      return { name, mesh };
    }));
    const face = viz.face(nut, v(0, -0.036, 0.067), 0.032);
    const zones = HOLES.map((x) => viz.zone('box', v(HOLE, 0.05, 0.034), v(x, 0, TOP - 0.034)));
    const miss = viz.line('signal', { width: 0.003 }), number = viz.label('', 'signal');
    const step = viz.label('', 'player');
    const gauge = hud.gauge({ label: 'Pin to hole', unit: 'mm', min: 0, max: 100, digits: 0, color: 'signal', goal: [0, 3] });
    const a = v(0, -0.056, TOP + 0.012), b = v(0, -0.056, TOP + 0.012), over = v(0, 0, TOP + 0.1);
    let thread = '', click = 1, clicks = 0, wait = 0, done = 0, down = 0, told = false;
    const off = () => (nut.pos.x - HOLES[Math.min(done, 2)]) * 1000;
    /** Another rod, with the nut on the nearest click. The filled holes stay filled. */
    const fit = () => {
      const { lead } = THREADS[controls.thread.value];
      thread = controls.thread.value;
      click = lead / CLICKS;
      clicks = Math.round((slide.pos * 1000) / click);
      turned.pos = motor.ctrl = (clicks / CLICKS) * 2 * Math.PI;
      slide.pos = (clicks * click) / 1000;
      sim.model.eq_data[grip.address + 1] = lead / 2000 / Math.PI;
      for (const { name, mesh } of threads) mesh.visible = name === thread;
      step.text = `1 click = ${click} mm`;
    };
    fit();
    return {
      off, done: () => done,
      step(dt) {
        const free = pin.pos > -0.02; // a pin in a hole would bend
        controls.thread.enabled = free;
        if (thread !== controls.thread.value) fit();
        controls.left.enabled = controls.right.enabled = free;
        const way = free && !controls.poke.value ? Number(controls.right.value) - Number(controls.left.value) : 0;
        if (way === 0) wait = 0;
        else if (wait === 0 || (wait -= dt) <= 0) {
          wait = wait === 0 ? REPEAT : wait + 1 / RATE;
          const next = Math.min(Math.round(((END - START) * 1000) / click), Math.max(0, clicks + way));
          if (next !== clicks) sfx('tap', 0.25);
          clicks = next;
        }
        const aim = (clicks / CLICKS) * 2 * Math.PI, most = 30 * dt;
        motor.ctrl += Math.min(most, Math.max(-most, aim - motor.ctrl));

        push.ctrl = controls.poke.value ? -0.09 : 0;
        down = controls.poke.value ? down + dt : 0;
        if (down === 0) told = false;
        if (done === HOLES.length || down < 0.5 || told) return;
        told = true;
        if (pin.pos < -0.07 && Math.abs(off()) < 5) {
          over.x = nut.pos.x;
          viz.pop('In!', over, 'goal');
          zones[done].fill = 1;
          done++;
          sfx('ding');
        } else {
          sfx('thud');
          const by = Math.abs(off());
          tell(pin.pos < -0.07 ? 'That hole is done. Go to the next one.'
            : by < click && click > 6 ? `Missed. One click is ${click} mm: this thread jumps over the hole.`
              : `Missed by ${by.toFixed(0)} mm.`);
        }
      },
      progress: () => done / HOLES.length,
      live(n) {
        n.L = (click * CLICKS) / 1000;
        n.n = turned.pos / 2 / Math.PI;
        n.x = n.L * n.n;
      },
      frame() {
        for (const { mesh } of threads) mesh.quaternion.copy(screw.quat);
        const by = off(), busy = done < HOLES.length;
        gauge.set(busy ? Math.abs(by) : 0);
        a.x = nut.pos.x;
        b.x = HOLES[Math.min(done, 2)];
        miss.visible = number.visible = busy;
        if (busy) {
          miss.set(a, b);
          number.number(Math.abs(by), 'mm').at(a, -0.1);
        }
        step.at(nut.pos, 0.15);
        face.mood = !busy ? 'happy' : told ? 'dizzy' : Math.abs(by) < 3 ? 'happy' : 'calm';
      },
    };
  },

  *solution(s) {
    const go = function* (near: number) {
      yield s.hold('right', () => s.run.off() > -near);
      yield s.wait(0.4);
    };
    s.say('A coarse thread is fast, but every click is a big jump.');
    yield* go(14);
    yield s.hold('poke', 0.8);
    yield s.wait(0.4);
    yield s.hold('right', 0.05);
    yield s.wait(0.4);
    yield s.hold('poke', 0.8);
    s.say('Medium thread: slower, but each click is only 4 mm.');
    yield s.wait(0.4);
    yield s.set('thread', 'medium');
    yield s.wait(0.4);
    for (const text of ['Go close, then click by click.', 'The same again.', 'Many turns, still exact.']) {
      const before = s.run.done();
      s.say(text);
      if (s.run.off() < -20) yield* go(20);
      while (Math.abs(s.run.off()) > 2.2) {
        yield s.hold(s.run.off() < 0 ? 'right' : 'left', 0.05);
        yield s.wait(0.2);
      }
      yield s.hold('poke', () => s.run.done() > before);
      yield s.wait(0.6);
    }
  },
});
