import { clamp, elbow, head, limb, TAU } from '@lesson';
import type { Mood, P, Paint, Pen } from '@lesson';

/*
 * Cut-open gearboxes for the lessons of the five joint drives. The teeth mesh for real: every part stands where
 * its neighbours push it. Angles are in radians, counter-clockwise. `module` is the size of a tooth, and a gear has
 * its pitch circle at `teeth * module / 2`.
 */

export const polar = (r: number, a: number, x = 0, y = 0): [number, number] => [x + r * Math.cos(a), y + r * Math.sin(a)];

/** Half the width of a tooth in pitches at the pitch line, and how much it narrows for each module outwards. */
const HALF = 0.211, LEAN = 0.09;
interface Teeth { tip?: number; root?: number; slim?: number; /** The number of a tooth that has broken off. */ broken?: number }

/** The outline of a wheel with teeth. With `inside`, of the hole in a ring with teeth: a gap points along `turn`. */
function outline(teeth: number, module: number, turn: number, { tip = 0.9, root = 1.1, slim = 1, broken }: Teeth, inside = false): P[] {
  const points: P[] = [], step = TAU / teeth, r = (teeth * module) / 2, half = (out: number) => (HALF - LEAN * out) * slim;
  const corners = inside
    ? [[-half(-root), root], [-half(tip), -tip], [half(tip), -tip], [half(-root), root]]
    : [[-half(-root), -root], [-half(tip), tip], [half(tip), tip], [half(-root), -root]];
  for (let i = 0; i < teeth; i++) for (const [part, out] of corners) points.push(polar(r + (i === broken ? -root : out) * module, turn + (i + (inside ? 0.5 : 0) + part) * step));
  return points;
}

/** A gear wheel; `slim` below 1 gives thin teeth, which leave play. A tooth points along `turn`. */
export function cog(p: Pen, x: number, y: number, teeth: number, module: number, turn: number, { fill = 'brass', mark = true, ...shape }: Teeth & { fill?: Paint; mark?: boolean } = {}): void {
  const r = (teeth * module) / 2;
  p.at(x, y, {}, () => {
    p.shape(outline(teeth, module, turn, shape), { fill });
    if (mark) p.disc(...polar(r * 0.55, turn), Math.max(0.09, r * 0.09), { fill: 'white', thick: 0 });
    p.disc(0, 0, Math.min(0.3, r * 0.3), { fill: 'graphite', thick: 0.03 });
  });
}

/** A ring with teeth on the inside, dark where it is hollow. */
export function ring(p: Pen, x: number, y: number, teeth: number, module: number, turn = 0, { fill = 'steel', rim = 0.5, ...shape }: Teeth & { fill?: Paint; rim?: number } = {}): void {
  p.disc(x, y, (teeth * module) / 2 + rim, { fill });
  p.at(x, y, {}, () => p.shape(outline(teeth, module, turn, shape, true), { fill: 'graphite', thick: 0 }));
}

// Harmonic drive

/** As in the game: teeth of the ring and of the cup. Short teeth, so that the round cup fits in without touching. */
export const RING = 42, CUP = 40;
const SHORT = { tip: 0.45, root: 0.6 };

interface Wave { motor: number; cup: number; /** 0: the cup is still round, 1: pressed into an oval. */ bend?: number; /** 0: the plug is not there yet. */ plug?: number }
/** Where a point of the cup sits: `angle` along the cup before it was bent, `out` modules above its pitch line. */
export function onCup(module: number, { motor, cup, bend = 1 }: Wave, angle: number, out = 0): [number, number] {
  // The wall keeps its length: what bulges out at the ends of the oval is pulled in from the sides.
  const a = angle + cup, wave = 2 * (a - motor);
  return polar((CUP / 2 + out + bend * Math.cos(wave)) * module, a - (bend * Math.sin(wave)) / CUP);
}
/** How far the cup has turned when the motor has turned the plug by `motor`: two teeth back for a whole round. */
export const cupAfter = (motor: number) => (-motor * (RING - CUP)) / CUP;

export function waveDrive(p: Pen, x: number, y: number, module: number, wave: Wave): void {
  const { motor, bend = 1, plug = 1 } = wave, step = TAU / CUP;
  ring(p, x, y, RING, module, 0, { rim: module * 2.6, ...SHORT });
  p.at(x, y, {}, () => {
    const teeth: P[] = [], wall: P[] = [];
    for (let i = 0; i < CUP; i++) {
      for (const [part, out] of [[-0.26, -SHORT.root], [-0.17, SHORT.tip], [0.17, SHORT.tip], [0.26, -SHORT.root]]) teeth.push(onCup(module, wave, (i + part) * step, out));
      for (const k of [0, 0.5]) wall.push(onCup(module, wave, (i + k) * step, -2.1));
    }
    p.shape(teeth, { fill: 'brass', thick: 0.06 });
    p.shape(wall, { fill: 'graphite', thick: 0 });
    p.fade(plug, () => oval(p, module, motor, bend));
  });
}
/** The oval plug on the shaft of the motor, around 0, 0. */
function oval(p: Pen, module: number, motor: number, bend: number): void {
  const edge = Array.from({ length: 60 }, (_, i): P => {
    const a = (i / 60) * TAU;
    return polar((CUP / 2 - 2.5 + bend * Math.cos(2 * (a - motor))) * module, a);
  });
  p.shape(edge, { fill: 'mint', thick: 0.05 });
  p.disc(0, 0, module * 3, { fill: 'graphite', thick: 0.03 });
  for (const side of [0, 1]) p.disc(...polar(module * 15, motor + side * Math.PI), module * 1.7, { fill: side ? 'iron' : 'player', thick: 0.04 });
}

