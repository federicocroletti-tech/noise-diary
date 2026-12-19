import {
  HOME_PLAN_FORMAT,
  HOME_PLAN_VERSION,
  HomeArea,
  HomeAreaKind,
  HomeFloor,
  HomePlan,
  HomePoint,
  HomeRect,
  HomeRoom,
  HomeRoomKind,
} from './home-plan.model';

// Geometria e modifica della piantina: usate solo da mappa, dettaglio e selettore (caricati a richiesta).
export const HOME_ROOM_KIND_LABELS: Readonly<Record<HomeRoomKind, string>> = {
  living: 'Soggiorno',
  kitchen: 'Cucina',
  bedroom: 'Camera',
  bathroom: 'Bagno',
  hall: 'Ingresso o corridoio',
  office: 'Studio',
  storage: 'Ripostiglio',
  balcony: 'Balcone o terrazzo',
  cellar: 'Cantina',
  other: 'Altro',
};

export const HOME_AREA_KIND_LABELS: Readonly<Record<HomeAreaKind, string>> = {
  neighbor: 'Unità confinante',
  stairs: 'Scale o pianerottolo',
  common: 'Parti comuni',
  outside: 'Esterno',
};

function contains(rect: HomeRect, x: number, y: number): boolean {
  return x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height;
}

const UNIT_RECTANGLE: readonly HomePoint[] = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];

export function roomOutline(room: HomeRoom): readonly HomePoint[] {
  return room.outline ?? UNIT_RECTANGLE;
}

export function signedOutlineArea(points: readonly HomePoint[]): number {
  return (
    points.reduce((sum, point, index) => {
      const next = points[(index + 1) % points.length];
      return sum + point.x * next.y - point.y * next.x;
    }, 0) / 2
  );
}

function roomArea(room: HomeRoom): number {
  return room.width * room.height * (room.outline ? Math.abs(signedOutlineArea(room.outline)) : 1);
}

export function containsRoom(room: HomeRoom, x: number, y: number): boolean {
  if (!contains(room, x, y)) {
    return false;
  }
  if (!room.outline) {
    return true;
  }
  const px = (x - room.x) / room.width;
  const py = (y - room.y) / room.height;
  let inside = false;
  for (let index = 0; index < room.outline.length; index += 1) {
    const a = room.outline[index];
    const b = room.outline[(index + 1) % room.outline.length];
    if (a.x === b.x && py >= Math.min(a.y, b.y) && py <= Math.max(a.y, b.y)) {
      if (px === a.x) {
        return true;
      }
      if (px < a.x && a.y > py !== b.y > py) {
        inside = !inside;
      }
    } else if (a.y === py && b.y === py && px >= Math.min(a.x, b.x) && px <= Math.max(a.x, b.x)) {
      return true;
    }
  }
  return inside;
}

/** Posizione dell'etichetta dentro il contorno, anche quando il centro del riquadro è un vuoto. */
export function roomLabelAnchor(room: HomeRoom): HomePoint {
  const center = { x: room.x + room.width / 2, y: room.y + room.height / 2 };
  if (!room.outline || containsRoom(room, center.x, center.y)) {
    return center;
  }
  const cuts = room.outline
    .filter(({ y }, index, points) => y > 0.5 !== points[(index + 1) % points.length].y > 0.5)
    .map(({ x }) => x)
    .sort((a, b) => a - b);
  let best = 0;
  for (let index = 2; index < cuts.length; index += 2) {
    if (cuts[index + 1] - cuts[index] > cuts[best + 1] - cuts[best]) {
      best = index;
    }
  }
  return { x: room.x + ((cuts[best] + cuts[best + 1]) / 2) * room.width, y: center.y };
}

/** Stanza che contiene il punto (in centimetri); con stanze sovrapposte vince la più piccola. */
export function roomAt(floor: HomeFloor, x: number, y: number): HomeRoom | null {
  return (
    floor.rooms
      .filter((room) => containsRoom(room, x, y))
      .sort((first, second) => roomArea(first) - roomArea(second))[0] ?? null
  );
}

export function roomAtFraction(floor: HomeFloor, x: number, y: number): HomeRoom | null {
  return roomAt(floor, x * floor.width, y * floor.height);
}

/** Nome leggibile del punto: stanza, altrimenti area di contesto (es. unità confinante), altrimenti piano. */
export function describePoint(floor: HomeFloor, x: number, y: number): string {
  const px = x * floor.width;
  const py = y * floor.height;
  const area = floor.areas
    .filter((item) => contains(item, px, py) && item.label.trim())
    .sort((first, second) => first.width * first.height - second.width * second.height)[0];
  return roomAt(floor, px, py)?.name ?? area?.label ?? floor.label;
}

export function roomAreaSquareMeters(room: HomeRoom): number {
  return Math.round(roomArea(room) / 1000) / 10;
}

