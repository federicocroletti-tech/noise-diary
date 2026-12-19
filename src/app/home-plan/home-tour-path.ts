import {
  openingBand,
  openingOnEdge,
  roomCeiling,
  RoomEdge,
  roomEdges,
} from './home-plan-3d.geometry';
import { containsRoom, roomLabelAnchor } from './home-plan.geometry';
import { HomeFloor, HomeOpening, HomePoint, HomeRoom } from './home-plan.model';

const RADIUS = 17;
const GRID = 16;
const MAX_NODES = 12_000;
const ANGLES = [
  [0, 0],
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [0.707, 0.707],
  [0.707, -0.707],
  [-0.707, 0.707],
  [-0.707, -0.707],
];
const NEIGHBORS = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

export interface TourGate {
  vertical: boolean;
  low: number;
  high: number;
  from: number;
  to: number;
  clearance: number;
  rooms: [HomeRoom, HomeRoom];
}

export interface TourStop {
  room: HomeRoom;
  point: HomePoint;
}

export interface TourLayout {
  floor: HomeFloor;
  gates: TourGate[];
  stops: TourStop[];
  start: { point: HomePoint; yaw: number } | null;
}

function pointOn(vertical: boolean, across: number, along: number): HomePoint {
  return vertical ? { x: across, y: along } : { x: along, y: across };
}

function hits(
  opening: HomeOpening,
  boundaries: { room: HomeRoom; edge: RoomEdge }[],
  floor: HomeFloor,
) {
  return boundaries.flatMap(({ room, edge }) => {
    // The terrace can start beyond the thickness of the façade.
    const hit = openingOnEdge(edge, opening, room.kind === 'balcony' ? 60 : undefined);
    return hit
      ? [
          {
            ...hit,
            room,
            edge,
            height: openingBand(opening, roomCeiling(room, floor)?.height ?? 270)[1],
          },
        ]
      : [];
  });
}

function distance(a: HomePoint, b: HomePoint): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function tourBearing(from: HomePoint, to: HomePoint): number {
  return Math.atan2(to.x - from.x, to.y - from.y);
}

export function buildTour(floor: HomeFloor): TourLayout {
  const boundaries = floor.rooms.flatMap((room) => roomEdges(room).map((edge) => ({ room, edge })));
  const gates: TourGate[] = [];
  let entry: TourLayout['start'] = null;
  for (const opening of floor.openings) {
    if (opening.kind === 'window') {
      continue;
    }
    const contacts = hits(opening, boundaries, floor).filter(({ height }) => height >= 175);
    let best: { gate: TourGate; score: number } | null = null;
    for (const a of contacts) {
      for (const b of contacts) {
        const from = Math.max(a.from, b.from);
        const to = Math.min(a.to, b.to);
        if (
          a.room === b.room ||
          a.edge.inward !== -1 ||
          b.edge.inward !== 1 ||
          a.edge.line > b.edge.line ||
          to - from < RADIUS * 2 + 8
        ) {
          continue;
        }
        const score = a.distance + b.distance;
        if (!best || score < best.score) {
          best = {
            score,
            gate: {
              vertical: a.edge.vertical,
              low: a.edge.line,
              high: b.edge.line,
              from,
              to,
              clearance: Math.min(a.height, b.height),
              rooms: [a.room, b.room],
            },
          };
        }
      }
    }
    if (best) {
      gates.push(best.gate);
    } else if (opening.entry && !entry) {
      for (const { edge, room, from, to } of contacts.sort((a, b) => a.distance - b.distance)) {
        const along = (from + to) / 2;
        const point = pointOn(edge.vertical, edge.line + edge.inward * 30, along);
        if (insideRoom(room, footprint(point))) {
          entry = { point, yaw: tourBearing(pointOn(edge.vertical, edge.line, along), point) };
          break;
        }
      }
    }
  }
  const stops = floor.rooms.flatMap((room) => {
    const anchor = roomLabelAnchor(room);
    const candidates = [anchor];
    for (let y = 1; y < 5; y += 1) {
      for (let x = 1; x < 5; x += 1) {
        candidates.push({ x: room.x + (room.width * x) / 5, y: room.y + (room.height * y) / 5 });
      }
    }
    const point = candidates.find((item) => insideRoom(room, footprint(item)));
    return point ? [{ room, point }] : [];
  });
  const first = stops[0];
  const fallback = first ? { point: first.point, yaw: Math.PI } : null;
  const layout: TourLayout = { floor, gates, stops, start: entry ?? fallback };
  if (entry) {
    const room = stops.find((stop) => containsRoom(stop.room, entry.point.x, entry.point.y));
    if (room && advanceTour(layout, entry.point, room.point) === room.point) {
      entry.yaw = tourBearing(entry.point, room.point);
    }
  }
  return layout;
}

