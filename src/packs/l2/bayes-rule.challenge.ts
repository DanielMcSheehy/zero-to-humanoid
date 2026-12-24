import { Vector3 } from 'three';
import { bench, defineChallenge, v } from '@kit';

/** How often the tester beeps at a cracked part, and at a good part. */
const BEEP_CRACKED = 0.9, BEEP_GOOD = 0.2;
/** Crates by how many good parts there are for each cracked one. */
const RARE = 49, FEW = 9, HALF = 1, MOST = 1 / 9;
/** What the tester says (B = beep, q = quiet). One of each group comes, in any order. No rule of thumb gets all of them: not the beeps, not the crate, not counting balls. */
const GROUPS = [
  [{ crate: RARE, says: 'BB' }],
  [{ crate: FEW, says: 'BB' }, { crate: RARE, says: 'BBB' }],
  [{ crate: MOST, says: 'qq' }, { crate: MOST, says: 'qB' }],
  [{ crate: HALF, says: 'Bq' }, { crate: FEW, says: 'B' }],
  [{ crate: FEW, says: 'BBq' }, { crate: HALF, says: 'BBq' }],
] as const;

// The balance adds logarithms of odds: every ball weighs KG times the logarithm of how strongly it speaks.
const KG = 0.1, ARM = 0.32, PIVOT = 0.68, BACK = 0.16, STIFF = 3.2;
const NAT = KG * 9.81 * ARM; // torque of one unit of evidence
const BEEP = BEEP_CRACKED / BEEP_GOOD, QUIET = (1 - BEEP_GOOD) / (1 - BEEP_CRACKED); // 4.5 for cracked, 8 for good
const size = (nats: number) => 0.023 * Math.cbrt(nats); // same stuff: volume shows weight
const chance = (tilt: number) => 1 / (1 + Math.exp((-STIFF * tilt) / (NAT * Math.cos(tilt))));
/** The tilt at which the balance shows a chance. */
function tiltFor(p: number): number {
  let tilt = 0;
  for (let i = 0; i < 30; i++) tilt = (NAT * Math.log(p / (1 - p)) * Math.cos(tilt)) / STIFF;
  return tilt;
}
const NEEDLE = 0.27, MARKS = [0.01, 0.1, 0.5, 0.9, 0.99];
const EACH = 3; // evidence balls of each kind
const HOME = 0.13, TABLE = -0.24, BIN = 0.47; // the part's place on the table, the table's y, the bins' x

const list = (n: number, part: (i: number) => string) => Array.from({ length: n }, (_, i) => part(i)).join('');
const cup = (name: string, side: number) => `<body name="${name}" pos="${side * ARM} 0 0"><joint axis="0 1 0" damping=".004"/>
  <geom class="show" type="capsule" size=".003" fromto="0 0 0 -.085 0 -.16" material="steel"/><geom class="show" type="capsule" size=".003" fromto="0 0 0 .085 0 -.16" material="steel"/>
  <geom type="box" size=".088 .042 .005" pos="0 0 -.235" mass=".12" material="${side < 0 ? 'mint' : 'rose'}"/>
  ${[-1, 1].map((s) => `<geom type="box" size=".004 .042 .04" pos="${s * 0.088} 0 -.195" mass=".01" material="glass"/><geom type="box" size=".088 .004 .04" pos="0 ${s * 0.042} -.195" mass=".01" material="glass"/>`).join('')}</body>`;
/** A ball that speaks `times` as strongly for one side. */
const ball = (name: string, i: number, times: number, material: string) => {
  const nats = Math.log(times);
  return `<body name="${name}" pos="${i * 0.12} -6 ${size(nats)}"><joint type="free" damping=".0004"/>
  <geom type="sphere" size="${size(nats)}" mass="${KG * nats}" material="${material}"/></body>`;
};
const bin = (side: number, material: string) => `<geom type="box" size=".11 .1 .006" pos="${side * BIN} ${TABLE} .006" material="${material}"/>
  <geom type="box" size=".006 .1 .05" pos="${side * (BIN + 0.11)} ${TABLE} .05" material="${material}"/><geom type="box" size=".006 .1 .035" pos="${side * (BIN - 0.11)} ${TABLE} .035" material="${material}"/>
  <geom type="box" size=".11 .006 .05" pos="${side * BIN} ${TABLE + 0.1} .05" material="${material}"/><geom type="box" size=".11 .006 .02" pos="${side * BIN} ${TABLE - 0.1} .02" material="${material}"/>`;

