import { BoxGeometry, MathUtils, Mesh, MeshStandardMaterial } from 'three';
import { bench, defineChallenge, v } from '@kit';

/** Crates in the order they come. Each waits at `x`, on the side of the tray it goes to. */
const CRATES = [
  { kg: 1.5, x: -0.3 },
  { kg: 2, x: -0.5 },
  { kg: 4, x: 0.3 },
  { kg: 4, x: 0.5 },
  { kg: 5.5, x: 0.7 },
] as const;
const TALL = 0.02; // metres of crate per kg: a taller crate is a heavier one
const TRAY = 0.5; // from the middle of the robot to a tray
const LEG = 0.26, STANCE = 0.09, SOLE = 0.03; // ankle to hip, middle to ankle, half the width of a foot
const EDGE = STANCE + SOLE;
const HIPS = 0.08, RAIL = 0.4; // reach of the two controls
const CRUISE = 1.05, HOVER = 0.12, RELEASE = 4.2, NEXT = 5; // heights in metres, moments in seconds

const both = (part: (side: number, name: string) => string) => part(-1, 'l') + part(1, 'r');
const { clamp, lerp, smoothstep } = MathUtils;

export default defineChallenge({
  hook: 'More and more crates. Only two small feet.',
  goal: 'Keep the robot standing until every crate is on a tray.',
  why: 'A humanoid shifts its hips before it lifts a leg or a load, or it falls over.',
  hints: ['The line under the checkered ball must end inside the green patch.', 'Lean away from the next crate before it lands.', 'Hips are not enough for the last one: slide the weight too.'],
  camera: { from: [0, -2.05, 1], look: [0, 0, 0.45] },
  mat: { size: [1.7, 1.1] },

  controls: {
    hips: { type: 'slider', label: 'Hips', min: -HIPS * 100, max: HIPS * 100, value: 0, unit: 'cm', step: 0.5, keys: ['KeyA', 'KeyD'] },
    weight: { type: 'slider', label: 'Weight', min: -RAIL * 100, max: RAIL * 100, value: 0, unit: 'cm', step: 1, keys: ['ArrowLeft', 'ArrowRight'] },
  },

  // The parts of the robot pass through each other but not through crates and floor.
  mjcf: bench(`
    <default>
      <default class="robot"><geom contype="2" conaffinity="1"/><joint axis="0 1 0" armature=".02"/><position kp="4000" dampratio="1"/></default>
    </default>
    <worldbody>
      <body name="robot" pos="0 0 ${LEG + 0.03}" childclass="robot">
        <freejoint/>
        <!-- hips, chest, backpack, neck, head, bow tie, rail -->
        <geom type="box" size=".115 .05 .035" mass=".8" material="player"/>
        <geom type="box" size=".085 .06 .1" pos="0 .01 .15" mass="1" material="shell"/>
        <geom type="box" size=".07 .03 .08" pos="0 .095 .15" mass=".9" material="graphite"/>
        <geom type="cylinder" size=".025 .02" pos="0 0 .265" mass=".05" material="graphite"/>
        <geom type="box" size=".085 .07 .06" pos="0 0 .34" mass=".4" material="shell"/>
        <geom type="ellipsoid" size=".022 .008 .014" pos="-.02 -.055 .232" mass=".005" material="rose"/>
        <geom type="ellipsoid" size=".022 .008 .014" pos=".02 -.055 .232" mass=".005" material="rose"/>
        <geom type="capsule" size=".009" fromto="${-RAIL} -.09 0 ${RAIL} -.09 0" mass=".1" material="steel"/>
        ${both((side, name) => `
          <geom type="capsule" size=".02" fromto="${side * 0.1} 0 .2 ${side * 0.28} 0 .13" mass=".1" material="shell"/>
          <geom type="capsule" size=".017" fromto="${side * 0.28} 0 .13 ${side * TRAY} 0 .185" mass=".1" material="sky"/>
          <geom type="cylinder" size=".125 .006" pos="${side * TRAY} 0 .21" mass=".15" material="steel"/>
          <site name="tray_${name}" pos="${side * TRAY} 0 .216"/>
          <body name="leg_${name}" pos="${side * STANCE} 0 0">
            <joint name="hip_${name}"/>
            <geom type="capsule" size=".024" fromto="0 0 0 0 0 ${-LEG}" mass=".3" material="shell"/>
            <body name="foot_${name}" pos="0 0 ${-LEG}">
              <joint name="ankle_${name}"/>
              <geom type="box" size="${SOLE} .1 .013" pos="0 -.01 -.017" mass=".3" material="graphite"/>
            </body>
          </body>`)}
        <body name="weight" pos="0 -.09 0">
          <joint name="weight" type="slide" axis="1 0 0"/>
          <geom type="cylinder" size=".055 .035" euler="0 90 0" mass="3" material="player"/>
        </body>
      </body>
      ${CRATES.map(({ kg, x }, i) => `
        <body name="crate_${i}" pos="${x} .45 ${(kg * TALL) / 2}">
          <freejoint/><geom type="box" size=".08 .08 ${(kg * TALL) / 2}" mass="${kg}" material="wood"/>
        </body>`).join('')}
    </worldbody>
    <actuator>
      ${both((_, name) => `<position class="robot" name="hip_${name}" joint="hip_${name}"/><position class="robot" name="ankle_${name}" joint="ankle_${name}"/>`)}
      <position class="robot" name="weight" joint="weight"/>
    </actuator>`),

  start({ sim, controls, viz, hud, tell, fail, sfx, hold }) {
    const robot = sim.body('robot'), feet = [sim.body('foot_l'), sim.body('foot_r')];
    const legs = [sim.actuator('hip_l'), sim.actuator('hip_r')], ankles = [sim.actuator('ankle_l'), sim.actuator('ankle_r')], slider = sim.actuator('weight');
    const left = { site: sim.site('tray_l'), stack: 0 }, right = { site: sim.site('tray_r'), stack: 0 }; // `stack` is the height of its crates
    const crates = CRATES.map(({ kg, x }, i) => ({ kg, half: (kg * TALL) / 2, from: v(x, 0.45, (kg * TALL) / 2), tray: x < 0 ? left : right, body: sim.body(`crate_${i}`) }));

    const claw = viz.add(new Mesh(new BoxGeometry(0.1, 0.04, 0.016), new MeshStandardMaterial({ color: 0x343b52, roughness: 0.45 })));
    const patch = viz.support(), com = viz.com(), face = viz.face(robot, v(0, -0.072, 0.34), 0.06);
    const rope = viz.line('signal', { width: 0.004, shadow: false }), tag = viz.label('', 'force');
    const gauge = hud.gauge({ label: 'Centre of mass', unit: 'cm', min: -20, max: 20, digits: 1, color: 'signal', goal: [-EDGE * 100, EDGE * 100] });
    const at = v(0, 0, 0), top = v(0, 0, 0), all = v(0, 0, 0), steady = hold(3);
    const load = [robot]; // the robot and every crate it carries
    let turn = 0, t = 0, lean = 0;

    return {
      landed: () => turn,
      step(dt) {
        patch.update(sim, feet, sim.com(load, all));

        // Servos have a top speed: balance is a matter of being early, not of being quick.
        lean += clamp(3 * (controls.hips.value / 100 - lean), -0.1, 0.1) * dt;
        const angle = Math.asin(lean / LEG);
        for (const leg of legs) leg.ctrl = angle;
        for (const ankle of ankles) ankle.ctrl = -angle; // hips and ankles turn against each other, so the body stays upright
        slider.ctrl += clamp(3 * (controls.weight.value / 100 - slider.ctrl), -0.4, 0.4) * dt;

        const { x, y } = robot.quat, upright = 1 - 2 * (x * x + y * y); // the cosine of the tilt
        if (upright < 0.8) return fail(`It tipped to the ${all.x < 0 ? 'left' : 'right'}: its centre of mass left the green patch.`);
        if (turn === crates.length) return;

        // The crane: down to the crate, up, across, and wait above the tray.
        const { kg, half, from, tray, body } = crates[turn], goal = tray.site.pos, over = smoothstep(t, 0.9, 1.9);
        const rest = goal.z + tray.stack + half + 0.004;
        if (t < RELEASE) {
          at.x = lerp(from.x, goal.x, over);
          at.y = lerp(from.y, goal.y, over);
          at.z = lerp(from.z, CRUISE, smoothstep(t, 0.6, 1.2));
          at.z = lerp(at.z, rest + HOVER, smoothstep(t, 1.8, 2.3));
          at.z -= HOVER * smoothstep(t, 3.7, RELEASE);
          if (t > 0.6) body.place(at);
          if (t + dt >= RELEASE) {
            load.push(body);
            sfx('thud', kg / 6);
          }
        }
        t += dt;
        claw.position.copy(at).z += half + 0.008 + 2 * (1 - smoothstep(t, 0, 0.6) + smoothstep(t, RELEASE + 0.1, NEXT));
        if (t < NEXT || patch.margin < 0) return;
        t = 0;
        tray.stack += 2 * half;
        if (++turn === crates.length) tell('All on board. Now stand still for 3 seconds.');
        sfx('ding');
      },
      live(n) {
        n.M = robot.mass;
        n.r = robot.com.x;
        n.m = n.c = 0;
        for (let i = 1; i < load.length; i++) {
          n.m += load[i].mass;
          n.c += load[i].mass * load[i].com.x;
        }
        if (n.m > 0) n.c /= n.m;
        // The same sum as in the lesson, in two parts.
        n.R = (n.M * n.r) / (n.M + n.m);
        n.C = (n.m * n.c) / (n.M + n.m);
        n.x = n.R + n.C;
        const next = CRATES[load.length - 1];
        n.next = next?.kg ?? 0;
        n.side = next?.x ?? 0;
      },
      progress: () => (turn + steady(turn === crates.length && patch.margin > 0)) / (crates.length + 1),
      frame() {
        const safe = patch.margin >= 0;
        com.set(all, 0, safe);
        gauge.set(all.x * 100);
        face.mood = !safe ? 'dizzy' : patch.margin < 0.03 ? 'worried' : turn === crates.length ? 'happy' : 'calm';
        rope.set(claw.position, top.set(claw.position.x, claw.position.y, 4));
        tag.visible = turn < crates.length;
        if (tag.visible) tag.number(crates[turn].kg, 'kg', crates[turn].kg % 1 && 1).at(crates[turn].body.pos, 0.14);
      },
    };
  },

  *solution(s) {
    for (const [hips, weight, text] of [
      [2, 0, 'A crate for the left tray: lean right, a little.'],
      [6, 0, 'Another one on the left: lean further.'],
      [6, 0, 'This one goes right and restores the balance: just wait.'],
      [-4, 0, 'Right again. Now lean left before it lands.'],
      [-8, -40, 'Heavy! Hips all the way, and the weight too.'],
    ] as const) {
      const before = s.run.landed();
      s.say(text);
      yield s.all(s.set('hips', hips, 1.5), s.set('weight', weight, 1.5));
      yield s.until(() => s.run.landed() > before);
    }
    s.say('All on board. The mark stays inside the green patch.');
    yield s.wait(4);
  },
});
