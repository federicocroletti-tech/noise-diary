export const HOME_PLAN_FORMAT = 'noise-diary-home-plan';
export const HOME_PLAN_VERSION = 1;
/** Prefisso dei planId degli episodi che puntano a un piano della piantina vettoriale. */
export const PIANTINA_PLAN_PREFIX = 'piantina:';

export const HOME_ROOM_KINDS = [
  'living',
  'kitchen',
  'bedroom',
  'bathroom',
  'hall',
  'office',
  'storage',
  'balcony',
  'cellar',
  'other',
] as const;
export type HomeRoomKind = (typeof HOME_ROOM_KINDS)[number];

export const HOME_AREA_KINDS = ['neighbor', 'stairs', 'common', 'outside'] as const;
export type HomeAreaKind = (typeof HOME_AREA_KINDS)[number];

export const HOME_OPENING_KINDS = ['door', 'window', 'passage'] as const;
export type HomeOpeningKind = (typeof HOME_OPENING_KINDS)[number];

/** Rettangolo in centimetri, con origine in alto a sinistra del piano. */
export interface HomeRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface HomeRoom extends HomeRect {
  id: string;
  name: string;
  kind: HomeRoomKind;
}

/** Zona di contesto fuori dall'abitazione (vicini, scale, esterno): non è una stanza selezionabile. */
export interface HomeArea extends HomeRect {
  id: string;
  label: string;
  kind: HomeAreaKind;
}

/** Porta, finestra o passaggio aperto, come segmento su una parete. */
export interface HomeOpening {
  id: string;
  kind: HomeOpeningKind;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface HomeFloor {
  id: string;
  label: string;
  /** Chi abita al piano di sopra (cognome sul campanello, interno…): resta nei dati privati del diario. */
  above?: string;
  /** Chi abita al piano di sotto. */
  below?: string;
  width: number;
  height: number;
  rooms: HomeRoom[];
  areas: HomeArea[];
  openings: HomeOpening[];
}

export interface HomePlan {
  format: typeof HOME_PLAN_FORMAT;
  version: typeof HOME_PLAN_VERSION;
  name: string;
  updatedAt: string;
  floors: HomeFloor[];
}

const MAX_SIZE_CM = 100_000;
const MAX_TEXT = 80;
const ID_PATTERN = /^[\w-]{1,60}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isCoordinate(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= MAX_SIZE_CM;
}

function isText(value: unknown, allowEmpty = false): value is string {
  return (
    typeof value === 'string' && value.length <= MAX_TEXT && (allowEmpty || value.trim().length > 0)
  );
}

function isOptionalText(value: unknown): boolean {
  return value === undefined || isText(value, true);
}

function isRect(value: Record<string, unknown>): boolean {
  return (
    isCoordinate(value['x']) &&
    isCoordinate(value['y']) &&
    isCoordinate(value['width']) &&
    isCoordinate(value['height']) &&
    (value['width'] as number) > 0 &&
    (value['height'] as number) > 0
  );
}

function isRoom(value: unknown): value is HomeRoom {
  return (
    isRecord(value) &&
    typeof value['id'] === 'string' &&
    ID_PATTERN.test(value['id']) &&
    isText(value['name']) &&
    HOME_ROOM_KINDS.includes(value['kind'] as HomeRoomKind) &&
    isRect(value)
  );
}

function isArea(value: unknown): value is HomeArea {
  return (
    isRecord(value) &&
    typeof value['id'] === 'string' &&
    ID_PATTERN.test(value['id']) &&
    isText(value['label'], true) &&
    HOME_AREA_KINDS.includes(value['kind'] as HomeAreaKind) &&
    isRect(value)
  );
}

function isOpening(value: unknown): value is HomeOpening {
  return (
    isRecord(value) &&
    typeof value['id'] === 'string' &&
    ID_PATTERN.test(value['id']) &&
    HOME_OPENING_KINDS.includes(value['kind'] as HomeOpeningKind) &&
    isCoordinate(value['x1']) &&
    isCoordinate(value['y1']) &&
    isCoordinate(value['x2']) &&
    isCoordinate(value['y2'])
  );
}

function hasUniqueIds(items: readonly { id: string }[]): boolean {
  return new Set(items.map((item) => item.id)).size === items.length;
}

function isFloor(value: unknown): value is HomeFloor {
  return (
    isRecord(value) &&
    typeof value['id'] === 'string' &&
    ID_PATTERN.test(value['id']) &&
    isText(value['label']) &&
    isOptionalText(value['above']) &&
    isOptionalText(value['below']) &&
    isCoordinate(value['width']) &&
    isCoordinate(value['height']) &&
    (value['width'] as number) > 0 &&
    (value['height'] as number) > 0 &&
    Array.isArray(value['rooms']) &&
    value['rooms'].length <= 300 &&
    value['rooms'].every(isRoom) &&
    hasUniqueIds(value['rooms'] as HomeRoom[]) &&
    Array.isArray(value['areas']) &&
    value['areas'].length <= 300 &&
    value['areas'].every(isArea) &&
    Array.isArray(value['openings']) &&
    value['openings'].length <= 600 &&
    value['openings'].every(isOpening)
  );
}

export function isHomePlan(value: unknown): value is HomePlan {
  return (
    isRecord(value) &&
    value['format'] === HOME_PLAN_FORMAT &&
    value['version'] === HOME_PLAN_VERSION &&
    isText(value['name']) &&
    typeof value['updatedAt'] === 'string' &&
    Array.isArray(value['floors']) &&
    value['floors'].length >= 1 &&
    value['floors'].length <= 20 &&
    value['floors'].every(isFloor) &&
    hasUniqueIds(value['floors'] as HomeFloor[])
  );
}

/** Completa i campi facoltativi di un JSON importato e lo valida; restituisce null se non è valido. */
export function normalizeHomePlan(value: unknown): HomePlan | null {
  if (!isRecord(value) || !Array.isArray(value['floors'])) {
    return null;
  }
  const candidate = {
    ...value,
    updatedAt:
      typeof value['updatedAt'] === 'string' ? value['updatedAt'] : new Date().toISOString(),
    floors: value['floors'].map((floor) =>
      isRecord(floor)
        ? {
            ...floor,
            areas: Array.isArray(floor['areas']) ? floor['areas'] : [],
            openings: Array.isArray(floor['openings']) ? floor['openings'] : [],
          }
        : floor,
    ),
  };
  return isHomePlan(candidate) ? candidate : null;
}

export function parseHomePlan(text: string): HomePlan {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error('Il file non contiene JSON valido.');
  }
  const plan = normalizeHomePlan(value);
  if (!plan) {
    throw new Error(
      'Il file non è una piantina di Diario Rumore valida: controlla formato, piani e stanze.',
    );
  }
  return plan;
}

export function planIdForFloor(floorId: string): string {
  return `${PIANTINA_PLAN_PREFIX}${floorId}`;
}

export function floorIdFromPlanId(planId: string | undefined): string | null {
  return planId?.startsWith(PIANTINA_PLAN_PREFIX)
    ? planId.slice(PIANTINA_PLAN_PREFIX.length)
    : null;
}

export function findFloor(plan: HomePlan | null, planId: string | undefined): HomeFloor | null {
  const floorId = floorIdFromPlanId(planId);
  return (floorId && plan?.floors.find((floor) => floor.id === floorId)) || null;
}
