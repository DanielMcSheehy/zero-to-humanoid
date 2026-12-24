import { MathUtils } from 'three';
import { bench, defineChallenge, heat, v } from '@kit';
import { CylinderVisual } from './l3b-push-cylinder.ts';

/** Iron weights in the order they come: radius and half height in metres. */
const LOADS = [{ kg: 40, r: 0.11, h: 0.066, x: 0.3 }, { kg: 120, r: 0.15, h: 0.108, x: 0.45 }] as const;
const PIVOT = { x: -0.6, z: 0.3 }, BOOM = 0.7, STICK = 0.45;
const RELIEF = 80; // bar, where the pump gives up
const AREA = Math.PI * 0.015 ** 2; // m2, a piston 3 cm wide
const LIMIT = RELIEF * 1e5 * AREA; // N, about 5650
const ZONE = { x: -0.08, z: 0.37 }, BED = 0.12, PARK = 0.44; // height of the truck bed, y where the truck waits
const RAD = 180 / Math.PI;
const { clamp } = MathUtils;

/** Joint angles that bring the claw to a point. */
function reach(x: number, z: number): { boom: number; stick: number } {
  const dx = x - PIVOT.x, dz = z - PIVOT.z, d = Math.hypot(dx, dz);
  const boom = Math.atan2(dz, dx) + Math.acos(clamp((BOOM * BOOM + d * d - STICK * STICK) / (2 * BOOM * d), -1, 1));
  return { boom, stick: Math.atan2(dx - BOOM * Math.cos(boom), BOOM * Math.sin(boom) - dz) - boom };
}

