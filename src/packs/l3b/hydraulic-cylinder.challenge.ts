import { BoxGeometry, CylinderGeometry, MathUtils, Mesh, MeshStandardMaterial } from 'three';
import { bench, defineChallenge, heat, v } from '@kit';
import { draw } from './play-l3b-push.ts';

/** Pumps in bar, and the thinnest pistons that will do, in whole cm². The blocks weigh a little less than that piston can push. */
const PUMPS = [20, 50, 100], PISTONS = [3, 5, 7, 9, 11];
const BLOCKS = 3;
const BAR = 1e5, CM2 = 1e-4, PER_BAR = 10; // Pa, m², and newtons per bar on each cm²
const WAY = 0.16, FLOW = 9e-5; // metres of piston travel; m³ of oil per second
const X = -0.02, FOOT = 0.03, DOWN = 0.27; // x and foot of the cylinder, height of the lift when it is down
const TANK = { x: -0.42, r: 0.075, h: 0.2 }, DECK = DOWN + WAY; // the shelf is level with the lift when it is up
const LOOK = 3; // the piston is drawn three times as wide as it is
const { clamp, smoothstep } = MathUtils;

const upright = (r: number) => new CylinderGeometry(r, r, 1, 36).rotateX(Math.PI / 2).translate(0, 0, 0.5);