export function snapToGrid(value: number, step = 5): number {
  return Math.round(value / step) * step;
}

/** Mantiene il rettangolo dentro il piano con una dimensione minima utilizzabile. */
export function clampRect<T extends HomeRect>(
  rect: T,
  floor: Pick<HomeFloor, 'width' | 'height'>,
): T {
  const width = Math.min(Math.max(20, rect.width), floor.width);
  const height = Math.min(Math.max(20, rect.height), floor.height);
  return {
    ...rect,
    width,
    height,
    x: Math.min(Math.max(0, rect.x), floor.width - width),
    y: Math.min(Math.max(0, rect.y), floor.height - height),
  };
}

export function createId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

export function createRoom(floor: HomeFloor, kind: HomeRoomKind = 'other'): HomeRoom {
  const width = Math.min(300, Math.round(floor.width / 3));
  const height = Math.min(250, Math.round(floor.height / 3));
  return clampRect(
    {
      id: createId('stanza'),
      name: `${HOME_ROOM_KIND_LABELS[kind]} ${floor.rooms.length + 1}`,
      kind,
      x: snapToGrid((floor.width - width) / 2),
      y: snapToGrid((floor.height - height) / 2),
      width,
      height,
    },
    floor,
  );
}

export function createArea(floor: HomeFloor, kind: HomeAreaKind = 'neighbor'): HomeArea {
  return clampRect(
    {
      id: createId('area'),
      label: HOME_AREA_KIND_LABELS[kind],
      kind,
      x: 0,
      y: 0,
      width: Math.min(200, floor.width),
      height: Math.min(200, floor.height),
    },
    floor,
  );
}

export function createFloor(label: string): HomeFloor {
  return {
    id: createId('piano'),
    label: label.trim() || 'Nuovo piano',
    width: 800,
    height: 600,
    rooms: [],
    areas: [],
    openings: [],
  };
}

/** Modello di partenza con dati fittizi: va adattato alla propria abitazione. */
export function createStarterPlan(updatedAt = new Date().toISOString()): HomePlan {
  return {
    format: HOME_PLAN_FORMAT,
    version: HOME_PLAN_VERSION,
    name: 'Casa (modello da adattare)',
    updatedAt,
    floors: [
      {
        id: 'appartamento',
        label: 'Appartamento',
        width: 1000,
        height: 900,
        rooms: [
          {
            id: 'soggiorno',
            name: 'Soggiorno',
            kind: 'living',
            x: 40,
            y: 40,
            width: 460,
            height: 360,
          },
          { id: 'cucina', name: 'Cucina', kind: 'kitchen', x: 520, y: 40, width: 300, height: 220 },
          {
            id: 'ingresso',
            name: 'Ingresso',
            kind: 'hall',
            x: 520,
            y: 280,
            width: 300,
            height: 120,
          },
          { id: 'camera', name: 'Camera', kind: 'bedroom', x: 40, y: 420, width: 400, height: 320 },
          { id: 'bagno', name: 'Bagno', kind: 'bathroom', x: 460, y: 420, width: 200, height: 200 },
          {
            id: 'ripostiglio',
            name: 'Ripostiglio',
            kind: 'storage',
            x: 680,
            y: 420,
            width: 140,
            height: 200,
          },
          {
            id: 'balcone',
            name: 'Balcone',
            kind: 'balcony',
            x: 40,
            y: 760,
            width: 400,
            height: 120,
          },
        ],
        areas: [
          { id: 'scale', label: 'Scale', kind: 'stairs', x: 840, y: 280, width: 150, height: 340 },
          {
            id: 'vicini',
            label: 'Unità confinante',
            kind: 'neighbor',
            x: 460,
            y: 640,
            width: 530,
            height: 240,
          },
        ],
        openings: [
          { id: 'porta-ingresso', kind: 'door', x1: 820, y1: 300, x2: 820, y2: 380 },
          { id: 'porta-soggiorno', kind: 'passage', x1: 500, y1: 300, x2: 500, y2: 390 },
          { id: 'porta-cucina', kind: 'door', x1: 560, y1: 260, x2: 640, y2: 260 },
          { id: 'porta-camera', kind: 'door', x1: 120, y1: 410, x2: 200, y2: 410 },
          { id: 'porta-bagno', kind: 'door', x1: 480, y1: 410, x2: 560, y2: 410 },
          { id: 'finestra-soggiorno', kind: 'window', x1: 140, y1: 40, x2: 380, y2: 40 },
          { id: 'finestra-cucina', kind: 'window', x1: 600, y1: 40, x2: 760, y2: 40 },
          { id: 'finestra-camera', kind: 'window', x1: 140, y1: 740, x2: 340, y2: 740 },
        ],
      },
    ],
  };
}