// Planetary gearbox

export interface Planets { sun: number; ring: number; module: number; /** Angles of the sun and of the arm that carries the planets. */ at: number; carrier: number; fill?: Paint; arm?: Paint }
/** Sun, three planets and ring. The ring turns as the other two make it turn. */
export function planetary(p: Pen, x: number, y: number, { sun, ring: outer, module, at, carrier, fill = 'steel', arm = 'sky' }: Planets): { ring: number; hubs: P[] } {
  const planet = (outer - sun) / 2, away = ((sun + planet) / 2) * module, half = planet % 2 ? 0 : Math.PI / planet;
  // Both turn against each other where they touch, and a tooth meets a gap.
  const own = (orbit: number) => -((at - orbit) * sun) / planet + orbit + Math.PI + half;
  const turned = carrier + ((own(carrier) - carrier) * planet) / outer;
  ring(p, x, y, outer, module, turned, { fill, rim: module * 2.8 });
  p.disc(...polar((outer / 2 + 2) * module, turned % TAU, x, y), module * 0.7, { fill: 'white', thick: 0 });
  const hubs = [0, 1, 2].map((i) => polar(away, carrier + (i * TAU) / 3, x, y));
  hubs.forEach((hub, i) => cog(p, ...hub, planet, module, own(carrier + (i * TAU) / 3), { mark: false }));
  for (const hub of hubs) p.bar([x, y], hub, module * 2.6, { fill: arm, thick: 0.05 });
  for (const hub of hubs) p.disc(...hub, module * 0.9, { fill: 'graphite', thick: 0.02 });
  cog(p, x, y, sun, module, at, { fill: 'player' });
  return { ring: turned, hubs };
}

// Cycloidal drive

/** As in the game: pins of the ring, lobes of the disc. */
export const PINS = 12, LOBES = PINS - 1;
export const OFF = 0.058; // how far the cam pushes the disc off the middle, as a share of the radius of the ring
const PIN = 0.104, HOLES = 6, HOLE_AT = 0.55, POST = 0.085; // shares of the radius of the ring
const DISC: P[] = Array.from({ length: 40 * PINS }, (_, i) => {
  const t = (i / (40 * PINS)) * TAU, lean = Math.atan2(Math.sin(LOBES * -t), 1 / (OFF * PINS) - Math.cos(LOBES * t));
  return [Math.cos(t) - PIN * Math.cos(t + lean) - OFF * Math.cos(PINS * t), -Math.sin(t) + PIN * Math.sin(t + lean) + OFF * Math.sin(PINS * t)];
});
export interface Cycloid { cam: number; /** Colour of a pin, by its number. */ pin?(i: number): Paint; out?: boolean; mark?: boolean; /** A second disc behind the first, on the other side of the shaft. */ twin?: boolean }
/** How far the disc has turned after the cam has turned by `cam`: one lobe back for a whole round. */
export const discAfter = (cam: number) => -cam / LOBES;
/** How much of a twist (counter-clockwise on the disc) each pin carries. Pins only push, so half of them have nothing to do. */
export const pinShare = (i: number, cam: number) => clamp(Math.sin((i / PINS) * TAU - cam)) ** 2 / (PINS / 4);

/** Ring of pins, wobbling disc, cam in the middle. With `out`, also the six posts that take the turning out. */
export function cycloid(p: Pen, x: number, y: number, r: number, { cam, pin = () => 'steel', out = true, mark = true, twin = false }: Cycloid): void {
  const turn = discAfter(cam);
  p.at(x, y, { scale: r }, () => {
    p.disc(0, 0, 1.2, { fill: 'iron', thick: 0.03 });
    p.disc(0, 0, 1.06, { fill: 'graphite', thick: 0 });
    if (twin) p.at(...polar(OFF, cam + Math.PI), { turn: turn - Math.PI / LOBES }, () => p.shape(DISC, { fill: 'stone', thick: 0 }));
    p.at(...polar(OFF, cam), { turn }, () => {
      p.shape(DISC, { fill: 'brass', thick: 0.02 });
      if (mark) p.disc(...polar(0.8, 0), 0.055, { fill: 'goal', thick: 0 });
      if (out) for (let i = 0; i < HOLES; i++) p.disc(...polar(HOLE_AT, (i / HOLES) * TAU), POST + OFF, { fill: 'graphite', thick: 0 });
      p.disc(0, 0, 0.27, { fill: 'graphite', thick: 0 });
    });
    if (out) for (let i = 0; i < HOLES; i++) p.disc(...polar(HOLE_AT, (i / HOLES) * TAU + turn), POST, { fill: 'sky', thick: 0.02 });
    // The cam: a round disc whose middle is not the middle of the shaft.
    p.disc(...polar(OFF, cam), 0.25, { fill: 'player', thick: 0.02 });
    p.disc(0, 0, 0.1, { fill: 'graphite', thick: 0.01 });
    for (let i = 0; i < PINS; i++) p.disc(...polar(1, (i / PINS) * TAU), PIN, { fill: pin(i), thick: 0.02 });
  });
}