export default defineChallenge({
  hook: 'A piston as thin as your thumb can lift a tonne. If the oil pushes.',
  goal: 'For each block, pick the thinnest piston that can lift it. Then open the valve.',
  why: 'Force is pressure times area, and oil does not squeeze: excavators and the first Atlas robot used it.',
  hints: [
    '1 bar pushes with 10 N on every cm², so 50 bar push with 500 N on every cm².',
    'How often does that fit into the weight? Round up. A wider piston only drinks more oil.',
    '50 bar and 1800 N: 3 cm² push 1500 N, 4 cm² push 2000 N. Take 4.',
  ],
  simplified: 'Oil is a stiff piston with a flow rate and a pressure limit. Blocks are drawn too small, pistons 3 times too wide. Leaks are left out.',
  camera: { from: [0, -1.6, 0.72], look: [0, 0, 0.26] },
  mat: { size: [1.35, 0.8] },
  controls: {
    area: { type: 'slider', label: 'Piston area', min: 1, max: 15, value: 1, unit: 'cm²', step: 1, keys: ['ArrowLeft', 'ArrowRight'] },
    open: { type: 'tap', label: 'Open valve', key: 'Space' },
  },
  mjcf: bench(`<default><geom contype="0" conaffinity="0"/></default><worldbody>
      <geom type="cylinder" size=".1 .012" pos="${X} 0 .015" material="graphite"/>
      <geom type="capsule" size=".01" fromto="${TANK.x} 0 .02 ${X} 0 .02" material="steel"/>
      <geom type="cylinder" size="${TANK.r} ${TANK.h / 2 + 0.01}" pos="${TANK.x} 0 ${FOOT + TANK.h / 2 + 0.01}" material="glass"/><geom type="cylinder" size="${TANK.r + 0.008} .012" pos="${TANK.x} 0 .02" material="graphite"/>
      <geom type="box" size=".045 .045 .04" pos="-.24 0 .04" material="graphite"/><geom type="cylinder" size=".03 .01" euler="90 0 0" pos="-.24 -.05 .045" material="steel"/>
      <geom type="box" size=".15 .14 .012" pos=".37 0 ${DECK - 0.012}" material="mint"/><geom type="box" size=".012 .13 ${DECK / 2 - 0.012}" pos=".5 0 ${DECK / 2 - 0.012}" material="stone"/>
      <body name="lift" pos="${X} 0 ${DOWN}" gravcomp="1"><joint name="lift" type="slide" axis="0 0 1" range="0 ${WAY + 0.01}" limited="true" armature="300" solreflimit=".01 1"/>
        <geom type="box" size=".14 .11 .01" pos="0 0 -.01" mass="5" material="sky"/>
      </body>
      <body name="robot" pos="-.24 .13 0"><geom type="box" size=".05 .035 .06" pos="0 0 .11" material="mint"/><geom type="box" size=".05 .04 .04" pos="0 0 .22" material="shell"/><geom type="cylinder" size=".014 .01" pos="0 0 .175" material="graphite"/><geom type="box" size=".045 .035 .025" pos="0 0 .025" material="rubber"/></body>
    </worldbody>`),
  start({ sim, controls, viz, hud, rng, tell, fail, sfx }) {
    const lift = sim.joint('lift'), pumps = draw(rng, PUMPS, BLOCKS), blocks = draw(rng, PISTONS, BLOCKS).map((piston, i) => {
      const bar = pumps[i];
      return { piston, bar, weight: Math.round((piston - 0.3) * bar) * PER_BAR };
    });
    const face = viz.face(sim.body('robot'), v(0, -0.043, 0.22), 0.045);
    const barrel = viz.add(new Mesh(upright(1.12), new MeshStandardMaterial({ color: 0xcfe4f5, transparent: true, opacity: 0.35, roughness: 0.1, depthWrite: false })));
    const oil = viz.add(new Mesh(upright(1), new MeshStandardMaterial({ roughness: 0.4 }))), store = viz.add(new Mesh(upright(TANK.r - 0.006), new MeshStandardMaterial({ color: 0xe8b25a, roughness: 0.4 })));
    const piston = viz.add(new Mesh(upright(1), new MeshStandardMaterial({ color: 0x343b52, roughness: 0.4 }))), rod = viz.add(new Mesh(upright(0.5), new MeshStandardMaterial({ color: 0xb9c1cf, roughness: 0.25, metalness: 0.8 })));
    const block = viz.add(new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial({ color: 0x565d70, roughness: 0.4, metalness: 0.6 })));
    for (const part of [barrel, oil, store, piston, rod]) part.position.set(part === store ? TANK.x : X, 0, FOOT);
    for (const part of [piston, rod, block]) part.castShadow = true;
    const push = viz.arrow('force', { scale: 0.00002 }), weight = viz.label('', 'force'), pump = viz.label('', 'force'), size = viz.label('', 'signal');
    const gauge = hud.gauge({ label: 'Oil pressure', unit: 'bar', min: 0, max: 100, color: 'force' });
    const at = v(0, 0, 0), up = v(0, 0, 0);
    let round = 0, state: 'ready' | 'run' | 'up' | 'lost' = 'ready', t = 0, now = blocks[0], area = 1, target = 0, force = 0, stuck = 0;
    const best = { A: 0, p: 0, weight: 0 }; // the heaviest block, to tell after a win
    return {
      ready: () => state === 'ready' && t > 0.5,
      lifted: () => round,
      block: () => now,
      step(dt) {
        t += dt;
        if (state === 'ready') {
          area = controls.area.value;
          if (controls.open.value && t > 0.3) {
            state = 'run';
            t = stuck = 0;
            controls.area.enabled = controls.open.enabled = false;
            sfx('whoosh', 0.4);
          }
        }
        // Oil flows in, and the piston follows unless the block asks for more than the pressure can give.
        const most = now.bar * PER_BAR * area, enough = ((now.piston + 1) * WAY) / area; // N; metres that the oil in the tank lasts for
        if (state === 'run') target = Math.min(target + Math.min(0.2, FLOW / (area * CM2)) * dt, lift.pos + 0.004, WAY, enough);
        force = state === 'ready' ? 0 : clamp(now.weight + 4e6 * (target - lift.pos) - 7e4 * lift.vel, 0, most);
        lift.push(force - (state === 'up' && t > 0.5 ? 0 : now.weight));
        if (state === 'run') {
          stuck = lift.vel < 0.004 ? stuck + dt : 0;
          if (lift.pos > WAY - 0.002) {
            if (now.weight > best.weight) Object.assign(best, { A: area, p: now.weight / area / PER_BAR, weight: now.weight });
            state = 'up';
            t = 0;
            round++;
            sfx('ding');
            viz.pop('Up!', block.position, 'goal');
          } else if (stuck > 0.9) {
            state = 'lost';
            sfx('thud');
            fail(most < now.weight ? `Too thin: ${now.bar} bar on ${area} cm² push with ${most} N. The block weighs ${now.weight} N.`
              : `The tank is empty. A piston of ${area} cm² drinks more oil than this lift needs.`);
          }
        } else if (state === 'up' && t > 1.4) {
          if (round === BLOCKS) return;
          target = 0;
          lift.pos = lift.vel = 0;
          now = blocks[round];
          state = 'ready';
          t = 0;
          controls.area.enabled = controls.open.enabled = true;
          tell(`Another block, another pump: ${now.bar} bar.`);
        }
      },
      progress: () => round / BLOCKS,
      live(n) {
        n.A = area * CM2;
        n.F = force;
        n.p = n.F / n.A;
        n.pump = now.bar * BAR;
        n.best_A = best.A;
        n.best_p = best.p;
        n.best_W = best.weight;
      },
      frame() {
        const r = Math.sqrt((area * CM2) / Math.PI) * LOOK, { pos } = lift, bar = force / area / PER_BAR, side = 0.07 + 0.075 * Math.cbrt(now.weight / 10700), away = state === 'up' ? smoothstep(t, 0.2, 1) : 0;
        barrel.scale.set(r, r, WAY + 0.045);
        oil.scale.set(r, r, 0.012 + pos);
        oil.material.color.setHex(bar > 0.5 ? heat(bar / 100) : 0xe8b25a);
        piston.scale.set(r, r, 0.018);
        piston.position.z = FOOT + 0.012 + pos;
        rod.scale.set(r, r, DOWN - 0.02 - FOOT - 0.02);
        rod.position.z = FOOT + 0.025 + pos;
        store.scale.z = 0.004 + (TANK.h * Math.max(0, now.piston + 1 - (area * pos) / WAY)) / (Math.max(...PISTONS) + 1);
        block.scale.setScalar(side);
        block.position.set(X + 0.38 * away, 0, DOWN + pos + side / 2 + 0.001);
        weight.number(now.weight, 'N').at(block.position, side / 2 + 0.04);
        pump.text = `${now.bar} bar = ${now.bar * PER_BAR} N per cm²`;
        pump.at(at.set(-0.3, -0.16, 0.02));
        size.number(area, 'cm²').at(at.set(X + 0.16, -0.05, FOOT + 0.05));
        push.set(at.set(X, -r - 0.02, FOOT + 0.01), up.set(0, 0, state === 'run' ? Math.max(force, 2500) : 0));
        gauge.set(bar);
        face.mood = state === 'up' ? 'happy' : state === 'lost' ? 'dizzy' : 'calm';
      },
    };
  },
  *solution(s) {
    for (let i = 0; i < BLOCKS; i++) {
      yield s.until(() => s.run.ready());
      const { piston, bar, weight } = s.run.block();
      s.say(`${weight} N / ${bar * PER_BAR} N per cm² = ${(weight / bar / PER_BAR).toFixed(1)} cm². So ${piston} cm² will do.`);
      yield s.wait(0.8);
      yield s.set('area', piston, 0.9);
      yield s.wait(0.5);
      yield s.tap('open');
      yield s.until(() => s.run.lifted() > i);
    }
  },
});
