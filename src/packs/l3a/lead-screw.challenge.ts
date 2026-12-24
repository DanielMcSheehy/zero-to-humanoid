import { Curve, Mesh, MeshStandardMaterial, TubeGeometry, Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';

/** Millimetres the nut moves per turn, and how many threads run side by side to do that. */
const THREADS = { coarse: { lead: 96, starts: 4 }, fine: { lead: 8, starts: 1 } } as const;
const CLICKS = 8, RATE = 20; // steps of the motor per turn, as it cannot stop in between, and per second at full speed
const STAY = 12; // seconds a block waits: enough for a long way in big steps, too short for it in small ones
const FAR = 280, FIRST = 30, LAST = 640; // mm: least way to the next hole, and where holes can be
const NEED = 3; // holes to fill
const START = -0.33, END = 0.34, HALF = 0.44; // reach of the nut, half the length of the rod
const PIN = 0.01, HOLE = 0.013, TOP = 0.13, ROD = 0.33, UP = TOP + 0.035; // sizes and heights in metres
const BLOCK = 0.055, TAU = 2 * Math.PI; // half the length of the block with the hole

class Helix extends Curve<Vector3> {
  private readonly lead: number;
  private readonly phase: number;
  constructor(lead: number, phase: number) { super(); this.lead = lead; this.phase = phase; }
  override getPoint(t: number, out = new Vector3()): Vector3 {
    const x = (2 * t - 1) * HALF, a = (x / this.lead + this.phase) * TAU;
    return out.set(x, 0.017 * Math.cos(a), 0.017 * Math.sin(a));
  }
}

export default defineChallenge({
  hook: 'The motor turns in rough clicks. The pin needs millimetres, and soon.',
  goal: 'Put the pin into three holes before each block rolls on.',
  why: 'A machine tool races close with big steps, then creeps the last bit. The lead of its screw sets both.',
  hints: ['Turn with both threads. What does one click do to the nut?', 'The coarse thread jumps right over the hole. The fine one crawls.', 'Rush close with the coarse thread, then change to the fine one.'],
  camera: { from: [0, -1.4, 0.66], look: [0, 0, 0.21] },
  mat: { size: [1.2, 0.6] },
  controls: {
    turn: { type: 'slider', label: 'Turn the screw', min: -1, max: 1, value: 0, spring: true, keys: ['ArrowLeft', 'ArrowRight'] },
    thread: { type: 'choice', label: 'Thread', options: { coarse: 'Coarse', fine: 'Fine' }, value: 'coarse' },
    poke: { type: 'hold', label: 'Pin down', key: 'Space' },
  },

  mjcf: bench(`
    <default><default class="ghost"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      <body name="block" mocap="true" pos="0 0 ${TOP - 0.035}">
        ${[-1, 1].map((side) => `<geom type="box" size="${(BLOCK - HOLE) / 2} .05 .035" pos="${(side * (BLOCK + HOLE)) / 2} 0 0" material="wood" friction=".1"/>`).join('')}
        <geom class="ghost" type="box" size="${HOLE} .002 .035" pos="0 .048 0" material="wood"/>
      </body>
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

  start({ sim, controls, rng, viz, hud, tell, sfx }) {
    const nut = sim.body('nut'), turned = sim.joint('screw'), grip = sim.equality('thread'), pin = sim.joint('pin'), screw = sim.body('screw'), motor = sim.actuator('motor'), push = sim.actuator('pin'), block = sim.body('block');
    const steel = new MeshStandardMaterial({ color: 0x8f9bad, metalness: 0.7, roughness: 0.3 });
    const threads = Object.entries(THREADS).flatMap(([name, { lead, starts }]) => Array.from({ length: starts }, (_, i) => {
      const mesh = viz.add(new Mesh(new TubeGeometry(new Helix(lead / 1000, i / starts), Math.ceil(((2000 * HALF) / lead) * 14), 0.0028, 5), steel));
      mesh.position.set(0, 0, ROD);
      mesh.castShadow = true;
      return { name, mesh };
    }));
    const face = viz.face(nut, v(0, -0.036, 0.067), 0.032), zone = viz.zone('box', v(HOLE, 0.05, 0.034), v(0, 0, TOP - 0.034));
    const miss = viz.line('signal', { width: 0.003 }), number = viz.label('', 'signal'), step = viz.label('', 'signal');
    const gauge = hud.gauge({ label: 'Block stays', unit: 's', min: 0, max: STAY, digits: 0, color: 'signal' });
    const a = v(0, -0.056, TOP + 0.012), b = v(0, -0.056, TOP + 0.012), over = v(0, 0, TOP + 0.1), at = v(0, 0, TOP - 0.035);
    let thread = '', click = 0, angle = 0, zero = 0, place = 0; // mm per click; motor aim; its angle when this thread went in; mm from START
    let part = 0, done = 0, down = 0, told = false, dizzy = 0;
    let hole = 0, from = 0, clock = 0; // mm from START to the hole now and before it rolled on; seconds in this phase
    let phase: 'roll' | 'stay' | 'in' = 'roll';
    /** The other rod goes in with the nut where it is. */
    const fit = () => {
      const { lead } = THREADS[controls.thread.value];
      if (thread) sfx('tap');
      thread = controls.thread.value;
      click = lead / CLICKS;
      place = Math.min((END - START) * 1000, Math.max(0, place));
      zero = angle;
      sim.model.eq_data[grip.address] = (place - (lead * angle) / TAU) / 1000;
      sim.model.eq_data[grip.address + 1] = lead / 1000 / TAU;
      for (const { name, mesh } of threads) mesh.visible = name === thread;
      step.text = `1 click = ${click} mm`;
    };
    fit();
    /** A far place, halfway between two clicks of the coarse thread. */
    const roll = () => {
      from = hole;
      const { lead } = THREADS.coarse, big = lead / CLICKS;
      do hole = big * (0.5 + rng.int(Math.floor(LAST / big)));
      while (hole < FIRST || Math.abs(hole - place) < FAR);
      phase = 'roll';
      clock = 0;
      zone.fill = 0;
    };
    hole = LAST;
    roll();
    const off = () => (nut.pos.x - START) * 1000 - hole;
    return {
      off, done: () => done, here: () => phase === 'stay',
      step(dt) {
        const free = pin.pos > -0.02; // a pin in a hole would bend
        clock += dt;
        dizzy = Math.max(0, dizzy - dt);
        controls.thread.enabled = controls.turn.enabled = free && done < NEED;
        if (thread !== controls.thread.value) fit();
        part = free && controls.turn.value !== 0 ? part + controls.turn.value * RATE * dt : 0;
        if (Math.abs(part) >= 1) {
          const way = Math.sign(part), next = place + way * click;
          part -= way;
          if (next >= 0 && next <= (END - START) * 1000) {
            place = next;
            angle += (way * TAU) / CLICKS;
            sfx('tap', 0.25);
          }
        }
        const most = 30 * dt;
        motor.ctrl += Math.min(most, Math.max(-most, angle - motor.ctrl));

        const k = phase === 'roll' ? Math.min(1, clock / 0.8) : 1;
        at.x = START + (from + (hole - from) * k * k * (3 - 2 * k)) / 1000;
        block.place(at);
        zone.pos.x = at.x;
        if (phase === 'roll' && k === 1) {
          phase = 'stay';
          clock = 0;
        }
        const press = controls.poke.value && phase !== 'roll' && !(phase === 'in' && clock > 0.7);
        push.ctrl = press ? -0.09 : 0;
        down = press && phase === 'stay' ? down + dt : 0;
        if (down === 0) told = false;
        if (phase === 'in') {
          if (clock > 0.9 && free && done < NEED) roll();
        } else if (down > 0.35 && !told) {
          told = true;
          if (pin.pos < -0.07 && Math.abs(off()) < 5) {
            over.x = nut.pos.x;
            viz.pop('In!', over, 'goal');
            sfx('ding');
            zone.fill = 1;
            done++;
            phase = 'in';
            clock = 0;
          } else {
            sfx('thud');
            dizzy = 1;
            if (Math.abs(off()) < click) tell(`One click is ${click} mm: this thread jumps right over the hole.`);
          }
        }
        if (phase === 'stay' && clock > STAY && free) {
          tell(thread === 'fine' && Math.abs(off()) > 60 ? 'The fine thread is exact, but it crawls. The block rolls on.' : 'Too late: the block rolls on.');
          roll();
        }
      },
      progress: () => done / NEED,
      live(n) {
        n.L = (click * CLICKS) / 1000;
        n.n = (turned.pos - zero) / TAU;
        n.x = n.L * n.n;
        n.coarse = Number(thread === 'coarse');
      },
      frame() {
        for (const { mesh } of threads) mesh.quaternion.copy(screw.quat);
        const by = off(), show = phase === 'stay';
        gauge.set(show ? Math.max(0, STAY - clock) : STAY);
        a.x = nut.pos.x;
        b.x = START + hole / 1000;
        miss.visible = number.visible = show;
        if (show) {
          miss.set(a, b);
          number.number(Math.abs(by), 'mm').at(a, -0.1);
        }
        step.at(nut.pos, 0.15);
        face.mood = phase === 'in' ? 'happy' : dizzy > 0 ? 'dizzy' : 'calm';
      },
    };
  },

  *solution(s) {
    for (const text of ['Coarse thread: a few turns, and the pin is close.', 'Far again: big steps first, small ones last.', 'One thread for the way, one for the hole.']) {
      const before = s.run.done();
      yield s.until(() => s.run.here());
      s.say(text);
      yield s.set('thread', 'coarse');
      const way = s.run.off() < 0 ? 1 : -1;
      yield s.set('turn', way, 0.2);
      yield s.until(() => Math.abs(s.run.off()) < 60);
      yield s.set('turn', way * 0.25);
      yield s.until(() => Math.abs(s.run.off()) < 20);
      yield s.set('turn', 0);
      yield s.wait(0.5);
      if (before === 0) {
        s.say('But every click jumps over the hole. Now the fine thread.');
        yield s.hold('poke', 0.6);
        yield s.wait(0.4);
      }
      yield s.set('thread', 'fine');
      yield s.wait(0.4);
      yield s.set('turn', s.run.off() < 0 ? 0.6 : -0.6);
      yield s.until(() => Math.abs(s.run.off()) < 1.5);
      yield s.set('turn', 0);
      yield s.wait(0.3);
      yield s.hold('poke', () => s.run.done() > before);
      yield s.wait(0.3);
    }
  },
});
