import { InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, SphereGeometry } from 'three';
import { bench, defineChallenge, defineMessage, QOS, QUANTITY, v } from '@kit';
import { Dots } from './l5-range-dots.ts';

interface RadarReturn { range: number; azimuth: number; elevation: number; doppler_velocity: number; amplitude: number }
declare module '../../ros/messages.ts' {
  interface Messages {
    'radar_msgs/msg/RadarScan': { header: { stamp: { sec: number; nanosec: number }; frame_id: string }; returns: RadarReturn[] };
  }
}
defineMessage('radar_msgs/msg/RadarScan', () => ({ header: { stamp: { sec: 0, nanosec: 0 }, frame_id: '' }, returns: [] }));

/** Every ball: its wave, when it starts within the wave (s), its lane (m) and its speed (m/s). A try can swap left and right, wave by wave. */
const BALLS = [
  { wave: 0, at: 0, x: -0.28, speed: 0.62 },
  { wave: 1, at: 0, x: 0.3, speed: 1.05 },
  // The slow ball leads and is nearer for most of the way, but the fast one arrives first.
  { wave: 2, at: 0, x: -0.32, speed: 0.34 }, { wave: 2, at: 0.9, x: 0.28, speed: 1.0 },
  { wave: 3, at: 0, x: 0.34, speed: 0.33 }, { wave: 3, at: 1.0, x: -0.22, speed: 1.05 },
] as const;
const POSTS = [{ x: -0.1, y: 0.42 }, { x: 0.12, y: 0.22 }] as const; // stand still in the fog, between the lanes
const R = 0.036, BACK = 0.78, FOG = 0.02, KEEPER = -0.36, LINE = -0.47; // y of the start, the fog's edge, the robot, the goal line
const RADAR = v(0, -0.5, 0.2), REACH = 0.42, PAUSE = 1.1;
const LASERS = 21, PUFFS = 90;
const WAVE = 0.0039; // m: 77 GHz, as in cars

