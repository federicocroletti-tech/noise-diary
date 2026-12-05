import { NoiseEvent } from '../domain/noise-event.model';
import { EMPTY_FILTERS, filterEvents, paginate, sortEvents } from './event-query';

function syntheticEvent(id: string, patch: Partial<NoiseEvent> = {}): NoiseEvent {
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

describe('event-query', () => {
  const events = [
    syntheticEvent('a', {
      eventType: 'HUM',
      room: 'Camera',
      perceivedIntensity: 5,
      notes: 'Perché di notte',
      startedAt: new Date(2026, 10, 10, 23, 30).toISOString(),
      attachmentIds: ['clip-1'],
      listenX: 0.2,
      listenY: 0.3,
      listenPlanId: 'piantina:appartamento',
    }),
    syntheticEvent('b', {
      eventType: 'IMPACT',
      room: '',
      perceivedIntensity: null,
      startedAt: new Date(2026, 10, 12, 14, 0).toISOString(),
    }),
    syntheticEvent('c', {
      eventType: 'MUSIC',
      room: 'Bagno',
      perceivedIntensity: 2,
      status: 'complete',
      startedAt: new Date(2026, 10, 11, 9, 15).toISOString(),
    }),
  ];

  it('searches labels and notes without accents or case', () => {
    expect(filterEvents(events, { ...EMPTY_FILTERS, text: 'RONZIO' }).map((e) => e.id)).toEqual([
      'a',
    ]);
    expect(
      filterEvents(events, { ...EMPTY_FILTERS, text: 'perche notte' }).map((e) => e.id),
    ).toEqual(['a']);
  });

  it('combines structured filters', () => {
    const ids = (patch: Partial<typeof EMPTY_FILTERS>) =>
      filterEvents(events, { ...EMPTY_FILTERS, ...patch }).map((event) => event.id);

    expect(ids({ minIntensity: 3 })).toEqual(['a']);
    expect(ids({ audio: 'with' })).toEqual(['a']);
    expect(ids({ position: 'without' })).toEqual(['b', 'c']);
    expect(ids({ period: 'night' })).toEqual(['a']);
    expect(ids({ statuses: ['complete'] })).toEqual(['c']);
    expect(ids({ rooms: ['Bagno', 'Camera'] })).toEqual(['a', 'c']);
    expect(ids({ from: '2026-11-11', to: '2026-11-11' })).toEqual(['c']);
  });

  it('keeps missing values last in both directions', () => {
    expect(
      sortEvents(events, { key: 'perceivedIntensity', direction: 'desc' }).map((e) => e.id),
    ).toEqual(['a', 'c', 'b']);
    expect(
      sortEvents(events, { key: 'perceivedIntensity', direction: 'asc' }).map((e) => e.id),
    ).toEqual(['c', 'a', 'b']);
    expect(sortEvents(events, { key: 'room', direction: 'asc' }).map((e) => e.id)).toEqual([
      'c',
      'a',
      'b',
    ]);
  });

  it('clamps pagination to the available pages', () => {
    const slice = paginate([1, 2, 3, 4, 5], 9, 2);

    expect(slice).toMatchObject({ items: [5], page: 3, pageCount: 3, start: 5, end: 5, total: 5 });
    expect(paginate([], 1, 25)).toMatchObject({ items: [], page: 1, start: 0, end: 0 });
  });
});

describe('event-query with a large diary', () => {
  const many = Array.from({ length: 20_000 }, (_, index) =>
    syntheticEvent(`e${index}`, {
      startedAt: new Date(2025, 0, 1, 0, index).toISOString(),
      room: index % 2 ? 'Camera' : 'Cucina',
      notes: `Rumore numero ${index} perché`,
      perceivedIntensity: (index % 5) + 1,
    }),
  );

  it('filters and sorts 20k episodes quickly, reusing the search text', () => {
    const filters = { ...EMPTY_FILTERS, text: 'perche camera' };
    filterEvents(many, filters);
    const start = performance.now();
    const found = filterEvents(many, filters);
    const sorted = sortEvents(found, { key: 'startedAt', direction: 'desc' });
    expect(performance.now() - start).toBeLessThan(500);
    expect(found).toHaveLength(10_000);
    expect(sorted[0].id).toBe('e19999');
    expect(paginate(sorted, 1, 25).items).toHaveLength(25);
  });
});
