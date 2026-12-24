import { bench, defineChallenge, v } from '@kit';
import { CylinderGeometry, Mesh, MeshStandardMaterial } from 'three';
import { HAND_SETUP, hoist, Hoist } from './l8b-fingers-hands.ts';

/** Layers from the top of the pile down: thickness in m, mass, and how much one mm of needle holds (N). */
const LAYERS = [
  { name: 'foam', label: 'Foam', thick: 0.026, kg: 0.17, grip: 0.15, bend: 0.2, material: 'mint' },
  { name: 'fleece', label: 'Fleece', thick: 0.01, kg: 0.12, grip: 0.36, bend: 0.006, material: 'sky' },
  { name: 'felt', label: 'Felt', thick: 0.017, kg: 0.2, grip: 0.24, bend: 0.06, material: 'rose' },
] as const;
const PARTS = [-3, -2, -1, 0, 1, 2, 3], PART = 0.028; // strips across x, joined by hinges
const FROM = -0.15, TO = 0.15, TABLE = 0.05; // m
const PLATE = 0.052; // m: from the flange down to the bottom of the plate
const NEEDLES = [[-1, -0.035], [-1, 0.035], [1, -0.035], [1, 0.035]] as const; // strip, y
const SPRING = 900, DRAG = 3; // N/m, Ns/m: one needle in the cloth
const X = [-0.17, 0.17] as const, Z = [TABLE + PLATE + 0.01, 0.31] as const, HOME = [FROM, 0.27] as const;
const PILE = LAYERS.map((_, i) => TABLE + LAYERS.slice(i + 1).reduce((sum, l) => sum + l.thick + 0.0005, 0));