export default defineChallenge({
  hook: 'Balls shoot out of thick fog. Seen by eye, they come too late.',
  goal: 'Stop all six balls. The robot must be in place before you see them.',
  why: 'Radio waves pass through fog, rain and dust, and the echo also tells the speed. Cars use radar to brake in time.',
  hints: ['Laser light bounces off the fog itself. Try the other sensor.', 'Echoes without an arrow stand still. An arrow means: this one comes at you.', 'Two balls? The longer arrow is faster. Stop that one first, even if it is farther away.'],
  simplified: 'MuJoCo moves the balls. The radar echo is their true place and speed with noise added, and the fog is only drawn.',
  camera: { from: [0, -1.5, 1.2], look: [0, 0.1, 0.02] },
  mat: { size: [1.35, 1.5] },
  controls: {
    keeper: { type: 'slider', label: 'Goalkeeper', min: -REACH, max: REACH, value: 0, step: 0.01, unit: 'm', keys: ['ArrowLeft', 'ArrowRight'] },
    sensor: { type: 'choice', label: 'Sensor', options: { laser: 'Laser', radar: 'Radar' }, value: 'laser' },
  },
  mjcf: bench(`
    <default><default class="show"><geom contype="0" conaffinity="0"/></default></default>
    <worldbody>
      ${[-1, 1].map((s) => `<geom type="capsule" size=".012" fromto="${s * 0.52} ${LINE} 0 ${s * 0.52} ${LINE} .2" material="shell"/>`).join('')}
      <geom class="show" type="capsule" size=".012" fromto="-.52 ${LINE} .2 .52 ${LINE} .2" material="shell"/>
      <geom class="show" type="box" size=".045 .014 .032" pos="${RADAR.x} ${LINE} ${RADAR.z + 0.035}" material="graphite"/>
      <geom class="show" type="box" size=".034 .004 .022" pos="${RADAR.x} ${LINE + 0.016} ${RADAR.z + 0.035}" material="sky"/>
      ${POSTS.map(({ x, y }, i) => `<geom name="post${i}" type="cylinder" size=".02 .07" pos="${x} ${y} .07" material="stone"/>`).join('')}
      <body name="keeper" pos="0 ${KEEPER} 0">
        <joint name="keeper" type="slide" axis="1 0 0"/>
        <geom name="body" type="box" size=".075 .035 .05" pos="0 0 .062" mass="2" solref="-6000 -8" material="shell"/>
        ${[-1, 1].map((s) => `<geom class="show" type="capsule" size=".014" fromto="${s * 0.075} 0 .075 ${s * 0.1} .012 .04" mass=".02" material="sky"/>
        <geom class="show" type="cylinder" size=".02 .03" pos="${s * 0.05} 0 .02" euler="90 0 0" mass=".02" material="rubber"/>`).join('')}
      </body>
      ${BALLS.map((_, i) => `<body name="ball${i}" pos="${-0.4 + 0.16 * i} 1.2 ${R}"><freejoint/><geom name="ball${i}" type="sphere" size="${R}" mass=".05" material="rose"/></body>`).join('')}
    </worldbody>
    <actuator><position name="keeper" joint="keeper" kp="900" dampratio="1" forcerange="-60 60"/></actuator>`),

  start({ sim, controls, viz, hud, ros, rng, sfx, tell, fail }) {
    const keeper = sim.actuator('keeper'), robot = sim.body('keeper');
    const swap = BALLS.map(() => (rng.next() < 0.5 ? -1 : 1));
    const balls = BALLS.map((spec, i) => ({ ...spec, x: spec.x * swap[spec.wave] + rng.range(-0.03, 0.03), body: sim.body(`ball${i}`), geom: sim.geom(`ball${i}`), dof: sim.model.jnt_dofadr[sim.model.body_jntadr[sim.body(`ball${i}`).id]], state: 'waiting' as 'waiting' | 'coming' | 'saved', since: 0 }));
    const shelf = v(0, 0, 0);

    // --- /radar: 20 scans a second, one return per thing it hits ---
    const radar = ros.node('/radar'), scan = radar.publisher('/radar/scan', 'radar_msgs/msg/RadarScan', QOS.sensor);
    scan.msg.header.frame_id = 'radar_link';
    const pool: RadarReturn[] = Array.from({ length: BALLS.length + POSTS.length }, () => ({ range: 0, azimuth: 0, elevation: 0, doppler_velocity: 0, amplitude: 0 }));
    const detect = (x: number, y: number, towards: number, amplitude: number) => {
      const { returns } = scan.msg, dx = x - RADAR.x, dy = y - RADAR.y, one = pool[returns.length];
      one.range = Math.hypot(dx, dy) + rng.gauss(0, 0.004);
      one.azimuth = Math.atan2(-dx, dy) + rng.gauss(0, 0.014); // left of straight ahead is positive, as in ROS
      one.doppler_velocity = -towards + rng.gauss(0, 0.012); // only the part of the speed along the beam
      one.amplitude = amplitude;
      returns.push(one);
    };
    radar.timer(0.05, () => {
      scan.msg.returns.length = 0;
      for (let i = 0; i < POSTS.length; i++) detect(POSTS[i].x, POSTS[i].y, 0, 20);
      for (let i = 0; i < balls.length; i++) {
        const { body, state } = balls[i];
        if (state !== 'coming') continue;
        const { x, y } = body.pos, dx = x - RADAR.x, dy = y - RADAR.y, far = Math.hypot(dx, dy), vel = body.vel;
        detect(x, y, -(vel.x * dx + vel.y * dy) / far, 10);
      }
      scan.publish();
    });

    // --- What the player sees comes from the messages, not from the balls ---
    const echoes = new Dots(pool.length, 0.026, 0.75), dust = new Dots(LASERS, 0.011);
    viz.add(echoes.mesh);
    viz.add(dust.mesh);
    const arrows = pool.map(() => viz.arrow('velocity', { scale: 0.4, width: 0.014 })), tags = pool.map(() => viz.label('', 'velocity'));
    for (const { object } of arrows) {
      object.traverse((part) => {
        part.renderOrder = 7;
        if (part instanceof Mesh) (part.material as MeshStandardMaterial).transparent = true; // drawn after the fog
      });
    }
    const player = ros.node('/player'), seen = player.subscribe('/radar/scan', 'radar_msgs/msg/RadarScan', null, QOS.sensor);
    const speed = hud.gauge({ label: 'Fastest echo', unit: 'm/s', min: 0, max: 1.5, digits: 1, color: 'velocity' });
    const face = viz.face(robot, v(0, -0.037, 0.066), 0.046), at = v(0, 0, 0), towards = v(0, 0, 0);

    const fog = viz.add(new InstancedMesh(new SphereGeometry(0.13, 16, 12), new MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.35, transparent: true, opacity: 0.34, depthWrite: false }), PUFFS));
    fog.frustumCulled = false;
    fog.renderOrder = 3;
    const puffs = Array.from({ length: PUFFS }, (_, i) => ({ x: -0.55 + (1.1 * (i % 10)) / 9 + rng.range(-0.05, 0.05), y: FOG + 0.13 + (0.72 * Math.floor(i / 10)) / 8, z: rng.range(0.03, 0.13), phase: rng.range(0, 6.28) }));
    const place = new Matrix4();
    const laser = Array.from({ length: LASERS }, () => 0);
    player.timer(0.1, () => { for (let i = 0; i < LASERS; i++) laser[i] = FOG + rng.range(0, 0.05); });

    let wave = 0, clock = -PAUSE, saved = 0, lost = false, fastest = 0, best = 0;
    viz.label('Fog', 'signal').at(v(-0.52, BACK, 0.25));

    return {
      saved: () => saved, lane: (ball: number) => balls[ball].x,
      step(dt) {
        const go = controls.keeper.value - keeper.ctrl, most = 1.1 * dt;
        keeper.ctrl += Math.max(-most, Math.min(most, go));
        clock += dt;
        let open = 0;
        for (let i = 0; i < balls.length; i++) {
          const ball = balls[i], { body, state } = ball;
          if (state === 'waiting') {
            open += ball.wave === wave ? 1 : 0;
            if (lost || ball.wave !== wave || clock < ball.at) continue;
            body.place(at.set(ball.x, BACK, R));
            sim.data.qvel[ball.dof + 1] = -ball.speed;
            sim.data.qvel[ball.dof + 3] = ball.speed / R; // it rolls
            ball.state = 'coming';
            sfx('whoosh', 0.4);
          } else if (state === 'coming') {
            open++;
            if (sim.touching(robot, ball.geom)) {
              ball.state = 'saved';
              ball.since = 0;
              saved++;
              open--;
              viz.pop('Saved!', body.pos, 'goal');
              sfx(saved === balls.length ? 'ding' : 'pop');
              if (saved === 1 && controls.sensor.value === 'laser') tell('Lucky! The laser only sees the fog. The next one is faster.');
            } else if (body.pos.y < LINE && !lost) {
              lost = true;
              sfx('thud');
              fail(controls.sensor.value === 'laser' ? 'Goal! The laser only saw the fog. Radar looks through it.' : ball.wave > 1 ? 'Goal! Stop the longer arrow first: it is faster.' : 'Goal! Follow the echo with the arrow.');
            }
          } else if ((ball.since += dt) > 0.7 && ball.since < 10) {
            ball.since = 10; // off the pitch, onto the row of saved balls
            body.place(shelf.set(0.6, -0.5 + 0.09 * i, R));
          }
        }
        if (open === 0 && wave < 3) {
          wave++;
          clock = -PAUSE;
          if (wave === 2) tell('Now two at once. Which one arrives first?');
        }
      },
      progress: () => saved / balls.length,
      live(n) {
        n.v = fastest;
        n.w = WAVE;
        n.f = (2 * fastest) / WAVE; // hertz: how far the echo of the fastest thing is shifted
        n.radar = Number(controls.sensor.value === 'radar');
        n.best = best;
      },
      frame() {
        const byRadar = controls.sensor.value === 'radar', returns = seen.latest?.returns;
        fastest = 0;
        for (let i = 0; i < pool.length; i++) {
          tags[i].visible = false;
          const one = byRadar && returns && i < returns.length ? returns[i] : null;
          if (!one) {
            echoes.set(i, 0, 0, 0, 0, 0);
            arrows[i].hide();
            continue;
          }
          at.set(RADAR.x - one.range * Math.sin(one.azimuth), RADAR.y + one.range * Math.cos(one.azimuth), 0.06);
          const moves = -one.doppler_velocity > 0.1;
          echoes.set(i, at.x, at.y, at.z, 1.8, moves ? QUANTITY.danger : QUANTITY.signal, 0.6);
          if (moves) {
            fastest = Math.max(fastest, -one.doppler_velocity);
            towards.set(RADAR.x - at.x, RADAR.y - at.y, 0).setLength(-one.doppler_velocity);
            arrows[i].set(at, towards);
            tags[i].visible = true;
            tags[i].number(-one.doppler_velocity, 'm/s', 1).at(at).pos.x += Math.sign(at.x) * 0.16;
          } else arrows[i].hide();
        }
        best = Math.max(best, fastest);
        speed.set(fastest);
        for (let i = 0; i < LASERS; i++) dust.set(i, -0.5 + i / (LASERS - 1), laser[i], 0.07, byRadar ? 0 : 1, QUANTITY.danger);
        for (let i = 0; i < PUFFS; i++) {
          const { x, y, z, phase } = puffs[i], t = 0.5 * sim.time + phase;
          fog.setMatrixAt(i, place.makeTranslation(x + 0.02 * Math.sin(t), y, z + 0.015 * Math.cos(1.3 * t)));
        }
        fog.instanceMatrix.needsUpdate = true;
        for (let i = 0; i < balls.length; i++) viz.scene.meshes[balls[i].geom.id]!.visible = balls[i].state !== 'waiting' && balls[i].body.pos.y < FOG + 0.03;
        for (let i = 0; i < POSTS.length; i++) viz.scene.meshes[sim.geom(`post${i}`).id]!.visible = false;
        face.mood = lost ? 'dizzy' : saved === balls.length ? 'happy' : byRadar ? 'calm' : 'worried';
      },
    };
  },

  *solution(s) {
    s.say('The laser only sees the fog. Radio waves go through: radar.');
    yield s.wait(0.6);
    yield s.set('sensor', 'radar');
    s.say('The arrow is its speed. Two echoes have none: they stand still.');
    yield s.set('keeper', s.run.lane(0), 0.8);
    yield s.until(() => s.run.saved() === 1);
    s.say('Next arrow, next lane.');
    yield s.wait(1.4);
    yield s.set('keeper', s.run.lane(1), 0.4);
    yield s.until(() => s.run.saved() === 2);
    yield s.wait(1.7);
    s.say('Two come. The far one has the longer arrow: it gets here first.');
    yield s.set('keeper', s.run.lane(3), 0.4);
    yield s.until(() => s.run.saved() === 3);
    s.say('Now the slow one.');
    yield s.set('keeper', s.run.lane(2), 0.5);
    yield s.until(() => s.run.saved() === 4);
    yield s.wait(2.2);
    s.say('Again: long arrow first, then the short one.');
    yield s.set('keeper', s.run.lane(5), 0.3);
    yield s.until(() => s.run.saved() === 5);
    yield s.set('keeper', s.run.lane(4), 0.5);
    yield s.until(() => s.run.saved() === 6);
    yield s.wait(0.5);
  },
});
