import { clear, distance } from './l7b-plan-map.ts';
import type { Box, Spot } from './l7b-plan-map.ts';

/** A probabilistic road map: points where the rover may stand, and the straight links between them. */
export class RoadMap {
  readonly nodes: Spot[] = [];
  readonly links: { readonly a: number; readonly b: number }[] = [];
  /** For each node the group of nodes it is connected to: same number, same group. */
  readonly group: number[] = [];
  private readonly radius: number;
  private readonly reach: number;
  private readonly most: number;

  /** A new point links to at most `most` neighbours within `reach` metres; `radius` is the room the rover needs. */
  constructor({ radius, reach, most }: { radius: number; reach: number; most: number }) {
    this.radius = radius;
    this.reach = reach;
    this.most = most;
  }

  /** Adds a point and its links. Returns false when the rover cannot stand there. */
  add(spot: Spot, walls: readonly Box[]): boolean {
    if (!clear(walls, spot, { x: spot.x + 1e-6, y: spot.y }, this.radius)) return false;
    const near = this.nodes.map((node, i) => ({ i, far: distance(node, spot) })).filter(({ far }) => far < this.reach).sort((p, q) => p.far - q.far);
    const b = this.nodes.push(spot) - 1;
    let made = 0;
    for (const { i } of near) {
      if (made === this.most) break;
      if (!clear(walls, this.nodes[i], spot, this.radius)) continue;
      this.links.push({ a: i, b });
      made++;
    }
    this.regroup();
    return true;
  }

  /** Doors have moved: drops the links that are blocked now. */
  recheck(walls: readonly Box[]): void {
    const { nodes, links } = this;
    const open = links.filter(({ a, b }) => clear(walls, nodes[a], nodes[b], this.radius));
    links.length = 0;
    links.push(...open);
    this.regroup();
  }

  /** The shortest way along the links (Dijkstra), or an empty list. */
  path(from: number, to: number): Spot[] {
    const { nodes, links } = this, cost = nodes.map(() => Infinity), via = nodes.map(() => -1), done = nodes.map(() => false);
    cost[from] = 0;
    for (;;) {
      let next = -1;
      for (let i = 0; i < nodes.length; i++) if (!done[i] && cost[i] < Infinity && (next < 0 || cost[i] < cost[next])) next = i;
      if (next < 0) return [];
      if (next === to) break;
      done[next] = true;
      for (const { a, b } of links) {
        if (a !== next && b !== next) continue;
        const other = a === next ? b : a, price = cost[next] + distance(nodes[a], nodes[b]);
        if (price < cost[other]) [cost[other], via[other]] = [price, next];
      }
    }
    const spots: Spot[] = [];
    for (let i = to; i >= 0; i = via[i]) spots.unshift(nodes[i]);
    return spots;
  }

  private regroup(): void {
    const { group, links, nodes } = this;
    for (let i = 0; i < nodes.length; i++) group[i] = i;
    for (let changed = true; changed;) {
      changed = false;
      for (const { a, b } of links) {
        if (group[a] === group[b]) continue;
        group[a] = group[b] = Math.min(group[a], group[b]);
        changed = true;
      }
    }
  }
}
