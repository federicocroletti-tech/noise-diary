import { isBuildingRegistry } from './building.model';
import {
  buildUnitViews,
  createSkeleton,
  EMPTY_FILTERS,
  levelsOf,
  linkedEvents,
  relationsOf,
  summarizeLinks,
  withEventLink,
  withUnit,
} from './building.query';
import { syntheticBuilding, syntheticNoiseEvent } from './building.testing';

const FULL = { personalData: true, diaryLinks: true };
const RESERVED = { personalData: false, diaryLinks: false };

describe('building.query', () => {
  const events = [
    syntheticNoiseEvent('ev-1', { startedAt: '2026-11-01T01:10:00.000Z' }),
    syntheticNoiseEvent('ev-2', { startedAt: '2026-11-02T01:10:00.000Z' }),
    syntheticNoiseEvent('ev-3', { deletedAt: '2026-11-03T00:00:00.000Z' }),
  ];

  function linkedRegistry() {
    return withEventLink(syntheticBuilding(), {
      eventId: 'ev-2',
      targetId: 'E4',
      relation: 'suspected-source',
      note: 'Ipotesi sintetica',
      linkedAt: '2026-11-02T08:00:00.000Z',
    });
  }

  it('counts diary episodes on the owner unit and explicit links elsewhere, ignoring deleted ones', () => {
    const summaries = summarizeLinks(linkedRegistry(), events);

    expect(summaries.get('E3')).toMatchObject({ listening: 2, derived: 2 });
    expect(summaries.get('E4')).toMatchObject({ suspected: 1, eventIds: ['ev-2'] });
    expect(summaries.has('D1')).toBe(false);
  });

  it('highlights linked units and keeps the attribution as a declared hypothesis', () => {
    const registry = linkedRegistry();
    const views = buildUnitViews(registry, summarizeLinks(registry, events), EMPTY_FILTERS, FULL);
    const target = views.find((view) => view.id === 'E4');

    expect(target).toMatchObject({ highlight: 'suspected', links: 1 });
    expect(linkedEvents(registry, events, 'E4')).toEqual([
      expect.objectContaining({ relation: 'suspected-source', note: 'Ipotesi sintetica' }),
    ]);
    expect(linkedEvents(registry, events, 'E3').map((item) => item.derived)).toEqual([true, true]);
  });

  it('keeps names, occupancy and links out of the views in reserved mode', () => {
    const registry = linkedRegistry();
    const views = buildUnitViews(
      registry,
      summarizeLinks(registry, events),
      EMPTY_FILTERS,
      RESERVED,
    );
    const text = JSON.stringify(views.map(({ unit: _unit, ...view }) => view));

    expect(text).not.toContain('Sintetic');
    expect(views.every((view) => view.tone === 'hidden' && view.highlight === null)).toBe(true);
    expect(views.find((view) => view.id === 'E4')?.ariaLabel).toBe('Interno 14, Scala E, 2° piano');
  });

  it('searches by interno, staircase and owner, owner only when personal data is allowed', () => {
    const registry = syntheticBuilding();
    const matching = (query: string, context = FULL) =>
      buildUnitViews(registry, new Map(), { ...EMPTY_FILTERS, query }, context)
        .filter((view) => view.matches)
        .map((view) => view.id);

    expect(matching('13')).toEqual(['E3']);
    expect(matching('Int. 13')).toEqual(['E3']);
    expect(matching('e 13')).toEqual(['E3']);
    expect(matching('6')).toEqual(['D5']);
    expect(matching('mansarda')).toEqual(['D7']);
    expect(matching('neri')).toEqual(['D4']);
    expect(matching('inquilino')).toEqual(['D3']);
    expect(matching('neri', RESERVED)).toEqual([]);
  });

  it('filters by staircase, level and occupancy status', () => {
    const registry = syntheticBuilding();
    const views = (filters: Partial<typeof EMPTY_FILTERS>, context = FULL) =>
      buildUnitViews(registry, new Map(), { ...EMPTY_FILTERS, ...filters }, context);

    expect(views({ staircaseId: 'E' }).map((view) => view.id)).toEqual(['E4', 'E2', 'E3', 'E1']);
    expect(views({ level: 1 }).map((view) => view.id)).toEqual(['D3', 'D4', 'E2', 'E3']);
    expect(
      views({ status: 'rented' })
        .filter((view) => view.matches)
        .map((view) => view.id),
    ).toEqual(['D3']);
    expect(views({ status: 'rented' }, RESERVED).some((view) => view.matches)).toBe(false);
    expect(
      views({ status: 'to-verify' })
        .filter((view) => view.matches)
        .map((view) => view.id),
    ).toEqual(['D2']);
    expect(levelsOf(registry.staircases)).toEqual([3, 2, 1, 0, -1]);
    expect(levelsOf(registry.staircases, 1)).toEqual([1]);
  });

  it('describes relations from the point of view of the selected unit', () => {
    const relations = relationsOf(syntheticBuilding(), 'E4');

    expect(relations).toEqual([
      expect.objectContaining({ kind: 'below', element: expect.objectContaining({ id: 'E3' }) }),
    ]);
    expect(relationsOf(syntheticBuilding(), 'E3').map((item) => item.kind)).toEqual([
      'above',
      'beside',
      'same-landing',
    ]);
  });

  it('keeps a single owner apartment when another one is marked as mine', () => {
    const registry = syntheticBuilding();
    const d1 = registry.units.find((unit) => unit.id === 'D1')!;

    const updated = withUnit(registry, { ...d1, mine: true });

    expect(updated.units.filter((unit) => unit.mine).map((unit) => unit.id)).toEqual(['D1']);
  });

  it('rejects duplicated links', () => {
    expect(() =>
      withEventLink(linkedRegistry(), {
        eventId: 'ev-2',
        targetId: 'E4',
        relation: 'suspected-source',
        note: '',
        linkedAt: '2026-11-02T09:00:00.000Z',
      }),
    ).toThrow('già collegato');
  });

  it('creates a guided structure with positions only, all to be verified', () => {
    const registry = createSkeleton(' ', [
      { id: 'D', minLevel: -2, maxLevel: 1, unitsPerLevel: 2 },
      { id: 'E', minLevel: 0, maxLevel: 0, unitsPerLevel: 1 },
    ]);

    expect(isBuildingRegistry(registry)).toBe(true);
    expect(registry.name).toBe('Palazzina');
    expect(registry.units.map((unit) => unit.id)).toEqual([
      'D-0-1',
      'D-0-2',
      'D-1-1',
      'D-1-2',
      'E-0-1',
    ]);
    expect(
      registry.units.every((unit) => unit.interno === '' && unit.verification === 'to-verify'),
    ).toBe(true);
  });
});
