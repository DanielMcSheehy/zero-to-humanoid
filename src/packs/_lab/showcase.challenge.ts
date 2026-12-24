import { BoxGeometry, Mesh, MeshStandardMaterial } from 'three';
import { bench, defineChallenge, heat, v } from '@kit';

/**
 * Every control type and every visual helper in one small scene.
 * Copy from here when you write a challenge; a real one needs far less.
 */
export default defineChallenge({
  hook: 'One bench, every tool in the box.',
  goal: 'Block on the scale, ball in the cup, rover on the disc.',
  why: 'Real robots also combine many small skills into one job.',
  hints: ['Each green place wants one thing.', 'A magnet cannot lift card. Change the block.', 'Lower the hook to the block, switch the magnet on, then lift.'],
  simplified: 'The magnet is a simple on-off link, and the wind is one steady push.',
  camera: { from: [0, -2.5, 1.7], look: [0, 0, 0.22] },
  mat: { size: [2.4, 1.6], grid: 0.1 },

  controls: {
    hook: { type: 'handle', label: 'Hook', at: [-0.65, 0.35, 0.8], x: [-0.95, -0.2], z: [0.32, 0.9] },
    magnet: { type: 'toggle', label: 'Magnet', key: 'KeyF' },
    cargo: { type: 'choice', label: 'Block', options: { card: 'Card', steel: 'Steel' }, value: 'card', rebuild: true },
    drive: { type: 'pad', label: 'Drive', keys: 'arrows' },
    turbo: { type: 'hold', label: 'Turbo', key: 'KeyT' },
    hand: { type: 'grab', label: 'Pull', bodies: { ball: 'Ball', tower: 'Tower' }, maxForce: 8 },
    kick: { type: 'tap', label: 'Kick', key: 'Space' },
    wind: { type: 'slider', label: 'Wind', min: 0, max: 1.5, value: 0, unit: 'N', step: 0.05, spring: true, keys: ['KeyQ', 'KeyE'] },
    height: { type: 'slider', label: 'Tower height', min: 0.3, max: 0.6, value: 0.4, unit: 'm', step: 0.1, rebuild: true },
  },

  // Numbers the player can change go straight into the model. `rebuild` controls compile it again.
  mjcf: ({ cargo, height }) => bench(`
    <worldbody>
      <body name="trolley" mocap="true" pos="-.65 .35 .8">
        <geom type="cylinder" size=".022 .02" material="graphite" contype="0" conaffinity="0"/><site name="rope_top"/>
      </body>
      <body name="magnet" pos="-.65 .35 .55">
        <joint type="free" damping=".25"/>
        <geom type="cylinder" size=".04 .015" mass=".3" material="iron"/>
        <geom name="lamp" type="sphere" size=".014" pos="0 -.036 .012" mass=".001" material="glass"/>
        <site name="rope_end" pos="0 0 .015"/><site name="magnet" pos="0 0 -.016"/>
      </body>
      <body name="block" pos="-.85 .35 .05">
        <freejoint/><geom type="box" size=".05 .05 .05" mass="${cargo.value === 'steel' ? 1 : 0.1}" material="${cargo.value}"/>
        <site name="lug" pos="0 0 .05"/>
      </body>
      <body name="scale" pos="-.3 .35 0"><geom name="scale" type="box" size=".09 .09 .02" pos="0 0 .02" material="graphite"/></body>

      <body name="tower" pos=".2 .35 0">
        <freejoint/>
        <geom type="box" size=".07 .07 .015" pos="0 0 .015" mass=".3" material="graphite"/>
        <geom type="box" size=".035 .035 ${height.value / 2 - 0.05}" pos="0 0 ${height.value / 2 - 0.02}" mass=".3" material="shell"/>
        <geom type="box" size=".055 .045 .035" pos="0 0 ${height.value - 0.035}" mass=".2" material="sky"/>
      </body>

      <body name="rover" pos=".55 -.35 .05">
        <joint name="rover_x" type="slide" axis="1 0 0" range="-.35 .55" limited="true"/><joint name="rover_y" type="slide" axis="0 1 0" range="-.35 .9" limited="true"/>
        <geom type="box" size=".07 .09 .03" mass="1" material="shell"/>
        <geom type="cylinder" size=".035 .012" pos=".075 -.05 -.012" euler="0 90 0" mass=".05" material="rubber"/>
        <geom type="cylinder" size=".035 .012" pos="-.075 -.05 -.012" euler="0 90 0" mass=".05" material="rubber"/>
        <geom type="cylinder" size=".035 .012" pos=".075 .05 -.012" euler="0 90 0" mass=".05" material="rubber"/>
        <geom type="cylinder" size=".035 .012" pos="-.075 .05 -.012" euler="0 90 0" mass=".05" material="rubber"/>
      </body>

      <body name="wall" pos="-1.05 -.4 .05"><geom type="box" size=".02 .07 .05" material="wood"/><site name="spring_a" pos=".02 0 0"/></body>
      <body name="kicker" pos="-.93 -.4 .05">
        <joint name="kicker" type="slide" axis="1 0 0" stiffness="60" damping="1" range="-.06 .08" limited="true"/>
        <geom type="box" size=".012 .05 .04" mass=".2" material="brass"/><site name="spring_b" pos="-.012 0 0"/>
      </body>
      <body name="ball" pos="-.86 -.4 .035"><joint type="free" damping=".05"/><geom type="sphere" size=".035" mass=".1" material="rose"/></body>
      <body name="cup" pos="-.15 -.4 0">
        <geom type="box" size=".07 .008 .035" pos="0 -.062 .035" material="wood"/><geom type="box" size=".07 .008 .035" pos="0 .062 .035" material="wood"/>
        <geom type="box" size=".008 .054 .035" pos="-.062 0 .035" material="wood"/><geom type="box" size=".008 .054 .035" pos=".062 0 .035" material="wood"/>
      </body>
    </worldbody>
    <tendon><spatial name="rope" range="0 .22" limited="true" width=".003" material="rubber"><site site="rope_top"/><site site="rope_end"/></spatial></tendon>
    <equality><connect name="grip" site1="magnet" site2="lug" active="false"/></equality>
    <actuator>
      <velocity name="drive_x" joint="rover_x" kv="12"/><velocity name="drive_y" joint="rover_y" kv="12"/>
    </actuator>`),

  start: ({ sim, controls, viz, hud, tell, fail, sfx, hold }) => {
    const { hook, magnet, cargo, drive, turbo, kick, wind, height } = controls;
    // 1. Handles: look each thing up once.
    const trolley = sim.body('trolley'), block = sim.body('block'), scale = sim.geom('scale');
    const tower = sim.body('tower'), rover = sim.body('rover'), ball = sim.body('ball');
    const grip = sim.equality('grip'), tip = sim.site('magnet'), lug = sim.site('lug');
    const driveX = sim.actuator('drive_x'), driveY = sim.actuator('drive_y'), kicker = sim.joint('kicker');
    const springA = sim.site('spring_a'), springB = sim.site('spring_b');

    // 2. Visuals: create once, move them in `frame`.
    const onScale = viz.zone('box', v(0.08, 0.08, 0.07), v(-0.3, 0.35, 0.11));
    const inCup = viz.zone('ball', v(0.055, 0, 0), v(-0.15, -0.4, 0.045));
    const onDisc = viz.zone('disc', v(0.11, 0, 0.05), v(0.85, 0.3, 0.05));
    const ghost = viz.ghost(block);
    ghost.position.set(-0.3, 0.35, 0.09);
    const weight = viz.arrow('force', { scale: 0.02, unit: 'N', digits: 1 });
    const gust = viz.arrow('force', { scale: 0.15, unit: 'N', digits: 2 });
    const tipping = viz.twist('torque', { full: 0.5, radius: 0.1 });
    const speed = viz.arrow('velocity', { scale: 0.3 });
    const trail = viz.trail('velocity', { every: 0.04, size: 0.007 });
    const toCup = viz.line('signal', { width: 0.002, measure: true });
    const hoist = viz.line('signal', { width: 0.003 }), hoistTop = v(0, 0.35, 0.98);
    const coil = viz.spring('steel', { radius: 0.018, turns: 6 });
    const com = viz.com(0.025), feet = viz.support(), towerFeet = [tower];
    const name = viz.label('Do not tip me!');
    const eyes = viz.face(tower, v(0, -0.047, height.value - 0.035), 0.045);
    const roverEyes = viz.face(rover, v(0, -0.092, 0.005), 0.05);
    viz.contacts({ scale: 0.012, bodies: [tower] });
    const rail = viz.add(new Mesh(new BoxGeometry(0.95, 0.02, 0.02), new MeshStandardMaterial({ color: 0x565d70, roughness: 0.4, metalness: 0.7 })));
    rail.position.set(-0.575, 0.35, 0.98);
    rail.castShadow = true;
    const plot = hud.plot({ label: 'Tower', unit: 'cm', min: -2, max: 8, lines: [{ label: 'Distance to the edge', color: 'goal' }, { label: 'Wind, N', color: 'force' }], goal: [0, 8] });
    const load = hud.gauge({ label: 'Scale', unit: 'N', min: 0, max: 15, digits: 1, color: 'force', goal: [9, 11] });

    // 3. Vectors that are reused, so that nothing is created while playing.
    const at = trolley.pos.clone(), push = v(0, 0, 0), top = v(0, 0, 0), foot = v(0, 0, 0), torque = v(0, 0, 0), held = hold(1);
    const scaleTop = v(-0.3, 0.35, 0.3), spot = v(0, 0, 0), recoil = v(-0.2, 0, 0.1), breeze = v(1.5, 0, 0), gustOf = { count: 4, size: 0.028 };
    let puffIn = 0, warned = false, margin = 0, done = 0;

    return {
      step(dt) {
        // What the rules need comes first: `frame` only draws.
        feet.update(sim, towerFeet, tower.com);
        margin = Math.max(-0.02, feet.margin);

        // The trolley follows the knob at a walking pace, so the rope is not whipped about.
        const dx = hook.value.x - at.x, dz = hook.value.z - at.z, far = Math.hypot(dx, dz), k = Math.min(1, (0.4 * dt) / (far || 1));
        at.x += dx * k;
        at.z += dz * k;
        trolley.place(at);

        if (!magnet.value) grip.active = warned = false;
        else if (!grip.active && tip.pos.distanceTo(lug.pos) < 0.035) {
          if (cargo.value === 'steel') {
            grip.active = true;
            sfx('tap');
          } else if (!warned) {
            warned = true;
            tell('A magnet cannot hold card.');
          }
        }

        const pace = turbo.value ? 0.9 : 0.4;
        driveX.ctrl = drive.value.x * pace;
        driveY.ctrl = drive.value.y * pace;
        if (kick.value) {
          kicker.vel = 2;
          viz.puff(springB.pos, recoil, { count: 10, spread: 0.3 });
          viz.pop('Kick!', spot.copy(springB.pos).setZ(0.2), 'player');
          sfx('pop');
          plot.mark();
        }

        top.set(tower.pos.x - 0.05, tower.pos.y, tower.pos.z + height.value - 0.035);
        tower.push(push.set(wind.value, 0, 0), top);
        if (wind.value > 0 && (puffIn -= dt) <= 0) {
          puffIn = 0.24;
          viz.puff(spot.set(top.x - 0.25, top.y, top.z), breeze, gustOf);
        }
        if (tower.com.z < height.value * 0.25) fail('The tower fell over. Less wind, or a shorter tower.');

        trail.add(ball.pos, dt);
        plot.push(margin * 100, wind.value);
      },

      live(n) {
        Object.assign(n, { m: block.mass, g: 9.81, W: block.mass * 9.81, F: wind.value, H: height.value, M: wind.value * height.value });
        return { formula: wind.value > 0 ? 'tip' : 'lift' };
      },
      progress() {
        const a = grip.active === false && onScale.contains(block.pos) && sim.touching(block, scale) && cargo.value === 'steel';
        const b = inCup.contains(ball.pos) && controls.hand.value.body !== 'ball', c = onDisc.contains(rover.pos);
        onScale.fill = a ? 1 : 0;
        inCup.fill = b ? 1 : 0;
        onDisc.fill = c ? 1 : 0;
        done = Number(a) + Number(b) + Number(c);
        return done / 4 + held(done === 3) / 4;
      },

      frame() {
        const force = sim.contactForce(scale);
        load.set(force);
        weight.set(scaleTop, push.set(0, 0, -force));
        gust.set(spot.set(tower.pos.x + 0.06, top.y, top.z), push.set(wind.value, 0, 0));
        tipping.set(foot.set(tower.pos.x, tower.pos.y - 0.08, 0.02), torque.set(0, wind.value * height.value, 0));
        speed.set(rover.pos, rover.vel);
        toCup.set(ball.pos, inCup.pos);
        toCup.visible = !inCup.contains(ball.pos);
        hoistTop.x = trolley.pos.x;
        hoist.set(hoistTop, trolley.pos);
        coil.set(springA.pos, springB.pos);
        com.set(tower.com, 0, margin >= 0);
        name.at(tower.pos, height.value + 0.1);
        name.visible = margin < 0.035;
        eyes.mood = margin < 0 ? 'dizzy' : margin < 0.035 ? 'worried' : 'calm';
        roverEyes.mood = done === 3 ? 'happy' : 'calm';
        ghost.visible = onScale.fill === 0;
        viz.tint('lamp', grip.active ? 0x1fae63 : magnet.value ? 0xffc21a : 0x8d93a3, magnet.value ? 1 : 0);
        viz.tint('scale', heat(force / 15));
      },
    };
  },

  * solution(s) {
    const block = s.sim.body('block'), rover = s.sim.body('rover');
    s.say('Card does not stick to a magnet. Steel does.');
    yield s.set('cargo', 'steel');
    yield s.set('height', 0.3);
    yield s.wait(1);

    s.say('Lower the hook and switch on.');
    yield s.set('hook', [-0.85, 0.35, 0.8], 1);
    yield s.wait(1.5);
    yield s.set('hook', [-0.85, 0.35, 0.34], 1.5);
    yield s.set('magnet', true);
    yield s.wait(1.5);
    s.say('Lift, carry, let go.');
    yield s.set('hook', [-0.85, 0.35, 0.6], 1);
    yield s.wait(0.5);
    yield s.set('hook', [-0.3, 0.35, 0.6], 3);
    yield s.wait(1.5);
    yield s.set('hook', [-0.3, 0.35, 0.38], 1);
    yield s.until(() => block.pos.z < 0.1);
    yield s.wait(0.5);
    yield s.set('magnet', false);
    yield s.set('hook', [-0.3, 0.35, 0.8], 1);

    s.say('A kick, then a gentle hand for the ball.');
    yield s.tap('kick');
    yield s.wait(1.2);
    yield s.drag('hand', 'ball', [-0.45, -0.4, 0.3], 1);
    yield s.drag('hand', 'ball', [-0.15, -0.4, 0.25], 1);
    yield s.wait(0.8);
    yield s.drag('hand', 'ball', [-0.15, -0.4, 0.12], 0.6);
    yield s.drop('hand');

    s.say('Wind tries to tip the tower. The curved arrow shows how hard.');
    yield s.set('wind', 0.8, 0.8);
    yield s.wait(0.5);
    yield s.set('wind', 0, 0.5);

    s.say('Drive to the disc, with turbo on the straight.');
    yield s.set('drive', { x: 0, y: 1 }, 0.2);
    yield s.hold('turbo', () => rover.pos.y > 0.1);
    yield s.until(() => rover.pos.y > 0.27);
    yield s.set('drive', { x: 1, y: 0 }, 0.1);
    yield s.until(() => rover.pos.x > 0.82);
    yield s.set('drive', { x: 0, y: 0 }, 0.1);
    yield s.wait(2);
  },
});
