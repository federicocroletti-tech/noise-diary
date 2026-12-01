import { EventStatus, NoiseEvent, NoiseEventType } from '../domain/noise-event.model';
import { isNightTime, labelFor } from '../domain/noise-labels';

export type SortKey =
  | 'startedAt'
  | 'duration'
  | 'eventType'
  | 'perceivedIntensity'
  | 'room'
  | 'locationLabel'
  | 'suspectedSource'
  | 'audio'
  | 'status';
export type SortDirection = 'asc' | 'desc';

export interface SortState {
  key: SortKey;
  direction: SortDirection;
}

export const DEFAULT_SORT: SortState = { key: 'startedAt', direction: 'desc' };

export type PresenceFilter = 'any' | 'with' | 'without';
export type DayPeriodFilter = 'any' | 'night' | 'day';

export interface EventFilters {
  text: string;
  from: string;
  to: string;
  types: NoiseEventType[];
  statuses: EventStatus[];
  rooms: string[];
  minIntensity: number | null;
  audio: PresenceFilter;
  position: PresenceFilter;
  period: DayPeriodFilter;
}

export const EMPTY_FILTERS: EventFilters = {
  text: '',
  from: '',
  to: '',
  types: [],
  statuses: [],
  rooms: [],
  minIntensity: null,
  audio: 'any',
  position: 'any',
  period: 'any',
};

/** Testo confrontabile senza maiuscole né accenti: “perche” trova “perché”. */
export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('it')
    .trim();
}

function searchableText(event: NoiseEvent): string {
  return normalizeSearchText(
    [
      event.locationLabel,
      event.room,
      event.description,
      event.notes,
      event.suspectedSource,
      event.microphonePosition ?? '',
      event.tags.join(' '),
      labelFor(event.eventType),
      labelFor(event.continuityType),
      labelFor(event.status),
    ].join(' '),
  );
}

export function hasListeningPosition(event: NoiseEvent): boolean {
  return event.listenX !== undefined && event.listenY !== undefined;
}

export function hasAnyPosition(event: NoiseEvent): boolean {
  return hasListeningPosition(event) || (event.planX !== undefined && event.planY !== undefined);
}

function matchesPresence(filter: PresenceFilter, present: boolean): boolean {
  return filter === 'any' || (filter === 'with') === present;
}

export function filterEvents(events: readonly NoiseEvent[], filters: EventFilters): NoiseEvent[] {
  const query = normalizeSearchText(filters.text);
  const terms = query ? query.split(/\s+/) : [];
  const from = filters.from ? new Date(`${filters.from}T00:00:00`).getTime() : -Infinity;
  const to = filters.to ? new Date(`${filters.to}T23:59:59.999`).getTime() : Infinity;
  return events.filter((event) => {
    const startedAt = Date.parse(event.startedAt);
    if (startedAt < from || startedAt > to) {
      return false;
    }
    if (filters.types.length && !filters.types.includes(event.eventType)) {
      return false;
    }
    if (filters.statuses.length && !filters.statuses.includes(event.status)) {
      return false;
    }
    if (filters.rooms.length && !filters.rooms.includes(event.room.trim())) {
      return false;
    }
    if (
      filters.minIntensity !== null &&
      (event.perceivedIntensity === null || event.perceivedIntensity < filters.minIntensity)
    ) {
      return false;
    }
    if (!matchesPresence(filters.audio, event.attachmentIds.length > 0)) {
      return false;
    }
    if (!matchesPresence(filters.position, hasAnyPosition(event))) {
      return false;
    }
    if (filters.period !== 'any' && isNightTime(event.startedAt) !== (filters.period === 'night')) {
      return false;
    }
    if (terms.length) {
      const haystack = searchableText(event);
      return terms.every((term) => haystack.includes(term));
    }
    return true;
  });
}

type SortValue = number | string | null;

function sortValue(event: NoiseEvent, key: SortKey): SortValue {
  switch (key) {
    case 'startedAt':
      return Date.parse(event.startedAt);
    case 'duration':
      return event.duration ?? null;
    case 'eventType':
      return labelFor(event.eventType);
    case 'perceivedIntensity':
      return event.perceivedIntensity;
    case 'room':
      return event.room.trim() || null;
    case 'locationLabel':
      return event.locationLabel.trim() || null;
    case 'suspectedSource': {
      const source = event.suspectedSource.replace(/\s*\(ipotesi\)\s*$/i, '').trim();
      return /^non (specificata|identificata)$/i.test(source) || !source ? null : source;
    }
    case 'audio':
      return event.attachmentIds.length;
    case 'status':
      return labelFor(event.status);
  }
}

const collator = new Intl.Collator('it', { sensitivity: 'base', numeric: true });

function compareValues(first: SortValue, second: SortValue): number {
  if (typeof first === 'number' && typeof second === 'number') {
    return first - second;
  }
  return collator.compare(String(first), String(second));
}

/** Ordinamento stabile: i valori mancanti restano in fondo in entrambe le direzioni. */
export function sortEvents(events: readonly NoiseEvent[], sort: SortState): NoiseEvent[] {
  const direction = sort.direction === 'asc' ? 1 : -1;
  return [...events].sort((first, second) => {
    const firstValue = sortValue(first, sort.key);
    const secondValue = sortValue(second, sort.key);
    if (firstValue === null || secondValue === null) {
      if (firstValue !== secondValue) {
        return firstValue === null ? 1 : -1;
      }
    } else {
      const result = compareValues(firstValue, secondValue) * direction;
      if (result !== 0) {
        return result;
      }
    }
    const byDate = Date.parse(second.startedAt) - Date.parse(first.startedAt);
    return byDate !== 0 ? byDate : first.id.localeCompare(second.id);
  });
}

export function activeFilterCount(filters: EventFilters): number {
  return (
    (filters.from ? 1 : 0) +
    (filters.to ? 1 : 0) +
    filters.types.length +
    filters.statuses.length +
    filters.rooms.length +
    (filters.minIntensity !== null ? 1 : 0) +
    (filters.audio !== 'any' ? 1 : 0) +
    (filters.position !== 'any' ? 1 : 0) +
    (filters.period !== 'any' ? 1 : 0)
  );
}

export function roomOptions(events: readonly NoiseEvent[]): string[] {
  return [...new Set(events.map((event) => event.room.trim()).filter(Boolean))].sort(
    collator.compare,
  );
}

export interface PageSlice<T> {
  items: T[];
  page: number;
  pageCount: number;
  start: number;
  end: number;
  total: number;
}

export function paginate<T>(items: readonly T[], page: number, pageSize: number): PageSlice<T> {
  const total = items.length;
  const size = Math.max(1, Math.floor(pageSize));
  const pageCount = Math.max(1, Math.ceil(total / size));
  const current = Math.min(Math.max(1, Math.floor(page)), pageCount);
  const startIndex = (current - 1) * size;
  const slice = items.slice(startIndex, startIndex + size);
  return {
    items: slice,
    page: current,
    pageCount,
    start: total ? startIndex + 1 : 0,
    end: startIndex + slice.length,
    total,
  };
}

/** Data locale yyyy-mm-dd di N giorni fa, per le scorciatoie del filtro periodo. */
export function localDateDaysAgo(days: number, now = new Date()): string {
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days);
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}