function footprint(point: HomePoint): HomePoint[] {
  return ANGLES.map(([x, y]) => ({ x: point.x + x * RADIUS, y: point.y + y * RADIUS }));
}

function insideRoom(room: HomeRoom, samples: HomePoint[]): boolean {
  return samples.every(({ x, y }) => containsRoom(room, x, y));
}

export function canStand(layout: TourLayout, point: HomePoint): boolean {
  const samples = footprint(point);
  if (layout.floor.rooms.some((room) => insideRoom(room, samples))) {
    return true;
  }
  return layout.gates.some((gate) => {
    const across = gate.vertical ? point.x : point.y;
    const along = gate.vertical ? point.y : point.x;
    if (
      across < gate.low - RADIUS ||
      across > gate.high + RADIUS ||
      along - RADIUS < gate.from ||
      along + RADIUS > gate.to
    ) {
      return false;
    }
    return samples.every(({ x, y }) => {
      const v = gate.vertical ? x : y;
      return (
        (v >= gate.low && v <= gate.high) || gate.rooms.some((room) => containsRoom(room, x, y))
      );
    });
  });
}

export function advanceTour(layout: TourLayout, from: HomePoint, to: HomePoint): HomePoint {
  const steps = Math.ceil(distance(from, to) / 6);
  let reachable = from;
  for (let index = 1; index <= steps; index += 1) {
    const progress = index / steps;
    const sample = {
      x: from.x + (to.x - from.x) * progress,
      y: from.y + (to.y - from.y) * progress,
    };
    if (!canStand(layout, sample)) {
      break;
    }
    reachable = index === steps ? to : sample;
  }
  return reachable;
}

/** Searches walkable space, then removes corners that can be traversed directly. */
export function findTourPath(
  layout: TourLayout,
  from: HomePoint,
  to: HomePoint,
): HomePoint[] | null {
  if (distance(from, to) < 0.1 || advanceTour(layout, from, to) === to) {
    return [to];
  }
  type Node = { x: number; y: number; point: HomePoint; parent: Node | null };
  const queue: Node[] = [{ x: 0, y: 0, point: from, parent: null }];
  const seen = new Set(['0,0']);
  for (let index = 0; index < queue.length && index < MAX_NODES; index += 1) {
    const node = queue[index];
    if (distance(node.point, to) <= GRID * 1.5 && advanceTour(layout, node.point, to) === to) {
      const path = [to];
      for (let item: Node | null = node; item; item = item.parent) {
        path.push(item.point);
      }
      path.reverse();
      let start = 0;
      const smooth: HomePoint[] = [];
      while (start < path.length - 1) {
        let next = start + 1;
        while (
          next + 1 < path.length &&
          advanceTour(layout, path[start], path[next + 1]) === path[next + 1]
        ) {
          next += 1;
        }
        smooth.push(path[next]);
        start = next;
      }
      return smooth;
    }
    for (const [dx, dy] of NEIGHBORS) {
      const x = node.x + dx;
      const y = node.y + dy;
      const key = `${x},${y}`;
      if (seen.has(key)) {
        continue;
      }
      const point = { x: from.x + x * GRID, y: from.y + y * GRID };
      if (advanceTour(layout, node.point, point) === point) {
        seen.add(key);
        queue.push({ x, y, point, parent: node });
      }
    }
  }
  return null;
}