// Roller screw

const RIDGE = '#7c869b';
/** A screw that lies along x, from x0 to x1. Its ridges travel to the right, one lead for each turn. */
export function thread(p: Pen, x0: number, x1: number, y: number, r: number, lead: number, turns: number, fill: Paint = 'steel'): void {
  p.box((x0 + x1) / 2, y, x1 - x0, 1.8 * r, { fill, round: 0.06 });
  for (let k = Math.floor(x0 / lead - turns) - 1; k <= Math.ceil(x1 / lead - turns) + 1; k++) {
    const ridge: P[] = [];
    for (let i = -8; i <= 8; i++) {
      const x = (k + turns - i / 32) * lead;
      if (x > x0 + 0.04 && x < x1 - 0.04) ridge.push([x, y + r * Math.sin((i / 16) * Math.PI)]);
    }
    p.line(ridge, RIDGE, { width: Math.min(0.3 * r, 0.42 * lead) });
  }
}

const ROLLERS = 6;
/** How far the rollers have gone around when the screw has turned: they roll between screw and nut, like planets. */
const orbitAfter = (turn: number, screw: number, roller: number) => (turn * screw) / (2 * (screw + roller));

/** The nut of a roller screw, cut open, on a screw that lies along x. Only the rollers in front are seen. */
export function rollerNut(p: Pen, x: number, y: number, length: number, screw: number, roller: number, turn: number): void {
  const away = screw + roller, orbit = orbitAfter(turn, screw, roller), edge = away + roller + 0.1;
  const front = Array.from({ length: ROLLERS }, (_, i) => orbit + (i / ROLLERS) * TAU).filter((a) => Math.sin(a) > -0.3).sort((a, b) => Math.sin(a) - Math.sin(b));
  for (const a of front) thread(p, x - length / 2, x + length / 2, y + away * Math.cos(a), roller, roller * 0.62, -a, 'brass');
  for (const side of [-1, 1]) {
    p.box(x, y + side * edge, length + 0.5, 0.3, { fill: 'iron', round: 0.08 });
    p.box(x + side * (length / 2 + 0.16), y, 0.24, 2 * edge, { fill: 'iron', round: 0.08 });
  }
}
/** The same from the end: screw in the middle, rollers around it, the nut outside. */
export function rollerEnd(p: Pen, x: number, y: number, screw: number, roller: number, turn: number): void {
  const away = screw + roller, orbit = orbitAfter(turn, screw, roller), own = (-orbit * away) / roller;
  p.disc(x, y, away + roller + 0.45, { fill: 'iron' });
  p.disc(x, y, away + roller, { fill: 'graphite', thick: 0 });
  for (let i = 0; i < ROLLERS; i++) {
    const at = polar(away, orbit + (i / ROLLERS) * TAU, x, y);
    p.disc(...at, roller, { fill: 'brass', thick: 0.05 });
    p.disc(...polar(roller * 0.6, own, ...at), roller * 0.2, { fill: 'white', thick: 0 });
  }
  p.disc(x, y, screw, { fill: 'steel', thick: 0.05 });
  p.disc(...polar(screw * 0.65, turn, x, y), screw * 0.17, { fill: 'graphite', thick: 0 });
}

// The humanoid from the side

export interface Leg { link?: number; mood?: Mood; look?: number; size?: number; pack?: boolean }
/** A robot in profile, looking right, on one leg. Returns its knee. */
export function walker(p: Pen, hip: P, ankle: P, { link = 1.7, mood = 'calm', look = 0.6, size = 1, pack = false }: Leg = {}): P {
  const [x, y] = hip, knee = elbow(hip, ankle, link, 1);
  if (pack) p.box(x - 1.15 * size, y + 1.05 * size, 0.8 * size, 1.5 * size, { fill: 'wood', round: 0.16 });
  limb(p, hip, ankle, { link, width: 0.5 * size, bend: 1 });
  p.box(ankle[0] + 0.22 * size, ankle[1] - 0.2 * size, 1.1 * size, 0.34 * size, { fill: 'rubber', round: 0.12 });
  p.box(x, y + 0.95 * size, 1.5 * size, 1.7 * size, { fill: 'shell', round: 0.3 * size });
  p.box(x, y + 1.95 * size, 0.4 * size, 0.3 * size, { fill: 'graphite', round: 0.05 });
  head(p, x, y + 2.6 * size, 1.05 * size, mood, look);
  p.disc(x, y, 0.4 * size, { fill: 'graphite' });
  return knee;
}
