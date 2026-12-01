import { computed, Injectable, Signal, signal } from '@angular/core';
import { NoiseEvent } from '../domain/noise-event.model';
import {
  activeFilterCount,
  DEFAULT_SORT,
  EMPTY_FILTERS,
  EventFilters,
  filterEvents,
  paginate,
  roomOptions,
  SortKey,
  SortState,
  sortEvents,
} from './event-query';

export type GridColumnId = SortKey;

export interface GridColumn {
  id: GridColumnId;
  label: string;
  /** 1 sempre visibile; 2 e 3 si nascondono automaticamente quando la tabella è stretta. */
  priority: 1 | 2 | 3;
  hideable: boolean;
}

export const GRID_COLUMNS: readonly GridColumn[] = [
  { id: 'startedAt', label: 'Data e ora', priority: 1, hideable: false },
  { id: 'eventType', label: 'Tipo', priority: 1, hideable: false },
  { id: 'perceivedIntensity', label: 'Intensità', priority: 1, hideable: true },
  { id: 'room', label: 'Stanza', priority: 1, hideable: true },
  { id: 'locationLabel', label: 'Luogo', priority: 2, hideable: true },
  { id: 'duration', label: 'Durata', priority: 3, hideable: true },
  { id: 'suspectedSource', label: 'Sorgente (ipotesi)', priority: 3, hideable: true },
  { id: 'audio', label: 'Audio', priority: 2, hideable: true },
  { id: 'status', label: 'Stato', priority: 2, hideable: true },
];

export const PAGE_SIZES = [10, 25, 50, 100] as const;

const DESCENDING_FIRST: ReadonlySet<SortKey> = new Set([
  'startedAt',
  'perceivedIntensity',
  'duration',
  'audio',
]);

const PREFERENCES_KEY = 'noise-diary.grid-preferences.v1';

interface GridPreferences {
  sort: SortState;
  pageSize: number;
  hiddenColumns: GridColumnId[];
}

/** Solo preferenze di visualizzazione: nessun contenuto del diario viene salvato qui. */
function readPreferences(): GridPreferences {
  const fallback: GridPreferences = { sort: DEFAULT_SORT, pageSize: 25, hiddenColumns: [] };
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(PREFERENCES_KEY) ?? 'null');
    if (!parsed || typeof parsed !== 'object') {
      return fallback;
    }
    const value = parsed as Partial<GridPreferences>;
    const columnIds = GRID_COLUMNS.filter((column) => column.hideable).map((column) => column.id);
    return {
      sort:
        value.sort &&
        GRID_COLUMNS.some((column) => column.id === value.sort?.key) &&
        (value.sort.direction === 'asc' || value.sort.direction === 'desc')
          ? { key: value.sort.key, direction: value.sort.direction }
          : fallback.sort,
      pageSize: PAGE_SIZES.includes(value.pageSize as (typeof PAGE_SIZES)[number])
        ? (value.pageSize as number)
        : fallback.pageSize,
      hiddenColumns: Array.isArray(value.hiddenColumns)
        ? value.hiddenColumns.filter((id): id is GridColumnId => columnIds.includes(id))
        : [],
    };
  } catch {
    return fallback;
  }
}

@Injectable()
export class DiaryGridState {
  private readonly source = signal<Signal<readonly NoiseEvent[]>>(signal([]));
  private readonly preferences = readPreferences();

  readonly filters = signal<EventFilters>(EMPTY_FILTERS);
  readonly sort = signal<SortState>(this.preferences.sort);
  readonly page = signal(1);
  readonly pageSize = signal(this.preferences.pageSize);
  readonly hiddenColumns = signal<GridColumnId[]>(this.preferences.hiddenColumns);

  readonly events = computed(() => this.source()());
  readonly filtered = computed(() => filterEvents(this.events(), this.filters()));
  readonly sorted = computed(() => sortEvents(this.filtered(), this.sort()));
  readonly pageSlice = computed(() => paginate(this.sorted(), this.page(), this.pageSize()));
  readonly activeFilters = computed(() => activeFilterCount(this.filters()));
  readonly rooms = computed(() => roomOptions(this.events()));
  readonly visibleColumns = computed(() =>
    GRID_COLUMNS.filter((column) => !this.hiddenColumns().includes(column.id)),
  );

  connect(events: Signal<readonly NoiseEvent[]>): void {
    this.source.set(events);
  }

  updateFilters(patch: Partial<EventFilters>): void {
    this.filters.update((current) => ({ ...current, ...patch }));
    this.page.set(1);
  }

  resetFilters(): void {
    this.filters.update((current) => ({ ...EMPTY_FILTERS, text: current.text }));
    this.page.set(1);
  }

  clearAll(): void {
    this.filters.set(EMPTY_FILTERS);
    this.page.set(1);
  }

  setSort(sort: SortState): void {
    this.sort.set(sort);
    this.page.set(1);
    this.persist();
  }

  toggleSort(key: SortKey): void {
    const current = this.sort();
    this.setSort(
      current.key === key
        ? { key, direction: current.direction === 'asc' ? 'desc' : 'asc' }
        : { key, direction: DESCENDING_FIRST.has(key) ? 'desc' : 'asc' },
    );
  }

  setPageSize(size: number): void {
    if (PAGE_SIZES.includes(size as (typeof PAGE_SIZES)[number])) {
      this.pageSize.set(size);
      this.page.set(1);
      this.persist();
    }
  }

  goToPage(page: number): void {
    this.page.set(Math.min(Math.max(1, page), this.pageSlice().pageCount));
  }

  toggleColumn(id: GridColumnId): void {
    const column = GRID_COLUMNS.find((item) => item.id === id);
    if (!column?.hideable) {
      return;
    }
    this.hiddenColumns.update((hidden) =>
      hidden.includes(id) ? hidden.filter((item) => item !== id) : [...hidden, id],
    );
    this.persist();
  }

  /** Porta in vista la pagina che contiene l'episodio, per esempio dopo un salvataggio. */
  revealEvent(id: string): void {
    const index = this.sorted().findIndex((event) => event.id === id);
    if (index >= 0) {
      this.page.set(Math.floor(index / this.pageSize()) + 1);
    }
  }

  private persist(): void {
    try {
      const preferences: GridPreferences = {
        sort: this.sort(),
        pageSize: this.pageSize(),
        hiddenColumns: this.hiddenColumns(),
      };
      localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences));
    } catch {
      // Preferenze facoltative: se lo storage non è disponibile restano solo in memoria.
    }
  }
}
