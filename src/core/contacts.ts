import { Vector3 } from 'three';
import type { MainModule } from './mujoco.ts';
import type { Sim } from './sim.ts';

export interface Contact {
  readonly geom1: number;
  readonly geom2: number;
  readonly pos: Vector3;
  /** Unit vector from geom1 towards geom2. */
  readonly normal: Vector3;
  /** World force that geom1 puts on geom2, friction included. */
  readonly force: Vector3;
  readonly normalForce: number;
  readonly frictionForce: number;
}

type DoubleBuffer = InstanceType<MainModule['DoubleBuffer']>;
interface Layout { stride: number; pos: number; frame: number; geom: number }
let layout: Layout | undefined;

/** Asks MuJoCo for the force only when somebody reads it: most contacts are only looked at to see who touches whom. */
class LiveContact implements Contact {
  geom1 = -1;
  geom2 = -1;
  readonly pos = new Vector3();
  readonly normal = new Vector3();
  /** The forces below are of an earlier step. */
  stale = true;
  readonly world = new Vector3();
  along = 0;
  across = 0;
  private readonly reader: ContactReader;
  private readonly index: number;
  constructor(reader: ContactReader, index: number) {
    this.reader = reader;
    this.index = index;
  }
  get force(): Vector3 { return this.fresh().world; }
  get normalForce(): number { return this.fresh().along; }
  get frictionForce(): number { return this.fresh().across; }
  private fresh(): this {
    if (this.stale) this.reader.readForce(this, this.index);
    return this;
  }
}

/**
 * Reads contacts straight from MuJoCo's arena. The official `data.contact` copies every contact into
 * new objects that must be deleted one by one, which is too much garbage at 500 steps a second.
 * The struct layout is measured once from the official API instead of being hard-coded, and
 * tests/sim.test.ts compares both ways of reading.
 */
export class ContactReader {
  stale = true;
  private readonly sim: Sim;
  private readonly wrench: DoubleBuffer;
  private readonly pool: LiveContact[] = [];
  private readonly active: Contact[] = [];
  private f64: Float64Array = new Float64Array(0);
  private i32: Int32Array = new Int32Array(0);
  private force: Float64Array = new Float64Array(0);

  constructor(sim: Sim, wrench: DoubleBuffer) {
    this.sim = sim;
    this.wrench = wrench;
  }

  read(): readonly Contact[] {
    if (!this.stale) return this.active;
    this.stale = false;
    const { sim, active, pool } = this;
    const n = sim.rawData.ncon;
    // Setting the length to 0 would drop the array's storage, and refilling it would allocate on every step.
    if (n === 0) {
      if (active.length > 0) active.length = 0;
      return active;
    }
    const at = (layout ??= measure(sim.mj)), base = sim.data.arena.byteOffset;
    this.findMemory();
    const { f64, i32 } = this;
    for (let i = 0; i < n; i++) {
      const contact = (pool[i] ??= new LiveContact(this, i));
      const start = base + i * at.stride, g = (start + at.geom) >> 2;
      contact.geom1 = i32[g];
      contact.geom2 = i32[g + 1];
      contact.pos.fromArray(f64, (start + at.pos) >> 3);
      contact.normal.fromArray(f64, (start + at.frame) >> 3);
      contact.stale = true;
      active[i] = contact;
    }
    if (active.length > n) active.length = n;
    return active;
  }

  readForce(contact: LiveContact, i: number): void {
    const { sim } = this, { stride, frame } = layout!;
    sim.mj.mj_contactForce(sim.rawModel, sim.rawData, i, this.wrench);
    this.findMemory();
    const { f64, force } = this, f = (sim.data.arena.byteOffset + i * stride + frame) >> 3;
    const fn = force[0], f1 = force[1], f2 = force[2];
    contact.along = fn;
    contact.across = Math.sqrt(f1 * f1 + f2 * f2);
    contact.world.set(
      fn * f64[f] + f1 * f64[f + 3] + f2 * f64[f + 6],
      fn * f64[f + 1] + f1 * f64[f + 4] + f2 * f64[f + 7],
      fn * f64[f + 2] + f1 * f64[f + 5] + f2 * f64[f + 8],
    );
    contact.stale = false;
  }

  /** Arrays go dead (length 0) when WASM memory grows. */
  private findMemory(): void {
    if (this.f64.length > 0) return;
    const memory = this.sim.data.arena.buffer;
    this.f64 = new Float64Array(memory);
    this.i32 = new Int32Array(memory);
    this.force = this.wrench.GetView() as Float64Array;
  }
}

/** Finds where a contact keeps its fields, using a tiny scene with two known contacts. */
function measure(mj: MainModule): Layout {
  const ball = (x: number) => `<body pos="${x} 0 .09"><freejoint/><geom size=".1"/></body>`;
  const model = mj.MjModel.from_xml_string(
    `<mujoco><size memory="100K"/><worldbody><geom type="plane" size="9 9 1"/>${ball(1)}${ball(3)}</worldbody></mujoco>`,
  );
  const data = new mj.MjData(model);
  mj.mj_forward(model, data);
  const contacts = data.contact;
  const first = contacts.get(0)!, second = contacts.get(1)!;
  try {
    // `dist` is the first field and `pos` the next one, so the struct starts 8 bytes before `pos`.
    const start = (first.pos as Float64Array).byteOffset - 8;
    const pos = 8;
    const frame = (first.frame as Float64Array).byteOffset - start;
    const geom = (first.geom as Int32Array).byteOffset - start;
    const arena = data.arena as Uint8Array;
    const f64 = new Float64Array(arena.buffer);
    const x = (at: number) => f64[(arena.byteOffset + at + pos) >> 3];
    for (let stride = Math.ceil((geom + 8) / 8) * 8; stride < 2048; stride += 8) { // doubles inside: a multiple of 8
      if (x(0) === (first.pos as Float64Array)[0] && x(stride) === (second.pos as Float64Array)[0]) return { stride, pos, frame, geom };
    }
    throw new Error('Unknown MuJoCo contact layout: check src/core/contacts.ts against this version');
  } finally {
    first.delete();
    second.delete();
    contacts.delete();
    data.delete();
    model.delete();
  }
}
