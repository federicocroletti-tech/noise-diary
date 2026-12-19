import { roomOutline, signedOutlineArea } from './home-plan.geometry';
import { HomeFloor, HomeOpening, HomeRoom } from './home-plan.model';

const DEFAULT_HEIGHT_CM = 270;
const CUTAWAY_HEIGHT_CM = 75;
// Imported openings may follow the centreline between the two faces of a wall.
const OPENING_TOLERANCE_CM = 15;

export interface RoomEdge {
  vertical: boolean;
  line: number;
  start: number;
  end: number;
  inward: number;
}

export interface WallPanel {
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  vertical: boolean;
  glass: boolean;
}

export function roomCeiling(room: HomeRoom, floor: HomeFloor) {
  if (room.kind === 'balcony') {
    return null;
  }
  const height = room.ceilingHeightCm ?? floor.ceilingHeightCm;
  return { height: height ?? DEFAULT_HEIGHT_CM, estimated: height === undefined };
}

export function roomEdges(room: HomeRoom): RoomEdge[] {
  const outline = roomOutline(room);
  const winding = Math.sign(signedOutlineArea(outline));
  return outline.map((a, index) => {
    const b = outline[(index + 1) % outline.length];
    if (a.x === b.x) {
      return {
        vertical: true,
        line: room.x + a.x * room.width,
        start: room.y + Math.min(a.y, b.y) * room.height,
        end: room.y + Math.max(a.y, b.y) * room.height,
        inward: -Math.sign(b.y - a.y) * winding,
      };
    }
    return {
      vertical: false,
      line: room.y + a.y * room.height,
      start: room.x + Math.min(a.x, b.x) * room.width,
      end: room.x + Math.max(a.x, b.x) * room.width,
      inward: Math.sign(b.x - a.x) * winding,
    };
  });
}

export function openingOnEdge(
  edge: RoomEdge,
  opening: HomeOpening,
  tolerance = OPENING_TOLERANCE_CM,
) {
  const [u1, u2, v1, v2] = edge.vertical
    ? [opening.y1, opening.y2, opening.x1, opening.x2]
    : [opening.x1, opening.x2, opening.y1, opening.y2];
  const from = Math.max(edge.start, Math.min(u1, u2));
  const to = Math.min(edge.end, Math.max(u1, u2));
  const distance = Math.abs(v1 - edge.line);
  return v1 === v2 && distance <= tolerance && to > from ? { from, to, distance, opening } : null;
}

export function roomWalls(
  room: HomeRoom,
  floor: HomeFloor,
  height: number,
  fullWalls: boolean,
): WallPanel[] {
  const top = fullWalls ? height : Math.min(height, CUTAWAY_HEIGHT_CM);
  const result: WallPanel[] = [];
  for (const edge of roomEdges(room)) {
    const { vertical, line, start, end, inward } = edge;
    const openings = floor.openings.flatMap((opening) => {
      const match = openingOnEdge(edge, opening);
      return match ? [match] : [];
    });
    const stops = [
      ...new Set([start, end, ...openings.flatMap(({ from, to }) => [from, to])]),
    ].sort((a, b) => a - b);
    const place = line + inward * 0.15;
    for (let index = 1; index < stops.length; index += 1) {
      const from = stops[index - 1];
      const to = stops[index];
      const add = (bottom: number, upper: number, glass = false) => {
        if (upper > bottom) {
          result.push({
            x: (vertical ? place : from) - room.x,
            y: (vertical ? from : place) - room.y,
            z: bottom,
            width: to - from,
            height: upper - bottom,
            vertical,
            glass,
          });
        }
      };
      const opening = openings.find((item) => item.from <= from && item.to >= to)?.opening;
      if (opening) {
        const [bottom, upper] = openingBand(opening, height);
        add(0, Math.min(top, bottom));
        add(Math.min(top, upper), top);
        if (opening.kind === 'window') {
          add(bottom, Math.min(upper, top), true);
        }
      } else {
        add(0, top);
      }
    }
  }
  return result;
}

export function openingBand(opening: HomeOpening, ceiling: number): [number, number] {
  if (opening.kind !== 'window') {
    return [0, Math.min(opening.heightCm ?? (opening.kind === 'door' ? 210 : ceiling), ceiling)];
  }
  const sill = Math.min(90, ceiling * 0.45);
  return [sill, Math.min(sill + (opening.heightCm ?? 125), ceiling * 0.9)];
}
