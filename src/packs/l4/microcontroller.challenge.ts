import { BoxGeometry, CanvasTexture, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import { defineChallenge, QUANTITY, v } from '@kit';
import type { Rng } from '../../core/rng.ts';
import { scenery } from './l4-drive-circuit.ts';

const LATE = 25; // ms: with a longer pass this robot cannot balance
const REST = 2; // ms: the loop between two programs, with nothing but balancing
const FITS = 24, FALLS = 33; // ms: every program takes at most the one, or at least the other, so that nothing is a matter of luck
const GAINS = { x: 0.515, v: 0.469, lean: 1.616, rate: 0.22 } as const; // N m per m, m/s, rad, rad/s
const WHEEL = 0.05, START = -0.6, PADS = [-0.36, -0.12, 0.12, 0.36, 0.6] as const, PACE = 0.3; // m, m/s
const MM = 0.021, LEFT = -0.6, ROW = 0.55, BOARD = 0.2; // the bar of one pass: metres per ms, where it starts, height, y
const SHEET = { w: 1.36, h: 0.66, z: 0.94, dots: 500 }; // the table of programs: metres, height of its middle, pixels per metre
const NAMES = ['a', 'b', 'c'] as const;
type Name = (typeof NAMES)[number];
type Program = readonly [balance: number, radio: number, camera: number]; // ms
const sum = (p: Program) => p[0] + p[1] + p[2];

function shuffle<T>(list: T[], rng: Rng): T[] {
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}
/** Three programs. `rank` counts how many of them have less camera time than the best one: the longest camera job that fits. */
function deal(rank: number, rng: Rng): Program[] {
  const ms = (least: number, most: number) => least + Math.floor(rng.next() * (most - least + 1));
  for (;;) {
    const list: Program[] = NAMES.map(() => [ms(2, 6), ms(2, 14), ms(5, 21)]);
    const cameras = list.map((p) => p[2]).sort((a, b) => a - b), fits = list.filter((p) => sum(p) <= FITS);
    if (list.some((p) => sum(p) > FITS && sum(p) < FALLS) || cameras[1] - cameras[0] < 2 || cameras[2] - cameras[1] < 2 || fits.length === 0) continue;
    if (cameras.indexOf(Math.max(...fits.map((p) => p[2]))) === rank) return list;
  }
}

/** The table of programs, drawn on the board: labels would cover each other on a phone. Without a page there is nothing to draw on. */
function table() {
  const canvas = typeof document === 'undefined' ? undefined : document.createElement('canvas'), pen = canvas?.getContext('2d'), texture = canvas && new CanvasTexture(canvas);
  if (canvas && texture) {
    canvas.width = SHEET.w * SHEET.dots;
    canvas.height = SHEET.h * SHEET.dots;
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
  }
  return {
    mesh: new Mesh(new PlaneGeometry(SHEET.w, SHEET.h), new MeshBasicMaterial({ map: texture ?? null, transparent: true, toneMapped: false })),
    /** `running` is the line that runs, the others fade. */
    draw(list: readonly Program[], running: number): void {
      if (!canvas || !pen || !texture) return;
      const { width, height } = canvas, row = height / 4, columns = [0.09, 0.32, 0.58, 0.84].map((k) => k * width);
      pen.clearRect(0, 0, width, height);
      pen.textAlign = 'center';
      pen.textBaseline = 'middle';
      pen.fillStyle = '#c3cbe0';
      pen.font = "600 46px 'Fredoka Variable', system-ui, sans-serif";
      ['', 'balance', 'radio', 'camera'].forEach((name, i) => pen.fillText(name, columns[i], row * 0.5));
      list.forEach((program, i) => {
        const y = row * (i + 1.5);
        pen.globalAlpha = running < 0 || running === i ? 1 : 0.25;
        pen.fillStyle = 'rgb(255 255 255 / 0.1)';
        pen.fillRect(0, y - row * 0.44, width, row * 0.88);
        pen.font = "600 76px 'Fredoka Variable', system-ui, sans-serif";
        pen.fillStyle = '#ffc21a';
        pen.fillText(NAMES[i].toUpperCase(), columns[0], y + 4);
        program.forEach((ms, k) => {
          pen.fillStyle = ['#a9d8c8', '#a8c8e8', '#e8b4b8'][k];
          pen.fillText(String(ms), columns[k + 1], y + 4);
          if (k > 0) pen.fillText('+', (columns[k] + columns[k + 1]) / 2, y);
        });
        pen.globalAlpha = 1;
      });
      texture.needsUpdate = true;
    },
  };
}

export default defineChallenge({
  hook: 'A sharper camera picture takes longer. Too long, and the robot falls.',
  goal: 'Run the longest camera job whose whole line still beats 25 ms.',
  why: 'A robot’s microcontroller repeats read, think, act, often 1000 times a second. One slow job and it falls.',
  hints: ['One pass is balance + radio + camera. The chip sees the lean once per pass.', 'Add up each line, and cross out what takes longer than 25 ms.', 'Of the programs that are left, take the longest camera job.'],
  simplified: 'Each job takes a fixed time, chosen for this game. The balancing itself is real: late answers make it fall.',
  camera: { from: [0, -2.5, 1], look: [0, 0, 0.55] },
  mat: { size: [1.6, 0.6] },
  controls: {
    program: { type: 'choice', label: 'Program', options: { a: 'A', b: 'B', c: 'C' }, value: 'a' },
    run: { type: 'tap', label: 'Run', key: 'Space' },
  },
  mjcf: scenery('friction="1"', `
    <worldbody>
      <geom type="box" size=".7 .008 .4" pos="0 ${BOARD + 0.02} .885" material="graphite"/>
      <geom type="box" size=".67 .004 .045" pos="0 ${BOARD + 0.009} ${ROW}" material="iron"/>
      <body name="robot" pos="${START} 0 ${WHEEL}">
        <joint name="x" type="slide" axis="1 0 0"/><joint name="z" type="slide" axis="0 0 1"/><joint name="lean" axis="0 1 0"/>
        <geom type="box" size=".02 .02 .06" pos="0 0 .05" mass=".1" material="steel"/>
        <geom name="chest" class="solid" type="box" size=".045 .06 .085" pos="0 0 .19" mass=".7" material="shell"/>
        <geom type="cylinder" size=".004 .02" pos="0 .03 .295" mass=".001" material="steel"/>
        <geom name="lamp" type="sphere" size=".011" pos="0 .03 .32" mass=".001" material="glass"/>
        <body name="wheels"><joint name="wheels" axis="0 1 0" armature=".0003"/>
          ${[-0.08, 0.08].map((y) => `<geom class="solid" type="cylinder" size="${WHEEL} .008" pos="0 ${y} 0" euler="90 0 0" mass=".12" material="rubber"/>
            <geom type="box" size=".035 .009 .006" pos="0 ${y} 0" mass=".001" material="steel"/>`).join('')}</body>
      </body>
      <body name="stand" mocap="true" pos="${START} 0 0">
        ${[-1, 1].map((s) => `<geom type="box" size=".008 .03 .11" pos="${s * 0.056} 0 .11" material="stone"/>`).join('')}</body>
    </worldbody>
    <equality><weld name="stand" body1="robot"/></equality>
    <actuator><motor name="wheels" joint="wheels" ctrlrange="-1.2 1.2" ctrllimited="true"/></actuator>`),
  start({ sim, controls, viz, rng, tell, fail, sfx, hold }) {
    // No letter is right more than twice, so that one answer for all rounds never gets through.
    const letters = shuffle<Name>([...NAMES, ...NAMES], rng);
    const rounds = shuffle([0, 1, 1, 2, 2], rng).map((rank, i) => {
      const list = deal(rank, rng), k = list.indexOf(list.reduce((a, b) => (sum(b) <= FITS && (sum(a) > FITS || b[2] > a[2]) ? b : a))), at = NAMES.indexOf(letters[i]);
      [list[k], list[at]] = [list[at], list[k]];
      return { list, best: letters[i] };
    });
    const robot = sim.body('robot'), slide = sim.joint('x'), lean = sim.joint('lean'), motor = sim.actuator('wheels'), weld = sim.equality('stand'), stand = sim.body('stand');
    const face = viz.face(robot, v(0, -0.062, 0.2), 0.045), zone = viz.zone('box', v(0.08, 0.12, 0.16), v(PADS[0], 0, 0.165));
    const limit = viz.line('danger', { width: 0.006 }), limitX = LEFT + LATE * MM;
    limit.set(v(limitX, BOARD - 0.02, ROW - 0.06), v(limitX, BOARD - 0.02, ROW + 0.06));
    viz.label(`${LATE} ms`, 'danger').at(v(limitX, BOARD, ROW), -0.1).visible = true;
    const sheet = table(), total = viz.label('', 'signal'), totalAt = v(LEFT, BOARD, ROW);
    // One block for each job of the running program, as long as its time.
    const blocks = [0xa9d8c8, 0xa8c8e8, 0xe8b4b8].map((color) => viz.add(new Mesh(new BoxGeometry(1, 0.02, 0.066), new MeshStandardMaterial({ color, roughness: 0.45 }))));
    viz.add(sheet.mesh).position.set(0, BOARD + 0.008, SHEET.z);
    sheet.mesh.rotation.x = Math.PI / 2;
    let drawn = '';
    const back = v(START, 0, 0), ran: Program[] = [], rest: Program = [REST, 0, 0];
    let round = 0, state: 'plan' | 'run' = 'plan', program: Program = rest, chosen: Name = 'a', t = 0, goal = START, clock = 0, next = 0, free = false, over = false, blink = false, share = 0, steady = hold(0.5);
    const current = () => rounds[Math.min(round, rounds.length - 1)];
    return {
      round: () => round,
      ready: () => state === 'plan' && round < rounds.length,
      current,
      step(dt) {
        const x = START + slide.pos, pass = sum(program);
        controls.program.enabled = controls.run.enabled = state === 'plan' && round < rounds.length;
        if (state === 'plan' && round < rounds.length && controls.run.value) {
          chosen = controls.program.value;
          program = current().list[NAMES.indexOf(chosen)];
          state = 'run';
          t = 0;
          clock = 0;
          if (!free) { free = true; weld.active = false; }
          sfx('pop');
        }
        t += dt;
        if (free && back.y < 0.3) { back.y += 0.8 * dt; stand.place(back); }
        const to = state === 'run' ? PADS[round] : goal, speed = over ? 0 : Math.max(-PACE, Math.min(PACE, 5 * (to - goal)));
        goal += speed * dt;
        // One pass: look at the start, answer at the end. In between the motors keep the old answer.
        if ((clock += dt * 1000) >= pass) {
          clock = 0;
          motor.ctrl = free && !over ? next : 0;
          next = GAINS.x * (x - goal) + GAINS.v * (slide.vel - speed) + GAINS.lean * lean.pos + GAINS.rate * lean.vel;
          blink = !blink;
        }
        if (over || round === rounds.length || Math.abs(lean.pos) < 0.9) return;
        over = true;
        sfx('thud');
        fail(`${program.join(' + ')} = ${pass} ms: it fell before the chip looked again.`);
      },
      progress() {
        if (round === rounds.length) return 1;
        zone.fill = share = steady(state === 'run' && !over && t > 1.4 && Math.abs(robot.pos.x - PADS[round]) < 0.08 && Math.abs(slide.vel) < 0.15);
        if (share < 1) return (round + share * 0.95) / rounds.length;
        const { best, list } = current();
        if (chosen !== best) {
          fail(`Steady, but not the sharpest: ${best.toUpperCase()} takes ${sum(list[NAMES.indexOf(best)])} ms, with ${list[NAMES.indexOf(best)][2]} for the camera.`);
          return round / rounds.length;
        }
        viz.pop('Sharp and steady!', robot.pos, 'goal');
        sfx('ding');
        ran.push(program);
        program = rest;
        state = 'plan';
        steady = hold(0.5);
        share = 0;
        if (++round === 1) tell('Three new programs.');
        return round / rounds.length;
      },
      live(n) {
        [n.t_1, n.t_2, n.t_3] = program.map((ms) => ms / 1000);
        n.t_loop = n.t_1 + n.t_2 + n.t_3;
        n.plan = state === 'plan' ? 1 : 0;
        n.over = round === rounds.length ? 1 : 0;
        n.longest = Math.max(0, ...ran.map(sum));
        n.camera = Math.max(0, ...ran.map((p) => p[2]));
      },
      frame() {
        zone.pos.x = PADS[Math.min(round, PADS.length - 1)];
        zone.visible = round < rounds.length;
        const grown = state === 'run' ? Math.min(1, t / 0.5) : 1, now = `${round} ${state}`;
        if (now !== drawn) {
          drawn = now;
          sheet.draw(current().list, state === 'run' ? NAMES.indexOf(chosen) : -1);
        }
        let from = LEFT;
        blocks.forEach((block, i) => {
          const long = Math.max(0.0001, program[i] * MM * grown);
          block.visible = program[i] > 0;
          block.scale.x = Math.max(0.0001, long - 0.004);
          block.position.set(from + long / 2, BOARD - 0.004, ROW);
          from += long;
        });
        total.text = `${sum(program)} ms`;
        total.visible = state === 'run' && grown === 1;
        totalAt.x = from + 0.07;
        total.at(totalAt, 0);
        viz.tint('lamp', blink ? QUANTITY.electric : 0x8d93a3, blink ? 0.8 : 0);
        face.mood = over ? 'dizzy' : round === rounds.length || share > 0.1 ? 'happy' : sum(program) > LATE ? 'worried' : 'calm';
      },
    };
  },
  *solution(s) {
    for (let i = 0; i < PADS.length; i++) {
      yield s.until(() => s.run.ready());
      const { list, best } = s.run.current(), sums = list.map((p, k) => `${NAMES[k].toUpperCase()} ${sum(p)}`).join(', ');
      s.say(`${sums} ms. Of those under ${LATE}, ${best.toUpperCase()} has the longest camera job.`);
      yield s.wait(0.6);
      yield s.set('program', best);
      yield s.wait(1);
      yield s.tap('run');
      yield s.until(() => s.run.round() > i);
    }
  },
});
