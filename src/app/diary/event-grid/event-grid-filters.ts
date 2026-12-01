import { ChangeDetectionStrategy, Component, computed, inject, output } from '@angular/core';
import { EventStatus, NoiseEventType } from '../../domain/noise-event.model';
import { EVENT_TYPE_OPTIONS, labelFor, STATUS_OPTIONS } from '../../domain/noise-labels';
import { DiaryGridState } from '../diary-grid.state';
import { localDateDaysAgo } from '../event-query';

@Component({
  selector: 'app-event-grid-filters',
  templateUrl: './event-grid-filters.html',
  styleUrl: './event-grid-filters.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EventGridFilters {
  protected readonly state = inject(DiaryGridState);

  readonly done = output<void>();

  protected readonly typeOptions = EVENT_TYPE_OPTIONS;
  protected readonly statusOptions = STATUS_OPTIONS;
  protected readonly levels = [1, 2, 3, 4, 5] as const;
  protected readonly labelFor = labelFor;

  protected readonly invalidRange = computed(() => {
    const { from, to } = this.state.filters();
    return !!from && !!to && from > to;
  });

  protected toggleType(type: NoiseEventType): void {
    const types = this.state.filters().types;
    this.state.updateFilters({
      types: types.includes(type) ? types.filter((item) => item !== type) : [...types, type],
    });
  }

  protected toggleStatus(status: EventStatus): void {
    const statuses = this.state.filters().statuses;
    this.state.updateFilters({
      statuses: statuses.includes(status)
        ? statuses.filter((item) => item !== status)
        : [...statuses, status],
    });
  }

  protected toggleRoom(room: string): void {
    const rooms = this.state.filters().rooms;
    this.state.updateFilters({
      rooms: rooms.includes(room) ? rooms.filter((item) => item !== room) : [...rooms, room],
    });
  }

  protected setMinIntensity(level: number): void {
    this.state.updateFilters({
      minIntensity: this.state.filters().minIntensity === level ? null : level,
    });
  }

  protected setQuickRange(days: number | null): void {
    this.state.updateFilters({ from: days === null ? '' : localDateDaysAgo(days), to: '' });
  }

  protected isQuickRange(days: number | null): boolean {
    const { from, to } = this.state.filters();
    return !to && from === (days === null ? '' : localDateDaysAgo(days));
  }
}
