import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { NoiseEvent } from '../../domain/noise-event.model';
import { DiaryGridState } from '../diary-grid.state';
import { EventGrid } from './event-grid';

function syntheticEvent(id: string, patch: Partial<NoiseEvent>): NoiseEvent {
  return {
    id,
    startedAt: '2026-11-10T10:00:00.000Z',
    createdAt: '2026-11-10T10:00:00.000Z',
    updatedAt: '2026-11-10T10:00:00.000Z',
    locationLabel: '',
    room: '',
    eventType: 'UNKNOWN',
    continuityType: 'unknown',
    perceivedIntensity: 3,
    perceivedEffects: [],
    suspectedSource: 'Non specificata (ipotesi)',
    description: '',
    notes: '',
    status: 'draft',
    tags: [],
    attachmentIds: [],
    ...patch,
  };
}

describe('EventGrid', () => {
  let fixture: ComponentFixture<EventGrid>;
  let state: DiaryGridState;

  beforeEach(async () => {
    localStorage.removeItem('noise-diary.grid-preferences.v1');
    await TestBed.configureTestingModule({
      imports: [EventGrid],
      providers: [DiaryGridState],
    }).compileComponents();
    state = TestBed.inject(DiaryGridState);
    state.connect(
      signal([
        syntheticEvent('quiet', { room: 'Bagno', perceivedIntensity: 1 }),
        syntheticEvent('loud', { room: 'Camera', perceivedIntensity: 5 }),
      ]),
    );
    fixture = TestBed.createComponent(EventGrid);
    fixture.detectChanges();
  });

  afterEach(() => localStorage.removeItem('noise-diary.grid-preferences.v1'));

  function rooms(): string[] {
    return [...(fixture.nativeElement as HTMLElement).querySelectorAll('tbody td.col-room')].map(
      (cell) => cell.textContent?.trim().split(/\s+/)[0] ?? '',
    );
  }

  it('sorts from the column header and exposes the direction to assistive technology', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const header = [...compiled.querySelectorAll<HTMLElement>('th')].find((th) =>
      th.textContent?.includes('Intensità'),
    )!;

    header.querySelector('button')!.click();
    fixture.detectChanges();
    expect(header.getAttribute('aria-sort')).toBe('descending');
    expect(rooms()).toEqual(['Camera', 'Bagno']);

    header.querySelector('button')!.click();
    fixture.detectChanges();
    expect(header.getAttribute('aria-sort')).toBe('ascending');
    expect(rooms()).toEqual(['Bagno', 'Camera']);
  });

  it('explains an empty result caused only by filters and offers to reset them', () => {
    state.updateFilters({ from: '2030-01-01' });
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.textContent).toContain('Nessun episodio corrisponde ai filtri selezionati.');
    expect(compiled.textContent).not.toContain('“”');
    [...compiled.querySelectorAll<HTMLButtonElement>('button')]
      .find((button) => button.textContent?.includes('Azzera filtri'))
      ?.click();
    fixture.detectChanges();

    expect(compiled.querySelectorAll('tbody tr')).toHaveLength(2);
  });
});
