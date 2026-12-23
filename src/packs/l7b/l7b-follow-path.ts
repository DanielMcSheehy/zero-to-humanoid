import { CatmullRomCurve3, Vector3 } from 'three';
import { QOS } from '@kit';
import type { Ros } from '@kit';
import type { Spot } from './l7b-plan-map.ts';

export const SPACING = 0.02; // metres between the points of a line

/** A smooth line through a few spots, as points at equal distances, and where along it a robot is. */
export class Line {
  readonly points: readonly Spot[];
  /** Index of the point nearest to the robot. */
  near = 0;
  /** Metres that the robot is to the left of the line, and the direction of the line there. */
  off = 0;
  heading = 0;

  constructor(through: readonly Readonly<Spot>[]) {
    const curve = new CatmullRomCurve3(through.map(({ x, y }) => new Vector3(x, y, 0)), false, 'centripetal');
    this.points = curve.getSpacedPoints(Math.round(curve.getLength() / SPACING)).map(({ x, y }) => ({ x, y }));
  }

  get end(): number { return this.points.length - 1; }
  /** Metres of line behind the robot. */
  get along(): number { return this.near * SPACING; }

  /** Call with the robot's spot, often. It only looks nearby, so it never jumps to another part of the line. */
  track(x: number, y: number): void {
    const { points, end } = this;
    let best = Infinity;
    for (let i = Math.max(0, this.near - 12), to = Math.min(end, i + 26); i <= to; i++) {
      const d = Math.hypot(points[i].x - x, points[i].y - y);
      if (d < best) [best, this.near] = [d, i];
    }
    const a = points[Math.max(0, this.near - 1)], b = points[Math.min(end, this.near + 1)], here = points[this.near];
    this.heading = Math.atan2(b.y - a.y, b.x - a.x);
    this.off = Math.cos(this.heading) * (y - here.y) - Math.sin(this.heading) * (x - here.x);
  }

  /** The same line, moved sideways by some metres. */
  beside(metres: number): Spot[] {
    const { points, end } = this;
    return points.map(({ x, y }, i) => {
      const a = points[Math.max(0, i - 1)], b = points[Math.min(end, i + 1)], length = Math.hypot(b.x - a.x, b.y - a.y);
      return { x: x - ((b.y - a.y) / length) * metres, y: y + ((b.x - a.x) / length) * metres };
    });
  }
}

/** Node /planner_server: returns a function that sends a line on /plan. */
export function servePlan(ros: Ros): (line: Line) => void {
  const node = ros.node('/planner_server'), topic = node.publisher('/plan', 'nav_msgs/msg/Path', QOS.latched);
  if (ros.topics.has('/map')) node.subscribe('/map', 'nav_msgs/msg/OccupancyGrid', null, QOS.latched);
  topic.msg.header.frame_id = 'map';
  return ({ points }) => {
    topic.msg.poses = points.filter((_, i) => i % 5 === 0).map(({ x, y }) => ({
      header: { stamp: { sec: 0, nanosec: 0 }, frame_id: 'map' },
      pose: { position: { x, y, z: 0 }, orientation: { x: 0, y: 0, z: 0, w: 1 } },
    }));
    topic.publish();
  };
}