export default defineChallenge({
  hook: 'This piston is as thin as a broom handle. It can push half a tonne.',
  goal: 'Hold each weight in the green box and let go: oil keeps it there.',
  why: 'Force is pressure times area, and oil does not squeeze: excavators and the first Atlas robot used it.',
  hints: [
    'Touch the top of the weight with the claw. It grips by itself.',
    '80 bar is the limit. The further out the weight hangs, the more pressure it needs.',
    'Heavy weight: drag it over the floor towards you first. Then lift.',
  ],
  simplified: 'Oil is a stiff piston with a flow rate and a pressure limit. Pump, hoses and leaks are left out.',
  camera: { from: [-0.08, -2.05, 0.95], look: [-0.08, 0, 0.42] },
  mat: { size: [1.75, 1.3] },
  controls: { drive: { type: 'pad', label: 'Boom and stick', keys: 'arrows' } },
  mjcf: bench(`<default><default class="arm"><geom contype="0" conaffinity="0"/><joint axis="0 -1 0" damping="6" armature=".05"/></default></default>
  <worldbody>
    <geom type="box" size=".17 .17 .025" pos="-.63 0 .025" material="graphite"/>
    <geom type="cylinder" size=".1 .02" pos="-.63 0 .07" material="iron"/>
    <body name="cab" pos="-.66 0 .22">
      <geom type="box" size=".1 .035 .13" pos="-.02 -.075 .03" material="shell"/><geom type="box" size=".1 .035 .1" pos="-.02 .075 0" material="shell"/>
      <geom type="box" size=".12 .11 .05" pos="0 0 -.08" material="graphite"/>
      <site name="boom_a" pos=".18 0 -.1"/><geom type="box" size=".04 .03 .02" pos=".14 0 -.1" material="graphite"/>
    </body>
    <body name="boom" pos="${PIVOT.x} 0 ${PIVOT.z}" childclass="arm">
      <joint name="boom" range="-5 70" limited="true"/>
      <geom type="box" size=".17 .026 .034" pos=".16 0 0" mass="3" material="player"/><geom type="box" size=".19 .022 .024" pos=".5 0 .005" mass="3" material="player"/>
      <geom type="cylinder" size=".04 .04" euler="90 0 0" mass=".1" material="graphite"/>
      <geom type="box" size=".02 .018 .03" pos=".3 0 .045" mass=".1" material="graphite"/>
      <site name="boom_b" pos=".3 0 -.03"/><site name="stick_a" pos=".3 0 .07"/>
      <body name="stick" pos="${BOOM} 0 0">
        <joint name="stick" range="-60 62" limited="true"/>
        <geom type="box" size=".018 .018 .2" pos="0 0 -.2" mass="3" material="player"/>
        <geom type="capsule" size=".014" fromto="0 0 0 .046 0 .1" mass=".5" material="player"/>
        <geom type="cylinder" size=".032 .03" euler="90 0 0" mass=".1" material="graphite"/>
        <geom name="claw" type="cylinder" size=".034 .014" pos="0 0 -.425" mass=".5" material="graphite"/>
        <site name="stick_b" pos=".046 0 .1"/><site name="claw" pos="0 0 ${-STICK}"/>
      </body>
    </body>
    ${LOADS.map(({ kg, r, h, x }, i) => `<body name="load_${i}" pos="${i ? 0.42 : x} ${i ? 0.4 : 0} ${h + 0.001}"><joint type="free" damping="8"/>
      <geom type="cylinder" size="${r} ${h}" mass="${kg}" material="iron" friction=".3" priority="1"/>
      <geom type="cylinder" size=".022 .012" pos="0 0 ${h + 0.012}" mass=".01" material="steel" contype="0" conaffinity="0"/><site name="lug_${i}" pos="0 0 ${h + 0.024}"/></body>`).join('')}
    <body name="truck" mocap="true" pos="${ZONE.x} ${PARK} 0">
      <geom type="box" size=".2 .18 .03" pos="0 0 ${BED - 0.03}" material="mint"/>
      ${[-1, 1].map((k) => `<geom type="box" size=".01 .18 .025" pos="${k * 0.19} 0 ${BED + 0.02}" material="mint"/><geom type="box" size=".2 .01 .025" pos="0 ${k * 0.17} ${BED + 0.02}" material="mint"/>
        <geom type="cylinder" size=".045 .205" pos="0 ${k * 0.11} .045" euler="0 90 0" material="rubber"/>`).join('')}
    </body>
  </worldbody>
  <tendon>
    <spatial name="boom" width=".0001" rgba="0 0 0 0"><site site="boom_a"/><site site="boom_b"/></spatial>
    <spatial name="stick" width=".0001" rgba="0 0 0 0"><site site="stick_a"/><site site="stick_b"/></spatial>
  </tendon>
  <equality>${LOADS.map((_, i) => `<connect name="grip_${i}" site1="claw" site2="lug_${i}" active="false"/>`).join('')}</equality>
  <actuator>
    <position name="boom" tendon="boom" kp="1500000" kv="30000" forcerange="${-LIMIT} ${LIMIT}"/>
    <position name="stick" tendon="stick" kp="1500000" kv="30000" forcerange="${-LIMIT} ${LIMIT}"/>
  </actuator>`),

  start({ sim, controls, viz, hud, tell, sfx, hold }) {
    sim.joint('boom').pos = 45 / RAD;
    sim.joint('stick').pos = -20 / RAD;
    sim.forward();
    const parts = ['boom', 'stick'].map((name) => ({
      tendon: sim.tendon(name), oil: sim.actuator(name), a: sim.site(`${name}_a`), b: sim.site(`${name}_b`),
      look: viz.add(new CylinderVisual(name === 'boom' ? 0.22 : 0.3, 0.022)),
    }));
    for (const { oil, tendon } of parts) oil.ctrl = tendon.length;
    const [boom, stick] = parts, claw = sim.site('claw'), lift = sim.joint('boom');
    const loads = LOADS.map((load, i) => ({ ...load, body: sim.body(`load_${i}`), lug: sim.site(`lug_${i}`), grip: sim.equality(`grip_${i}`) }));
    const truck = sim.body('truck'), face = viz.face(sim.body('cab'), v(-0.02, -0.113, 0.09), 0.06);
    const zone = viz.zone('box', v(0.17, 0.17, 0.17), v(ZONE.x, 0, ZONE.z));
    const force = viz.arrow('force', { scale: 0.00004, unit: 'N', labelAt: 'tail' }), tag = viz.label('', 'force');
    const gauge = hud.gauge({ label: 'Oil pressure', unit: 'bar', min: 0, max: 100, color: 'pressure', goal: [0, RELIEF - 2] });
    const push = v(0, 0, 0), from = v(0, 0, 0), bed = truck.pos.clone(), spot = v(LOADS[1].x, 0, LOADS[1].h + 0.003), done = v(0.42, 0.4, LOADS[0].h + 0.003), kept = hold(1);
    let turn = 0, stage: 'lift' | 'truck' | 'leave' = 'lift', inside = false, stuck = 0, wait = 0;
    let most = 0, held = 0; // bar, for the heavy weight: to tell after a win

    /** Lets oil in or out. The piston follows, unless the load asks for more than the pressure can give. */
    const flow = ({ oil, tendon }: (typeof parts)[number], speed: number, dt: number) => {
      oil.ctrl = clamp(oil.ctrl + speed * dt, tendon.length - 0.006, tendon.length + 0.006);
    };
    return {
      turn: () => turn,
      gripped: () => turn < loads.length && loads[turn].grip.active,
      step(dt) {
        const { x, y } = controls.drive.value, free = stage !== 'truck';
        flow(boom, free ? 0.07 * y : 0, dt);
        flow(stick, free ? -0.08 * x : 0, dt);
        if (turn === loads.length) return;
        const { body, lug, grip } = loads[turn];
        if (stage === 'lift') {
          if (!grip.active && claw.pos.distanceTo(lug.pos) < 0.05) {
            grip.active = true;
            sfx('tap');
          }
          const { pos } = body;
          inside = grip.active && x === 0 && y === 0 && Math.abs(pos.x - ZONE.x) < 0.07 && Math.abs(pos.z - ZONE.z) < 0.07;
          stuck = y > 0.3 && boom.oil.force > 0.99 * LIMIT && lift.vel < 0.03 ? stuck + dt : 0;
          if (stuck > 0.6) {
            tell('80 bar: the relief valve opens. Too heavy, this far out.');
            sfx('whoosh', 0.5);
            stuck = -3;
          }
          return;
        }
        wait += dt;
        if (stage === 'truck') {
          bed.y = PARK * (1 - MathUtils.smoothstep(wait, 0, 1.6));
          if (wait > 2.2 && grip.active) {
            grip.active = false;
            sfx('thud');
          }
          if (wait > 3.2) {
            stage = 'leave';
            wait = 0;
          }
        } else bed.y = PARK * MathUtils.smoothstep(wait, 0, 2.6);
        truck.place(bed);
      },
      progress() {
        if (turn === loads.length) return 1;
        const full = kept(stage === 'lift' && inside);
        zone.fill = stage === 'lift' ? full : 1;
        if (turn === 1 && stage === 'lift' && loads[1].grip.active) {
          held = Math.abs(boom.oil.force) / AREA / 1e5;
          most = Math.max(most, held);
        }
        if (stage === 'lift' && full === 1) {
          stage = 'truck';
          wait = 0;
          sfx('ding');
          viz.pop('Oil holds it!', loads[turn].body.pos, 'goal');
        }
        if (stage === 'leave' && (wait > 2.7 || turn === 1)) {
          stage = 'lift';
          wait = 0;
          if (++turn < loads.length) {
            loads[turn - 1].body.place(done);
            loads[turn].body.place(spot);
            viz.puff(spot, undefined, { count: 10, size: 0.05 });
            tell('120 kg, three times as heavy, and further away.');
          }
        }
        return (turn + (turn < loads.length ? (stage === 'lift' ? 0.7 * full : 0.8) : 0)) / loads.length;
      },
      live(n) {
        n.A = AREA;
        n.F = Math.abs(boom.oil.force);
        n.p = n.F / n.A;
        n.most = most;
        n.held = held;
      },
      frame() {
        for (const { oil, a, b, look } of parts) look.set(a.pos, b.pos, heat(Math.abs(oil.force) / LIMIT));
        const { a, b, oil } = boom, far = Math.max(0.01, boom.tendon.length), bar = Math.abs(oil.force) / AREA / 1e5;
        push.x = ((b.pos.x - a.pos.x) / far) * oil.force;
        push.z = ((b.pos.z - a.pos.z) / far) * oil.force;
        from.x = a.pos.x + 0.07;
        from.y = -0.06;
        from.z = a.pos.z;
        force.set(from, push);
        gauge.set(bar);
        tag.visible = zone.visible = turn < loads.length;
        if (turn < loads.length) tag.number(loads[turn].kg, 'kg').at(loads[turn].body.pos);
        tag.pos.y -= 0.17;
        const gripped = turn < loads.length && loads[turn].grip.active;
        viz.tint('claw', gripped ? 0x1fae63 : 0x343b52, gripped ? 0.4 : 0);
        face.mood = turn === loads.length || stage !== 'lift' ? 'happy' : bar > RELIEF * 0.97 ? 'dizzy' : bar > RELIEF * 0.85 ? 'worried' : 'calm';
      },
    };
  },

  *solution(s) {
    const boom = s.sim.joint('boom'), stick = s.sim.joint('stick');
    const drive = (goal: { boom: number; stick: number }) => s.set('drive', { x: clamp(9 * (goal.stick - stick.pos), -1, 1), y: clamp(9 * (goal.boom - boom.pos), -1, 1) });
    /** Steers the claw to a point, for at most some seconds. */
    function* go(x: number, z: number, limit = 6) {
      const goal = reach(x, z), end = s.sim.time + limit;
      while (s.sim.time < end && Math.hypot(goal.boom - boom.pos, goal.stick - stick.pos) > 0.025) yield drive(goal);
      yield s.set('drive', { x: 0, y: 0 });
    }
    for (let i = 0; i < LOADS.length; i++) {
      const { x, h } = LOADS[i], top = 2 * h + 0.024;
      s.say(i ? 'Now the heavy one.' : 'Up and down moves the boom, left and right the stick.');
      yield* go(x, top + 0.12);
      yield* go(x, top + 0.02, 3);
      yield s.until(() => s.run.gripped());
      if (i) {
        s.say('Straight up? The pressure hits 80 bar and nothing moves.');
        yield s.set('drive', { x: 0, y: 1 }, 0.2);
        yield s.wait(2);
        yield s.set('drive', { x: 0, y: 0 });
        s.say('Drag it closer: a shorter arm needs less pressure.');
        for (let k = 0.35; k > -0.05; k -= 0.1) yield* go(k, top + 0.015, 2);
      }
      yield s.wait(0.3);
      if (!i) s.say('40 kg goes up easily.');
      else s.say('Now 80 bar is enough.');
      yield* go(i ? -0.1 : 0.1, ZONE.z + h + 0.03, 6);
      yield* go(ZONE.x, ZONE.z + h + 0.024, 6);
      s.say('Let go. The valves close, and the oil cannot escape.');
      yield s.until(() => s.run.turn() > i);
    }
  },
});