export default defineChallenge({
  hook: 'Suction pulls air straight through cloth. Needles do not care.',
  goal: 'Move the pile to the green table, one layer at a time. Two at once cost one.',
  why: 'Sewing robots pick cloth and foam with needles: deep enough to hold, too short to reach the next layer.',
  simplified: 'Cloth is a row of hinged strips. A needle holds more the deeper it sits in a layer; the threads are not simulated.',
  hints: [
    'Lower the plate onto the pile, push the needles out, then lift.',
    'Slips off? Go deeper. Two layers at once? Not so deep.',
    'Foam about 19 mm, fleece about 7 mm, felt about 13 mm. Pull the needles in to let go.',
  ],
  camera: { from: [0, -0.8, 0.36], look: [0, 0, 0.155] },
  mat: { size: [0.66, 0.36] },
  controls: {
    hand: { type: 'handle', label: 'Hand', at: [HOME[0], -0.05, HOME[1]], x: X, z: Z, knob: false, geoms: ['wrist', 'stem', 'plate'] },
    needles: { type: 'slider', label: 'Needles out', min: 0, max: 30, value: 0, step: 1, unit: 'mm', keys: ['KeyZ', 'KeyX'] },
  },
  mjcf: () => {
    const crane = hoist({
      body: `
        <geom class="look" type="box" size=".05 .045 .016" pos="0 0 -.016" material="graphite"/>
        <geom name="plate" class="look" type="box" size=".062 .07 .005" pos="0 0 ${0.005 - PLATE}" material="steel"/>
        ${[-1, 1].map((s) => `<geom class="look" type="box" size=".006 .04 .016" pos="${s * 0.04} 0 -.036" euler="0 ${s * 20} 0" material="iron"/>`).join('')}`,
      sections: '',
    }, { x: X, z: Z, at: HOME, beam: 0.38, posts: [-0.29, 0.29] });
    const strip = (l: typeof LAYERS[number], i: number): string => {
      const next = (i > 0 ? PARTS.includes(i + 1) : false) ? strip(l, i + 1) : '', back = i < 0 && PARTS.includes(i - 1) ? strip(l, i - 1) : '';
      return `<body name="${l.name}_${i}" pos="${i ? Math.sign(i) * PART : 0} 0 0">
        ${i ? `<joint name="${l.name}_${i}" axis="0 1 0" pos="${-Math.sign(i) * PART / 2} 0 0" stiffness="${l.bend}" damping="${l.bend * 0.05 + 0.0004}" armature=".00001" range="-50 50"/>` : '<freejoint/>'}
        <geom name="${l.name}_${i}" type="box" size="${PART / 2} .07 ${l.thick / 2}" mass="${l.kg / PARTS.length}" material="${l.material}" friction=".6 .01 .001" solref=".008 1"/>
        ${i ? next + back : strip(l, 1) + strip(l, -1)}</body>`;
    };
    return bench(`${HAND_SETUP}
      <worldbody>${crane.body}
        ${[['from', FROM, 'wood'], ['to', TO, 'goal']].map(([name, x, material]) => `<geom name="${name}" type="box" size=".108 .08 ${TABLE / 2}" pos="${x} 0 ${TABLE / 2}" material="${material}"/>`).join('')}
        ${LAYERS.map((l, i) => strip(l, 0).replace('pos="0 0 0"', `pos="${FROM} 0 ${PILE[i] + l.thick / 2}"`)).join('')}
      </worldbody>${crane.sections}`, { memory: '8M' });
  },

  start({ sim, controls, viz, hud, tell, sfx }) {
    const crane = new Hoist(sim, HOME, 0.35), hand = sim.body('hand');
    const layers = LAYERS.map((l, i) => ({
      ...l, pile: PILE[i], body: sim.body(`${l.name}_0`), strips: NEEDLES.map(([s]) => sim.body(`${l.name}_${s}`)),
      joints: PARTS.filter((p) => p !== 0).map((p) => sim.joint(`${l.name}_${p}`)),
      hooks: NEEDLES.map(() => v(0, 0, 0)), text: `${l.label}: ${l.thick * 1000} mm thick`, drop: 0, slipped: false, deep: 0, used: 0, load: 0, done: false,
    }));
    const face = viz.face(hand, v(0, -0.032, 0.026), 0.032);
    const pull = hud.gauge({ label: 'Pull on the needles', unit: 'N', min: 0, max: 5, digits: 1, color: 'force' });
    const holds = hud.gauge({ label: 'Needles can hold', unit: 'N', min: 0, max: 5, digits: 1, color: 'goal' });
    const note = viz.label('', 'signal'), zone = viz.zone('box', v(0.104, 0.076, 0.035), v(TO, 0, TABLE + 0.036));
    // Slanted steel needles, two rows that cross. The front ones show through the cloth, so the player sees how deep they are.
    const steel = new MeshStandardMaterial({ color: 0x27304f, metalness: 0.4, roughness: 0.3 });
    const seen = new MeshStandardMaterial({ color: 0x27304f, metalness: 0.4, roughness: 0.3, transparent: true, depthTest: false });
    const pins = [-1, 1].flatMap((s) => [-0.072, -0.03, 0.03].map((y) => {
      const mesh = viz.add(new Mesh(new CylinderGeometry(0.002, 0.0005, 1, 8).rotateX(Math.PI / 2).rotateX(Math.PI).translate(0, 0, -0.5), y < -0.05 ? seen : steel));
      mesh.renderOrder = 7;
      mesh.rotation.y = s * 0.6;
      return { mesh, x: s * 0.03, y };
    }));
    const from = v(0, 0, 0), to = v(0, 0, 0), force = v(0, 0, 0), speed = v(0, 0, 0), arm = v(0, 0, 0), turn = v(0, 0, 0), flat = hand.quat.clone().identity();
    let out = 0, count = 0, lost = 0, sad = 0, spoiled = false, short = false, missed = false, reached = false, strength = 0, load = 0;
    /** The next layers go back on the pile, flat. */
    const restack = (): void => {
      for (const l of layers) {
        if (l.done) continue;
        l.body.place(to.set(FROM, 0, l.pile + l.thick / 2 + 0.0005), flat);
        for (const j of l.joints) { j.pos = 0; j.vel = 0; }
      }
      viz.puff(to.set(FROM, 0, TABLE + 0.05), undefined, { count: 8 });
      sfx('pop');
    };
    const slip = (l: typeof layers[number]): void => {
      l.deep = 0;
      l.slipped = true; // until the needles leave the cloth
      viz.pop('Slipped off', l.body.pos, 'danger');
      sfx('whoosh', 0.6);
      sad = 1.5;
      if (count < 3 && !spoiled) tell(controls.needles.value / 1000 < out - 0.0005 ? 'Needles in too early: lay it on the green table first.' : `The needles were not deep enough to carry it.${count > 0 ? ' One layer comes back.' : ''}`);
      short = true;
    };
    return {
      count: () => count,
      step(dt) {
        const goal = controls.hand.value, want = controls.needles.value / 1000;
        out += Math.max(-0.05 * dt, Math.min(0.05 * dt, want - out));
        // The plate has a feeler: it stops on the cloth, or when the layer it carries lies on something.
        let top = TABLE, carried = 0, held = 0;
        for (const l of layers) {
          if (l.deep > 0) { carried = Math.max(carried, hand.pos.z - PLATE - l.body.pos.z + l.thick / 2); held++; }
          else if (Math.abs(l.body.pos.x - hand.pos.x) < 0.12) top = Math.max(top, l.body.pos.z + l.thick / 2);
        }
        const over = Math.abs(Math.abs(hand.pos.x) - TO) < 0.12 ? top : TABLE + 0.03;
        // A few millimetres too high is as good as on the cloth: the needles then go in as deep as the slider says.
        const lowest = over + carried + PLATE + 0.0005;
        crane.to(goal.x, goal.z < lowest + 0.008 ? lowest : goal.z, dt);
        const bottom = hand.pos.z - PLATE, tip = bottom - out, near = bottom - top - carried < 0.004;
        strength = load = 0;
        for (const l of layers) {
          const above = l.body.pos.z + l.thick / 2, inside = Math.min(l.thick, Math.min(above, bottom) - tip);
          if (!near || out < 0.0005) l.slipped = false;
          if (!l.done && l.deep === 0 && !l.slipped && near && inside > 0.0005 && out > 0.0005 && Math.abs(l.body.pos.x - hand.pos.x) < 0.045) {
            // In it goes: each needle now sits at this point of its strip.
            for (let i = 0; i < NEEDLES.length; i++) {
              from.set(hand.pos.x + NEEDLES[i][0] * PART, NEEDLES[i][1], l.strips[i].pos.z);
              l.hooks[i].copy(from).sub(l.strips[i].pos);
              l.hooks[i].applyQuaternion(l.strips[i].quat.invert());
            }
            l.deep = inside;
            l.load = 0;
            l.drop = hand.pos.z - l.body.pos.z;
            sfx('tap', 0.5);
          }
          if (l.deep === 0) continue;
          l.deep = near ? inside : Math.min(l.deep, out);
          if (!near && hand.pos.x < 0) l.used = l.deep;
          if (out < 0.0005 || l.deep <= 0) { l.deep = 0; continue; }
          let sum = 0;
          for (let i = 0; i < NEEDLES.length; i++) {
            const strip = l.strips[i];
            to.copy(l.hooks[i]).applyQuaternion(strip.quat).add(strip.pos);
            from.set(hand.pos.x + NEEDLES[i][0] * PART, NEEDLES[i][1], hand.pos.z - l.drop);
            arm.copy(to).sub(strip.pos);
            speed.copy(hand.vel).sub(strip.vel).sub(turn.copy(strip.spin).cross(arm)); // of the cloth at the needle
            force.copy(from).sub(to).multiplyScalar(SPRING).addScaledVector(speed, DRAG);
            strip.push(force, to);
            sum += force.z;
          }
          l.load += (Math.max(0, sum) - l.load) * Math.min(1, 25 * dt);
          const can = l.deep * 1000 * l.grip;
          strength += can;
          load += l.load;
          if (!near && l.load > can) slip(l);
        }
        sad -= dt;
        if (count === 3) return;
        // Needles out in plain air, and up again.
        if (out < 0.0005 || near || held > 0) missed = false;
        if (out < 0.0005) reached = false;
        else if (near) reached = true;
        else if (!reached && Math.abs(hand.pos.x - FROM) < 0.06 && bottom - top < 0.04) missed = true;
        if (missed && bottom - top > 0.06) { missed = false; tell('The needles never reached it. Lower the plate onto the pile first.'); }
        const through = count === 2 && held > 0 && out > layers[2].thick + 0.002; // nothing below the last layer but the table
        if ((held > 1 || through) && bottom - top - carried > 0.004 && !spoiled) {
          spoiled = true; // even if it slips off later, it was pulled out of place
          sad = 2;
          sfx('thud', 0.6);
          viz.pop(through ? 'Scratched!' : 'Two layers!', to.copy(hand.pos), 'danger');
          tell(through ? 'Too deep: the needles went right through, into the table. Pull them in.' : 'Too deep: the needles reached the next layer too. Pull them in.');
        }
        // Laid down or lost? Only when the needles are in again.
        let wrong = 0, laid = -1;
        for (let i = 0; i < layers.length; i++) {
          const l = layers[i], { pos } = l.body;
          if (l.done || l.deep > 0 || l.body.vel.length() > 0.05) continue;
          if (Math.abs(pos.x - FROM) < 0.06 && pos.z > l.pile) continue;
          wrong++;
          if (zone.contains(pos)) laid = i;
        }
        lost = held === 0 && (wrong > 0 || spoiled || short) ? lost + dt : 0;
        if (lost > 0.4) {
          lost = 0;
          if (wrong === 1 && laid === count && !spoiled) {
            layers[laid].done = true;
            count++;
            sfx('ding');
            viz.pop(`${count} of 3`, zone.pos, 'goal');
            if (count < 3) tell(`Next: ${layers[count].label.toLowerCase()}. How thick is it?`);
          } else {
            sad = 2;
            if (spoiled || wrong > 0) tell((spoiled ? 'Not so deep this time.' : 'Off the table. Lay it on the green one.') + (count > 0 ? ' One layer comes back.' : ''));
            if (count > 0) layers[--count].done = false; // one step back, so that guessing gets nowhere
            spoiled = false;
            restack();
          }
          short = false;
        }
        zone.fill = count / 3;
      },
      progress: () => count / 3,
      live(n) {
        const l = layers[Math.min(count, 2)];
        n.g = 1000 * l.grip; // N for every metre
        n.x = l.deep;
        n.F = n.g * n.x;
        n.W = 9.81 * l.kg;
        n.d0 = layers[0].used; n.d1 = layers[1].used; n.d2 = layers[2].used;
      },
      frame() {
        pull.set(load);
        holds.set(strength);
        note.visible = count < 3;
        if (count < 3) {
          const l = layers[count];
          note.text = l.text;
          // Below the table edge while it lies there, so that it never covers the layers.
          note.at(from.set(l.body.pos.x, -0.09, l.body.pos.z > PILE[0] + 0.03 ? l.body.pos.z - 0.05 : 0.014));
        }
        for (const { mesh, x, y } of pins) {
          mesh.visible = out > 0.0005;
          mesh.position.set(hand.pos.x + x, y, hand.pos.z - PLATE);
          mesh.scale.set(1, 1, Math.max(0.0001, out / Math.cos(0.6)));
        }
        face.mood = count === 3 ? 'happy' : sad > 0 ? 'worried' : 'calm';
      },
    };
  },

  *solution(s) {
    const top = [0, 1, 2].map((i) => PILE[i] + LAYERS[i].thick + PLATE);
    s.say('Short needles first: they only scratch the foam.');
    yield s.set('hand', [FROM, 0, top[0]], 0.8);
    yield s.wait(0.2);
    yield s.set('needles', 7, 0.4);
    yield s.wait(0.4);
    yield s.set('hand', [FROM, 0, 0.27], 0.9);
    yield s.set('needles', 0, 0.3);
    for (const [i, [deep, text]] of ([[19, 'Deeper, but not through: 19 of 26 mm.'], [7, 'Fleece is thin. The same depth would take two layers.'], [13, 'Felt is thicker again.']] as const).entries()) {
      s.say(text);
      yield s.set('hand', [FROM, 0, top[i]], 1);
      yield s.wait(0.3);
      yield s.set('needles', deep, 0.5);
      yield s.wait(0.4);
      yield s.set('hand', [FROM, 0, 0.27], 1);
      yield s.set('hand', [TO, 0, 0.27], 1.3);
      yield s.set('hand', [TO, 0, 0.13], 0.9);
      yield s.wait(0.4);
      yield s.set('needles', 0, 0.4);
      yield s.wait(0.5);
      yield s.set('hand', [TO, 0, 0.27], 0.7);
      yield s.set('hand', [FROM, 0, 0.27], 1);
    }
    yield s.wait(0.5);
  },
});
