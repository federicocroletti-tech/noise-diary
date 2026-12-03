import {
  isBuildingRegistry,
  levelLabel,
  normalizeBuilding,
  parseBuilding,
  unitTitle,
} from './building.model';
import { syntheticBuilding, syntheticGeometry } from './building.testing';

describe('building.model', () => {
  it('accepts a complete registry', () => {
    expect(isBuildingRegistry(syntheticBuilding())).toBe(true);
  });

  it('completes a hand-written file with "not available" values instead of guessing', () => {
    const registry = normalizeBuilding({
      format: 'noise-diary-building',
      version: 1,
      staircases: [{ id: 'D', minLevel: 0, maxLevel: 2 }],
      units: [{ id: 'D-1', staircaseId: 'D', level: 1, interno: 4 }],
    });

    expect(registry).not.toBeNull();
    expect(registry?.name).toBe('Palazzina');
    expect(registry?.staircases[0]).toMatchObject({
      label: 'Scala D',
      elevator: 'unknown',
      verification: 'to-verify',
    });
    expect(registry?.units[0]).toMatchObject({
      interno: '4',
      owners: [],
      occupants: [],
      occupancy: 'unknown',
      mine: false,
      verification: 'to-verify',
    });
  });

  it('rejects inconsistent structures', () => {
    const outsideStaircase = syntheticBuilding();
    outsideStaircase.units[0] = { ...outsideStaircase.units[0], level: 9 };
    const duplicateId = syntheticBuilding();
    duplicateId.spaces[0] = { ...duplicateId.spaces[0], id: 'D1' };
    const danglingRelation = syntheticBuilding();
    danglingRelation.relations.push({ ...danglingRelation.relations[0], to: 'Z9' });
    const danglingLink = syntheticBuilding();
    danglingLink.eventLinks.push({
      eventId: 'evento',
      targetId: 'Z9',
      relation: 'mentioned',
      note: '',
      linkedAt: '2026-01-01T00:00:00.000Z',
    });

    for (const registry of [outsideStaircase, duplicateId, danglingRelation, danglingLink]) {
      expect(isBuildingRegistry(registry)).toBe(false);
    }
  });

  it('keeps an optional real footprint and rejects blocks that do not match the registry', () => {
    const withShape = { ...syntheticBuilding(), geometry: syntheticGeometry() };
    const reparsed = parseBuilding(JSON.stringify(withShape));
    const shape = () => ({ ...syntheticBuilding(), geometry: syntheticGeometry() });
    const wrongStaircase = shape();
    wrongStaircase.geometry.blocks[0].unitIds = ['E1'];
    const wrongLevel = shape();
    wrongLevel.geometry.blocks[2].maxLevel = 0;
    const twice = shape();
    twice.geometry.blocks[2].unitIds = ['E3', 'E3'];
    const flat = shape();
    flat.geometry.blocks[0].w = 0;

    expect(isBuildingRegistry(withShape)).toBe(true);
    expect(reparsed.geometry?.blocks).toHaveLength(5);
    expect(normalizeBuilding({ ...syntheticBuilding(), geometry: null })).not.toHaveProperty(
      'geometry',
    );
    for (const registry of [wrongStaircase, wrongLevel, twice, flat]) {
      expect(isBuildingRegistry(registry)).toBe(false);
    }
  });

  it('explains why an imported file cannot be used', () => {
    expect(() => parseBuilding('{')).toThrow('JSON valido');
    expect(() => parseBuilding('{"format":"noise-diary-home-plan"}')).toThrow(
      'non è una palazzina',
    );
  });

  it('names levels and units in Italian', () => {
    expect(levelLabel(-2)).toBe('2° interrato');
    expect(levelLabel(0)).toBe('Piano terra');
    expect(levelLabel(3)).toBe('3° piano');
    expect(levelLabel(8, [{ level: 8, label: 'Sottotetto' }])).toBe('Sottotetto');
    expect(unitTitle({ interno: '', label: '' })).toBe('Interno da verificare');
    expect(unitTitle({ interno: '7bis', label: 'Mansarda' })).toBe('Interno 7bis · Mansarda');
  });
});
