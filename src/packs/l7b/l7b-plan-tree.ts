import { clear, distance } from './l7b-plan-map.ts';
import type { Box, Spot } from './l7b-plan-map.ts';

export interface TreeNode extends Spot {
  /** Index of the node it hangs on, -1 for the root. */
  via: number;
  /** Metres from the root along the branches. */
  cost: number;
}

/** The tree of RRT and RRT*: every branch is a straight line that the rover can drive. */
export class Tree {
  readonly nodes: TreeNode[] = [];
  private readonly boxes: readonly Box[];
  private readonly radius: number;
  private readonly half: Readonly<Spot>;
  /** Where the last branch wanted to end, also when a wall was in the way. */
  readonly tip = { x: 0, y: 0 };

  /** `half` is half the size of the room; `radius` is the room that the rover needs. */
  constructor(boxes: readonly Box[], half: Readonly<Spot>, radius: number) {
    this.boxes = boxes;
    this.half = half;
    this.radius = radius;
  }

  plant({ x, y }: Readonly<Spot>): void {
    this.nodes.length = 0;
    this.nodes.push({ x, y, via: -1, cost: 0 });
  }

  /** Can the rover drive straight from a to b? */
  free(a: Readonly<Spot>, b: Readonly<Spot>): boolean {
    const { half, radius } = this;
    return Math.abs(b.x) <= half.x - radius && Math.abs(b.y) <= half.y - radius && clear(this.boxes, a, b, radius);
  }

  nearest(to: Readonly<Spot>): number {
    let best = 0;
    for (let i = 1; i < this.nodes.length; i++) if (distance(this.nodes[i], to) < distance(this.nodes[best], to)) best = i;
    return best;
  }

  /** RRT: the nearest node grows a branch of at most `step` metres towards the dart. Returns the new node, or -1. */
  grow(dart: Readonly<Spot>, step: number): number {
    const from = this.nearest(dart), a = this.nodes[from], far = distance(a, dart), share = Math.min(1, step / far);
    if (far < 1e-6) return -1;
    this.tip.x = a.x + (dart.x - a.x) * share;
    this.tip.y = a.y + (dart.y - a.y) * share;
    return this.free(a, this.tip) ? this.add(this.tip, from) : -1;
  }

  add({ x, y }: Readonly<Spot>, via: number): number {
    const a = this.nodes[via];
    return this.nodes.push({ x, y, via, cost: a.cost + Math.hypot(x - a.x, y - a.y) }) - 1;
  }

  /** RRT*, first half: the node within `reach` that gives this spot the shortest way to the root, or -1. */
  bestParent(spot: Readonly<Spot>, reach: number): number {
    let best = -1, least = Infinity;
    for (let i = 0; i < this.nodes.length; i++) {
      const a = this.nodes[i], far = distance(a, spot);
      if (far < 1e-6 || far > reach || a.cost + far >= least || !this.free(a, spot)) continue;
      best = i;
      least = a.cost + far;
    }
    return best;
  }

  /** RRT*, second half: is the way to node `i` shorter through this spot, which is `cost` metres from the root? */
  shorter(i: number, spot: Readonly<Spot>, cost: number, reach: number): boolean {
    const a = this.nodes[i], far = distance(a, spot);
    return far <= reach && cost + far < a.cost - 1e-6 && this.free(spot, a);
  }

  /** Hangs a node on another one, and corrects the cost of everything behind it. */
  rewire(i: number, via: number): void {
    const { nodes } = this;
    nodes[i].via = via;
    nodes[i].cost = nodes[via].cost + distance(nodes[via], nodes[i]);
    for (let k = 0; k < nodes.length; k++) if (nodes[k].via === i) this.rewire(k, i);
  }

  /** From the root to node `i`. */
  path(i: number): TreeNode[] {
    const spots: TreeNode[] = [];
    for (; i >= 0; i = this.nodes[i].via) spots.unshift(this.nodes[i]);
    return spots;
  }
}