export default defineChallenge({
  hook: 'It beeped! Is this part really cracked?',
  goal: 'Sort 5 parts: keep or scrap? A mistake costs one that you had.',
  why: 'Sensors give false alarms. A robot adds each clue to what it already knew.',
  hints: ['Start with the crate. How many good parts are there for one cracked part?', 'Multiply on each side: a beep is 4.5 for cracked, silence is 8 for good.', 'Compare the two products under the cups. The bigger one is more likely.'],
  simplified: 'The tester beeps at 9 of 10 cracked parts and 2 of 10 good ones. The parts are picked so that the likelier answer is always the true one.',
  camera: { from: [0, -2, 0.95], look: [0, 0, 0.45] },
  mat: { size: [1.5, 0.9] },
  controls: {
    keep: { type: 'tap', label: 'Keep', key: 'ArrowLeft' },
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
    ${ball(`prior_${FEW}`, 15, FEW, 'steel')}${ball(`prior_${RARE}`, 17, RARE, 'steel')}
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

  start({ sim, controls, viz, hud, rng, tell, sfx }) {
    const beam = sim.joint('beam'), arms = sim.actuator('robot'), whole = sim.equality('whole');
    const halves = [sim.body('half_l'), sim.body('half_r')], cups = { good: sim.body('good'), bad: sim.body('bad') };
    const beeps = Array.from({ length: EACH }, (_, i) => sim.body(`beep_${i}`)), quiets = Array.from({ length: EACH }, (_, i) => sim.body(`quiet_${i}`)), priors = [sim.body(`prior_${FEW}`), sim.body(`prior_${RARE}`)];
    const face = viz.face(sim.body('robot'), v(0, -0.022, 0.05), 0.036);
    const gauge = hud.gauge({ label: 'Chance of a crack', unit: '%', min: 0, max: 100, color: 'signal' });
    const label = viz.label('', 'signal'), forGood = viz.label('', 'goal'), forBad = viz.label('', 'danger');
    viz.label('Keep', 'goal').at(v(-BIN, TABLE, 0.15));
    viz.label('Scrap', 'danger').at(v(BIN, TABLE, 0.15));
    const at = new Vector3(), upright = halves[0].quat.clone(), apart = v(0.35, 0, 0), back = v(-0.35, 0, 0);
    // One case of each group, all in a new order.
    const pick = (group: number) => {
      const { crate, says } = rng.pick([...GROUPS[group]]), beeped = says.split('B').length - 1;
      const cracked = Math.max(1, 1 / crate) * BEEP ** beeped, good = Math.max(1, crate) * QUIET ** (says.length - beeped);
      return { group, crate, says: rng.next() < 0.5 ? says : [...says].reverse().join(''), chance: cracked / (cracked + good) };
    };
    const parts = GROUPS.map((_, group) => pick(group));
    for (let i = parts.length - 1; i > 0; i--) {
      const k = rng.int(i + 1);
      [parts[i], parts[k]] = [parts[k], parts[i]];
    }
    let surprise = parts.find(({ group }) => group === 1)!; // for the lesson
    /** After a mistake, the part before it and one like it go to the end of the row. So no rule of thumb ever gets through. */
    const again = () => {
      const from = Math.max(0, part - 1), back = parts.splice(from, part - from + 1);
      part = from;
      for (const { group } of back) {
        const fresh = pick(group);
        if (group === 1) surprise = fresh;
        parts.push(fresh);
      }
    };
    let part = 0, heard = 0, beeped = 0, quieted = 0, busy = 0, moving = 0, choice = 0, lamp = 0, loud = false, opened = false, wrong = false;

    const drop = (body: typeof cups.good, side: 'good' | 'bad', slot: number) => {
      at.copy(cups[side].pos);
      at.x += [-0.045, 0.045, 0][slot];
      at.z -= slot === 2 ? 0.05 : 0.09;
      body.place(at);
    };
    /** `9 × 8`: what speaks for one side, to be multiplied. */
    const product = (crate: number, times: number, clue: number) => [...(crate > 1 ? [String(Math.round(crate))] : []), ...Array.from({ length: times }, () => String(clue))].join(' × ') || '1';
    const write = () => {
      const { crate } = parts[part];
      forGood.text = `good: ${product(crate, quieted, 8)}`;
      forBad.text = `cracked: ${product(1 / crate, beeped, 4.5)}`;
    };
    const next = () => {
      const { crate } = parts[part];
      beeps.forEach((b, i) => b.place(at.set(i * 0.12, -6, 0.04)));
      quiets.forEach((b, i) => b.place(at.set((i + 8) * 0.12, -6, 0.04)));
      priors.forEach((b, i) => b.place(at.set(1.8 + i * 0.24, -6, 0.04)));
      halves.forEach((h, i) => h.place(at.set(i ? 0.0225 : -0.0225, TABLE, HOME + 0.05), upright));
      whole.active = true;
      opened = false;
      label.text = crate > 1 ? `Crate: 1 cracked, ${crate} good` : crate === 1 ? 'Crate: 1 cracked, 1 good' : 'Crate: 9 cracked, 1 good';
      heard = beeped = quieted = choice = moving = 0;
      if (crate !== HALF) drop(priors[crate === RARE ? 1 : 0], crate > 1 ? 'good' : 'bad', 0);
      write();
      busy = 1.3;
    };
    next();

    return {
      part: () => part,
      now: () => parts[part],
      ready: () => part < parts.length && !choice && busy <= 0 && heard === parts[part].says.length,
      cracked: () => parts[part].chance > 0.5,
      step(dt) {
        busy -= dt;
        lamp -= dt;
        if (part === parts.length) return;
        // The robot holds the beam level until the player has decided.
        if (!choice) beam.pos = beam.vel = 0;
        const { says, chance: likely } = parts[part], cracked = likely > 0.5;
        controls.keep.enabled = controls.scrap.enabled = !choice && busy <= 0 && heard === says.length;
        if (choice) {
          moving += dt;
          if (moving > 1 && !wrong && cracked !== choice > 0) {
            wrong = true;
            sfx('fail', 0.4);
            tell(`${cracked ? 'Cracked' : 'Good'} was more likely: ${forGood.text}, ${forBad.text}. See which side is heavier.`);
          }
          arms.ctrl = moving < 1 || wrong ? 0 : choice * 0.45 * Math.min(1, (moving - 1) / 0.5);
          if (moving > 2.1 && !opened && !wrong) {
            opened = true;
            whole.active = !cracked;
            if (cracked) {
              halves[0].push(back);
              halves[1].push(apart);
            }
            viz.pop(cracked ? 'Cracked!' : 'A good part', at.copy(halves[0].pos).setZ(0.24), 'goal');
            sfx('ding');
          }
          if (moving > 2.3) arms.ctrl = 0;
          if (moving < (wrong ? 5 : 2.9)) return; // time to read, and to see the scale tip
          if (wrong) again();
          else if (++part === parts.length) return;
          else if (part === 1) tell('A new part, from another crate.');
          wrong = false;
          next();
          return;
        }
        if (busy > 0) return;
        if (heard < says.length) {
          loud = says[heard++] === 'B';
          if (loud) drop(beeps[beeped], 'bad', beeped++ + (parts[part].crate < 1 ? 1 : 0));
          else drop(quiets[quieted], 'good', quieted++ + (parts[part].crate > 1 ? 1 : 0));
          write();
          viz.pop(loud ? 'BEEP!' : 'quiet', at.set(0, BACK, 0.46), loud ? 'danger' : 'goal');
          sfx(loud ? 'pop' : 'tap');
          lamp = 0.5;
          busy = 0.9;
        } else if (controls.keep.value || controls.scrap.value) {
          choice = controls.keep.value ? -1 : 1;
          sfx('whoosh', 0.6);
        }
      },
      // Of 100 parts from this crate: how many are cracked, or good, and give just these answers? The answers count only after the decision.
      live(n) {
        const { crate } = parts[Math.min(part, parts.length - 1)], b = choice ? beeped : 0, q = choice ? quieted : 0;
        n.a = (100 / (1 + crate)) * BEEP_CRACKED ** b * (1 - BEEP_CRACKED) ** q;
        n.b = (100 * crate) / (1 + crate) * BEEP_GOOD ** b * (1 - BEEP_GOOD) ** q;
        n.c = n.a / (n.a + n.b);
        n.decided = choice ? 1 : 0;
        n.beeps = surprise.says.length;
        n.chance = surprise.chance;
        n.crate = surprise.crate + 1;
      },
      progress: () => part / parts.length,
      frame() {
        gauge.set(choice ? chance(beam.pos) * 100 : Infinity);
        label.at(at.set(0, TABLE - 0.13, 0));
        forGood.at(at.copy(cups.good.pos), -0.3);
        forBad.at(at.copy(cups.bad.pos), -0.3);
        viz.tint('lamp', lamp > 0 ? (loud ? 0xd81f45 : 0x1fae63) : 0xcfe4f5, lamp > 0 ? 1 : 0);
        face.mood = part === parts.length ? 'happy' : choice ? 'calm' : 'worried';
      },
    };
  },

  *solution(s) {
    s.say('First the crate: that many good parts for one cracked part.');
    let part = 0;
    while (part < GROUPS.length) {
      yield s.until(() => s.run.ready());
      if (part === 0) s.say('Then multiply on each side. The bigger product is more likely.');
      yield s.wait(1.2);
      yield s.tap(s.run.cracked() ? 'scrap' : 'keep');
      yield s.until(() => s.run.part() > part);
      part++;
    }
  },
});
