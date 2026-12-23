import { Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';

/** How often the tester beeps at a cracked part, and at a good part. */
const BEEP_CRACKED = 0.9, BEEP_GOOD = 0.2;
const RARE = 0.1, COMMON = 0.9; // share of cracked parts in the two crates
/** The parts in order. `first` lists what the tester says at first (B = beep, q = quiet); after that it is chance. */
const PARTS = [
  { crate: RARE, cracked: false, first: 'Bqq' }, { crate: RARE, cracked: true, first: 'BBB' },
  { crate: RARE, cracked: false, first: 'q' }, { crate: RARE, cracked: false, first: 'BqBqq' },
  { crate: COMMON, cracked: true, first: 'qBB' }, { crate: COMMON, cracked: false, first: 'qqq' },
  { crate: COMMON, cracked: true, first: 'B' },
] as const;
const TESTS = 20;

// The balance adds logarithms of odds: every ball weighs KG times the logarithm of how strongly it speaks.
const KG = 0.1, ARM = 0.32, PIVOT = 0.68, BACK = 0.16, STIFF = 3.2;
const NAT = KG * 9.81 * ARM; // torque of one unit of evidence
const odds = (p: number) => Math.log(p / (1 - p));
const BEEP = Math.log(BEEP_CRACKED / BEEP_GOOD), QUIET = Math.log((1 - BEEP_GOOD) / (1 - BEEP_CRACKED)), PRIOR = odds(COMMON);
const size = (nats: number) => 0.026 * Math.cbrt(nats); // same stuff: volume shows weight
const chance = (tilt: number) => 1 / (1 + Math.exp((-STIFF * tilt) / (NAT * Math.cos(tilt))));
/** The tilt at which the balance shows a chance. */
function tiltFor(p: number): number {
  let tilt = 0;
  for (let i = 0; i < 30; i++) tilt = (NAT * odds(p) * Math.cos(tilt)) / STIFF;
  return tilt;
}
const NEEDLE = 0.27, MARKS = [0.01, 0.1, 0.5, 0.9, 0.99];
const EACH = 5; // evidence balls of each kind
const HOME = 0.13, TABLE = -0.24, BIN = 0.47; // the part's place on the table, the table's y, the bins' x

const list = (n: number, part: (i: number) => string) => Array.from({ length: n }, (_, i) => part(i)).join('');
const cup = (name: string, side: number) => `<body name="${name}" pos="${side * ARM} 0 0"><joint axis="0 1 0" damping=".004"/>
  <geom class="show" type="capsule" size=".003" fromto="0 0 0 -.085 0 -.16" material="steel"/><geom class="show" type="capsule" size=".003" fromto="0 0 0 .085 0 -.16" material="steel"/>
  <geom type="box" size=".088 .042 .005" pos="0 0 -.235" mass=".12" material="${side < 0 ? 'mint' : 'rose'}"/>
  ${[-1, 1].map((s) => `<geom type="box" size=".004 .042 .04" pos="${s * 0.088} 0 -.195" mass=".01" material="glass"/><geom type="box" size=".088 .004 .04" pos="0 ${s * 0.042} -.195" mass=".01" material="glass"/>`).join('')}</body>`;
const ball = (name: string, i: number, nats: number, material: string) => `<body name="${name}" pos="${i * 0.12} -6 ${size(nats)}"><joint type="free" damping=".0004"/>
  <geom type="sphere" size="${size(nats)}" mass="${KG * nats}" material="${material}"/></body>`;
const bin = (side: number, material: string) => `<geom type="box" size=".11 .1 .006" pos="${side * BIN} ${TABLE} .006" material="${material}"/>
  <geom type="box" size=".006 .1 .05" pos="${side * (BIN + 0.11)} ${TABLE} .05" material="${material}"/><geom type="box" size=".006 .1 .035" pos="${side * (BIN - 0.11)} ${TABLE} .035" material="${material}"/>
  <geom type="box" size=".11 .006 .05" pos="${side * BIN} ${TABLE + 0.1} .05" material="${material}"/><geom type="box" size=".11 .006 .02" pos="${side * BIN} ${TABLE - 0.1} .02" material="${material}"/>`;

export default defineChallenge({
  hook: 'It beeped! Is this part really cracked?',
  goal: 'Sort 7 parts: keep the good ones, scrap the cracked ones.',
  why: 'Sensors give false alarms. A robot adds each clue to what it already knew.',
  hints: ['Crate 1 has few cracked parts. One beep does not prove much there.', 'Test again until the needle is close to the end of the scale.', 'Crate 2 is mostly cracked: now one quiet test proves little.'],
  simplified: 'The tester is a chance model: it beeps at 9 of 10 cracked parts and 2 of 10 good ones. Its first answers for each part are picked in advance.',
  camera: { from: [0, -2, 0.95], look: [0, 0, 0.45] },
  mat: { size: [1.5, 0.9] },
  controls: {
    keep: { type: 'tap', label: 'Keep', key: 'ArrowLeft' },
    test: { type: 'tap', label: 'Test', key: 'Space' },
    scrap: { type: 'tap', label: 'Scrap', key: 'ArrowRight' },
  },
  mjcf: bench(`<default><default class="show"><geom contype="0" conaffinity="0" mass="0"/></default></default>
  <worldbody>
    <geom type="cylinder" size=".09 .012" pos="0 ${BACK} .012" material="graphite"/><geom type="capsule" size=".014" fromto="0 ${BACK + 0.03} 0 0 ${BACK + 0.03} ${PIVOT}" material="steel"/>
    ${MARKS.map((p) => { const a = tiltFor(p); return `<geom type="sphere" size="${p === 0.5 ? 0.008 : 0.011}" pos="${NEEDLE * Math.sin(a)} ${BACK} ${PIVOT + NEEDLE * Math.cos(a)}" material="${p < 0.5 ? 'mint' : p > 0.5 ? 'rose' : 'steel'}"/>`; }).join('')}
    <body name="beam" pos="0 ${BACK} ${PIVOT}"><joint name="beam" axis="0 1 0" stiffness="${STIFF}" damping=".75" range="-34 34" limited="true"/>
      <geom class="show" type="capsule" size=".011" fromto="${-ARM} 0 0 ${ARM} 0 0" material="brass" mass=".2"/><geom class="show" type="sphere" size=".026" material="brass"/>
      <geom class="show" type="capsule" size=".005" fromto="0 -.012 0 0 -.012 ${NEEDLE - 0.03}" material="graphite"/>
      ${cup('good', -1)}${cup('bad', 1)}</body>
    ${list(EACH, (i) => ball(`beep_${i}`, i, BEEP, 'rose') + ball(`quiet_${i}`, i + 8, QUIET, 'mint'))}
    ${ball('prior', 15, PRIOR, 'steel')}
    <geom type="box" size=".2 .075 .012" pos="0 ${TABLE} ${HOME - 0.052}" material="wood" friction=".4"/><geom type="box" size=".03 .05 .035" pos="0 ${TABLE} .035" material="wood"/>
    ${bin(-1, 'mint')}${bin(1, 'rose')}
    <body name="robot" pos="0 -.08 ${HOME}"><joint name="robot" type="slide" axis="1 0 0" damping="5"/>
      <geom type="box" size=".05 .03 .045" pos="0 .01 .045" mass=".5" material="shell"/><geom type="box" size=".055 .035 .02" pos="0 .01 -.02" mass=".4" material="graphite"/>
      <geom name="lamp" type="sphere" size=".014" pos="0 .01 .103" mass=".01" material="glass"/>
      ${[-1, 1].map((s) => `<geom type="box" size=".008 .1 .012" pos="${s * 0.067} -.105 -.01" mass=".05" material="graphite"/>`).join('')}</body>
    ${[-1, 1].map((s) => `<body name="half_${s < 0 ? 'l' : 'r'}" pos="${s * 0.0225} ${TABLE} ${HOME}"><freejoint/><geom type="box" size=".022 .04 .036" mass=".08" material="iron" friction=".4"/>
      <geom class="show" type="box" size=".023 .041 .007" material="steel"/></body>`).join('')}
  </worldbody>
  <equality><weld name="whole" body1="half_l" body2="half_r" solref=".004 1"/></equality>
  <actuator><position name="robot" joint="robot" kp="400" dampratio="1"/></actuator>`),

  start({ sim, controls, viz, hud, rng, tell, fail, sfx }) {
    const beam = sim.joint('beam'), arms = sim.actuator('robot'), whole = sim.equality('whole');
    const halves = [sim.body('half_l'), sim.body('half_r')], cups = { good: sim.body('good'), bad: sim.body('bad') };
    const beeps = Array.from({ length: EACH }, (_, i) => sim.body(`beep_${i}`)), quiets = Array.from({ length: EACH }, (_, i) => sim.body(`quiet_${i}`)), prior = sim.body('prior');
    const face = viz.face(sim.body('robot'), v(0, -0.022, 0.05), 0.036);
    const gauge = hud.gauge({ label: 'Chance of a crack', unit: '%', min: 0, max: 100, color: 'signal' });
    const crate = viz.label('', 'signal'), stock = hud.gauge({ label: 'Tests left', min: 0, max: TESTS, digits: 0, color: 'player' });
    viz.label('Keep', 'goal').at(v(-BIN, TABLE, 0.15));
    viz.label('Scrap', 'danger').at(v(BIN, TABLE, 0.15));
    viz.label('good', 'goal').at(v(-0.27, BACK, PIVOT + NEEDLE));
    viz.label('cracked', 'danger').at(v(0.3, BACK, PIVOT + NEEDLE));
    const at = new Vector3(), upright = halves[0].quat.clone(), apart = v(0.35, 0, 0), back = v(-0.35, 0, 0);
    const asked = { rare: 0, common: 0 }; // tests in each crate, for the lesson
    let part = 0, heard = 0, beeped = 0, quieted = 0, left = TESTS, busy = 0, moving = 0, choice = 0, lamp = 0, loud = false, opened = false;

    const drop = (body: typeof prior, side: 'good' | 'bad', slot: number) => {
      at.copy(cups[side].pos);
      at.x += slot % 2 ? 0.04 : -0.04;
      at.z -= 0.07;
      body.place(at);
    };
    const next = () => {
      const { crate: share } = PARTS[part];
      beeps.forEach((b, i) => b.place(at.set(i * 0.12, -6, 0.04)));
      quiets.forEach((b, i) => b.place(at.set((i + 8) * 0.12, -6, 0.04)));
      drop(prior, share < 0.5 ? 'good' : 'bad', 0);
      halves.forEach((h, i) => h.place(at.set(i ? 0.0225 : -0.0225, TABLE, HOME + 0.05), upright));
      whole.active = true;
      opened = false;
      crate.text = share < 0.5 ? 'Crate 1: 1 in 10 is cracked' : 'Crate 2: 9 in 10 are cracked';
      heard = beeped = quieted = choice = moving = 0;
      busy = 0.9;
    };
    next();

    return {
      part: () => part,
      sure: () => busy <= 0 && !choice && Math.abs(beam.vel) < 0.02 && Math.abs(chance(beam.pos) - 0.5) > 0.44,
      cracked: () => chance(beam.pos) > 0.5,
      ready: () => busy <= 0 && !choice && Math.abs(beam.vel) < 0.02,
      step(dt) {
        busy -= dt;
        lamp -= dt;
        if (part === PARTS.length) return;
        const { cracked, first } = PARTS[part];
        if (choice) {
          moving += dt;
          arms.ctrl = choice * 0.45 * Math.min(1, moving / 0.6);
          if (moving > 1.4 && !opened) {
            opened = true;
            whole.active = !cracked;
            if (cracked) {
              halves[0].push(back);
              halves[1].push(apart);
            }
            viz.pop(cracked ? 'Cracked!' : 'A good part', at.copy(halves[0].pos).setZ(0.24), cracked === choice > 0 ? 'goal' : 'danger');
            sfx(cracked === choice > 0 ? 'ding' : 'thud');
            if (cracked !== choice > 0) fail(cracked ? 'You kept a cracked part. Was the needle near the end?' : 'You scrapped a good part. Was the needle near the end?');
          }
          if (moving > 1.6) arms.ctrl = 0;
          if (moving < 2.3) return;
          part++;
          if (part === PARTS.length) return;
          if (PARTS[part].crate !== PARTS[part - 1].crate) tell('A new crate! Now most parts are cracked.');
          next();
          return;
        }
        if (busy > 0) return;
        if (controls.test.value) {
          if (left === 0) return tell('The tester is empty. Decide with what you know.');
          loud = heard < first.length ? first[heard] === 'B' : rng.next() < (cracked ? BEEP_CRACKED : BEEP_GOOD);
          if ((loud ? beeped : quieted) === EACH) return tell('That cup is full. The needle is clear enough.');
          if (loud) drop(beeps[beeped++], 'bad', beeped);
          else drop(quiets[quieted++], 'good', quieted);
          viz.pop(loud ? 'BEEP!' : 'quiet', at.set(0, BACK, 0.46), loud ? 'danger' : 'goal');
          sfx(loud ? 'pop' : 'tap');
          heard++;
          left--;
          asked[PARTS[part].crate < 0.5 ? 'rare' : 'common']++;
          lamp = 0.5;
          busy = 0.7;
        } else if (controls.keep.value || controls.scrap.value) {
          choice = controls.keep.value ? -1 : 1;
          sfx('whoosh', 0.6);
        }
      },
      // Of 100 parts from this crate: how many are cracked, or good, and give just these answers?
      live(n) {
        const { crate: share } = PARTS[Math.min(part, PARTS.length - 1)];
        n.a = 100 * share * BEEP_CRACKED ** beeped * (1 - BEEP_CRACKED) ** quieted;
        n.b = 100 * (1 - share) * BEEP_GOOD ** beeped * (1 - BEEP_GOOD) ** quieted;
        n.c = n.a / (n.a + n.b);
        n.tests = heard;
        n.rare = asked.rare;
        n.common = asked.common;
      },
      progress: () => part / PARTS.length,
      frame() {
        const p = chance(beam.pos);
        gauge.set(p * 100);
        crate.at(at.set(0, TABLE - 0.13, 0));
        stock.set(left);
        viz.tint('lamp', lamp > 0 ? (loud ? 0xd81f45 : 0x1fae63) : 0xcfe4f5, lamp > 0 ? 1 : 0);
        face.mood = part === PARTS.length ? 'happy' : Math.abs(p - 0.5) < 0.35 ? 'worried' : 'calm';
      },
    };
  },

  *solution(s) {
    s.say('Most parts in crate 1 are good, so the needle starts at 10%.');
    yield s.wait(1.5);
    let part = -1;
    while (s.run.part() < PARTS.length) {
      if (s.run.part() !== part) {
        part = s.run.part();
        if (part === 1) s.say('Test until the needle is close to an end.');
        if (part === 4) s.say('Crate 2: the same tester, but the needle starts at 90%.');
      }
      yield s.until(() => s.run.ready() || s.run.part() === PARTS.length);
      if (s.run.part() === PARTS.length) break;
      if (!s.run.sure()) {
        yield s.tap('test');
        yield s.wait(0.8);
        if (part === 0) s.say('One beep is not enough here. Test again.');
        continue;
      }
      yield s.tap(s.run.cracked() ? 'scrap' : 'keep');
      yield s.until(() => s.run.part() > part);
    }
  },
});
