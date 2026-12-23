import { BufferAttribute, BufferGeometry, CylinderGeometry, ExtrudeGeometry, Group, Mesh, Path, Shape } from 'three';
import type { MaterialName } from '@kit';
import { paintOf, solid } from '../l3a/l3a-gears-parts.ts';
export { follow, gear, paintOf, solid, worm } from '../l3a/l3a-gears-parts.ts';

/*
 * Drawn insides of the gearboxes in this batch. The physics only knows hinges with exact ratios.
 * As in l3a: everything faces the viewer (its axis is y) and angles count counter-clockwise as the viewer sees them.
 */
export const TAU = 2 * Math.PI, DEG = Math.PI / 180;

/** Corners of one tooth: radius from the pitch line in modules, angle in quarter pitches. */
const TOOTH = [[-1.1, -1.5], [0, -0.95], [0.9, -0.45], [0.9, 0.45], [0, 0.95], [-1.1, 1.5]] as const;

/** A flat plate along y, extruded from a shape drawn in x and z. */
export function plate(shape: Shape, width: number, material: MaterialName): Mesh {
  const geometry = new ExtrudeGeometry(shape, { depth: width, bevelEnabled: false, curveSegments: 40 });
  return solid(geometry.translate(0, 0, -width / 2).rotateX(Math.PI / 2), material);
}

/** A ring with teeth on the inside. A gap between two teeth points right at angle 0. */
export function ringGear(teeth: number, radius: number, outer: number, width: number, material: MaterialName): Mesh {
  const module = (2 * radius) / teeth, shape = new Shape().absarc(0, 0, outer, 0, TAU, false), hole = new Path();
  for (let i = 0; i < teeth; i++) {
    for (const [k, [up, a]] of TOOTH.entries()) {
      const r = radius - up * module, at = ((i + 0.5 + a / 4) / teeth) * TAU;
      if (i + k === 0) hole.moveTo(r * Math.cos(at), r * Math.sin(at));
      else hole.lineTo(r * Math.cos(at), r * Math.sin(at));
    }
  }
  hole.closePath();
  shape.holes.push(hole);
  return plate(shape, width, material);
}

/** The thin toothed cup of a harmonic drive, pressed into an oval by the wave generator inside it. */
export class FlexCup {
  readonly mesh: Mesh;
  /** The oval plug that the motor turns. */
  readonly plug: Mesh;
  private readonly bend: number;
  private readonly radii: Float32Array;
  private readonly angles: Float32Array;

  /** Fits a ring gear with `radius` and `teeth + 2` teeth. */
  constructor(teeth: number, radius: number, width: number) {
    const mean = (radius * teeth) / (teeth + 2), module = (2 * mean) / teeth, n = teeth * TOOTH.length, wall = mean - 3.4 * module;
    this.bend = radius - mean;
    // For every corner: the tooth outline in front and at the back, and the smooth inner edge in front.
    this.radii = new Float32Array(3 * n);
    this.angles = new Float32Array(3 * n);
    const position = new BufferAttribute(new Float32Array(9 * n), 3), normal = new Float32Array(9 * n), index: number[] = [];
    for (let i = 0; i < n; i++) {
      const [up, a] = TOOTH[i % TOOTH.length], angle = ((Math.floor(i / TOOTH.length) + a / 4) / teeth) * TAU;
      for (let k = 0; k < 3; k++) {
        const j = 3 * i + k;
        this.radii[j] = k === 2 ? wall : mean + up * module;
        this.angles[j] = angle;
        position.setY(j, k === 1 ? width / 2 : -width / 2);
        normal[3 * j + 1] = -1;
      }
      const at = 3 * i, next = 3 * ((i + 1) % n);
      index.push(at, at + 2, next, next, at + 2, next + 2, at, next, at + 1, next, next + 1, at + 1);
    }
    const geometry = new BufferGeometry().setAttribute('position', position).setAttribute('normal', new BufferAttribute(normal, 3)).setIndex(index);
    this.mesh = new Mesh(geometry, paintOf('brass'));
    (this.mesh.material as ReturnType<typeof paintOf>).side = 2;
    this.mesh.frustumCulled = false;
    const oval = new Shape(), inner = wall - 0.3 * module;
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * TAU, r = inner + this.bend * Math.cos(2 * a);
      if (i === 0) oval.moveTo(r, 0);
      else oval.lineTo(r * Math.cos(a), r * Math.sin(a));
    }
    oval.closePath();
    this.plug = plate(oval, width, 'graphite');
    for (const side of [-1, 1]) {
      const dot = new Mesh(new CylinderGeometry(0.09 * radius, 0.09 * radius, width * 1.15, 20), paintOf('player'));
      dot.position.x = side * inner * 0.82;
      this.plug.add(dot);
    }
  }

  /** The motor turned the plug by `motor`, and the cup itself turned by `out`. */
  set(motor: number, out: number): void {
    const position = this.mesh.geometry.attributes.position, { radii, angles, bend } = this;
    for (let i = 0; i < radii.length; i++) {
      const a = angles[i] + out, r = radii[i] + bend * Math.cos(2 * (a - motor));
      position.setX(i, r * Math.cos(a));
      position.setZ(i, r * Math.sin(a));
    }
    position.needsUpdate = true;
    this.plug.rotation.y = -motor;
  }
}

/** Parts that move together. */
export function group(...parts: (Mesh | Group)[]): Group {
  const all = new Group();
  all.add(...parts);
  return all;
}

/**
 * The wobbling disk of a cycloidal drive: one lobe less than there are pins.
 * With its centre at `wobble` along angle p, it fits between the pins when it is turned by -p / lobes.
 */
export function cycloidDisk(pins: number, radius: number, pin: number, wobble: number, width: number, holes: number, holeAt: number, hole: number, material: MaterialName): Mesh {
  const shape = new Shape(), n = 40 * pins;
  for (let i = 0; i < n; i++) {
    const t = (i / n) * TAU, lean = Math.atan2(Math.sin((1 - pins) * t), radius / (wobble * pins) - Math.cos((1 - pins) * t));
    const x = radius * Math.cos(t) - pin * Math.cos(t + lean) - wobble * Math.cos(pins * t);
    const y = -radius * Math.sin(t) + pin * Math.sin(t + lean) + wobble * Math.sin(pins * t);
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  for (let i = 0; i < holes; i++) {
    const a = (i / holes) * TAU;
    shape.holes.push(new Path().absarc(holeAt * Math.cos(a), holeAt * Math.sin(a), hole, 0, TAU, true));
  }
  shape.holes.push(new Path().absarc(0, 0, 0.8 * hole, 0, TAU, true));
  return plate(shape, width, material);
}
