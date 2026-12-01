import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { NoiseEvent } from '../../domain/noise-event.model';
import {
  formatDurationSeconds,
  intensityLabel,
  isNightTime,
  labelFor,
  sourceWithoutHypothesis,
  statusTone,
} from '../../domain/noise-labels';
import { Icon } from '../../shared/icon';
import { DiaryGridState, GRID_COLUMNS, GridColumnId, PAGE_SIZES } from '../diary-grid.state';
import {
  DayPeriodFilter,
  EventFilters,
  hasAnyPosition,
  PresenceFilter,
  SortKey,
  SortState,
} from '../event-query';
import { EventGridFilters } from './event-grid-filters';

interface SortOption {
  value: string;
  label: string;
}

interface FilterChip {
  id: string;
  label: string;
  patch: Partial<EventFilters>;
}

const SORT_OPTIONS: readonly SortOption[] = [
  { value: 'startedAt:desc', label: 'Più recenti' },
  { value: 'startedAt:asc', label: 'Meno recenti' },
  { value: 'perceivedIntensity:desc', label: 'Intensità più alta' },
  { value: 'perceivedIntensity:asc', label: 'Intensità più bassa' },
  { value: 'room:asc', label: 'Stanza (A–Z)' },
  { value: 'eventType:asc', label: 'Tipo (A–Z)' },
  { value: 'duration:desc', label: 'Durata più lunga' },
  { value: 'audio:desc', label: 'Con più audio' },
  { value: 'status:asc', label: 'Stato (A–Z)' },
];

const PERIOD_LABELS: Record<Exclude<DayPeriodFilter, 'any'>, string> = {
  night: 'Notte (22–6)',
  day: 'Giorno (6–22)',
};

const PRESENCE_LABELS: Record<
  'audio' | 'position',
  Record<Exclude<PresenceFilter, 'any'>, string>
> = {
  audio: { with: 'Con audio', without: 'Senza audio' },
  position: { with: 'Con posizione', without: 'Senza posizione' },
};

@Component({
  selector: 'app-event-grid',
  imports: [DatePipe, Icon, EventGridFilters],
  templateUrl: './event-grid.html',
  styleUrl: './event-grid.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EventGrid {
  protected readonly state = inject(DiaryGridState);

  readonly selectedId = input<string | null>(null);
  readonly emptyMessage = input('Nessun episodio nel diario.');
  readonly canCreate = input(true);
  readonly showCreate = input(true);

  readonly openEvent = output<string>();
  readonly createFirst = output<void>();

  protected readonly filtersOpen = signal(false);
  protected readonly hideableColumns = GRID_COLUMNS.filter((column) => column.hideable);
  protected readonly pageSizes = PAGE_SIZES;
  protected readonly levels = [1, 2, 3, 4, 5] as const;
  protected readonly labelFor = labelFor;
  protected readonly intensityLabel = intensityLabel;
  protected readonly statusTone = statusTone;
  protected readonly isNightTime = isNightTime;
  protected readonly hasAnyPosition = hasAnyPosition;
  protected readonly formatDuration = formatDurationSeconds;
  protected readonly sourceText = sourceWithoutHypothesis;

  protected readonly sortValue = computed(() => this.toValue(this.state.sort()));
  protected readonly sortOptions = computed<SortOption[]>(() => {
    const current = this.state.sort();
    const value = this.toValue(current);
    if (SORT_OPTIONS.some((option) => option.value === value)) {
      return [...SORT_OPTIONS];
    }
    const column = GRID_COLUMNS.find((item) => item.id === current.key);
    return [
      ...SORT_OPTIONS,
      {
        value,
        label: `${column?.label ?? current.key} (${current.direction === 'asc' ? 'crescente' : 'decrescente'})`,
      },
    ];
  });

  protected readonly searchText = computed(() => this.state.filters().text.trim());

  protected readonly filterChips = computed<FilterChip[]>(() => {
    const filters = this.state.filters();
    const chips: FilterChip[] = [];
    if (filters.from) {
      chips.push({ id: 'from', label: `Dal ${this.formatDay(filters.from)}`, patch: { from: '' } });
    }
    if (filters.to) {
      chips.push({ id: 'to', label: `Al ${this.formatDay(filters.to)}`, patch: { to: '' } });
    }
    if (filters.period !== 'any') {
      chips.push({ id: 'period', label: PERIOD_LABELS[filters.period], patch: { period: 'any' } });
    }
    for (const type of filters.types) {
      chips.push({
        id: `type-${type}`,
        label: labelFor(type),
        patch: { types: filters.types.filter((item) => item !== type) },
      });
    }
    if (filters.minIntensity !== null) {
      chips.push({
        id: 'intensity',
        label: `Intensità ≥ ${filters.minIntensity}`,
        patch: { minIntensity: null },
      });
    }
    for (const status of filters.statuses) {
      chips.push({
        id: `status-${status}`,
        label: labelFor(status),
        patch: { statuses: filters.statuses.filter((item) => item !== status) },
      });
    }
    for (const room of filters.rooms) {
      chips.push({
        id: `room-${room}`,
        label: room,
        patch: { rooms: filters.rooms.filter((item) => item !== room) },
      });
    }
    if (filters.audio !== 'any') {
      chips.push({
        id: 'audio',
        label: PRESENCE_LABELS.audio[filters.audio],
        patch: { audio: 'any' },
      });
    }
    if (filters.position !== 'any') {
      chips.push({
        id: 'position',
        label: PRESENCE_LABELS.position[filters.position],
        patch: { position: 'any' },
      });
    }
    return chips;
  });

  protected isColumnVisible(id: GridColumnId): boolean {
    return !this.state.hiddenColumns().includes(id);
  }

  protected ariaSort(id: GridColumnId): 'ascending' | 'descending' | null {
    const sort = this.state.sort();
    return sort.key === id ? (sort.direction === 'asc' ? 'ascending' : 'descending') : null;
  }

  protected onSortSelect(value: string): void {
    const [key, direction] = value.split(':') as [SortKey, SortState['direction']];
    if (GRID_COLUMNS.some((column) => column.id === key)) {
      this.state.setSort({ key, direction: direction === 'asc' ? 'asc' : 'desc' });
    }
  }

  protected onSearch(value: string): void {
    this.state.updateFilters({ text: value });
  }

  protected removeChip(chip: FilterChip): void {
    this.state.updateFilters(chip.patch);
  }

  protected onRowClick(event: MouseEvent, id: string): void {
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, a, input, select, textarea, label')) {
      return;
    }
    this.openEvent.emit(id);
  }

  protected rowLabel(event: NoiseEvent): string {
    const date = new Date(event.startedAt).toLocaleString('it-IT', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
    const place = event.room.trim() || event.locationLabel.trim();
    return `Apri dettaglio episodio: ${labelFor(event.eventType)}, ${date}${place ? `, ${place}` : ''}`;
  }

  private toValue(sort: SortState): string {
    return `${sort.key}:${sort.direction}`;
  }

  private formatDay(value: string): string {
    const [year, month, day] = value.split('-');
    return `${day}/${month}/${year}`;
  }
}
