import { buildUnitViews, EMPTY_FILTERS } from '../building.query';
import { syntheticBuilding } from '../building.testing';
import { layoutScene, UNIT_H } from './building-3d.layout';

describe('layoutScene', () => {
  const registry = syntheticBuilding();
  const views = buildUnitViews(registry, new Map(), EMPTY_FILTERS, {
    personalData: true,
    diaryLinks: true,
  });
  const options = { staircaseId: '', level: null, exploded: false, personalData: true };

  it('stacks floors upwards and keeps units of a landing side by side without overlaps', () => {
    const scene = layoutScene(registry, views, options);
    const box = (id: string) => scene.units.find((unit) => unit.view.id === id)!;

    expect(scene.units).toHaveLength(10);
    expect(box('E4').z).toBeGreaterThan(box('E3').z);
    expect(box('E3').z).toBe(box('E2').z);
    expect(box('E3').x).toBeGreaterThanOrEqual(box('E2').x + box('E2').w);
    expect(
      Math.min(...scene.units.filter((u) => u.view.unit.staircaseId === 'E').map((u) => u.x)),
    ).toBeGreaterThan(
      Math.max(...scene.units.filter((u) => u.view.unit.staircaseId === 'D').map((u) => u.x + u.w)),
    );
    expect(scene.levels.map((mark) => mark.label)).toEqual([
      '3° piano',
      '2° piano',
      '1° piano',
      'Piano terra',
      '1° interrato',
    ]);
  });

  it('isolates a staircase or a floor without dropping the rest of the building', () => {
    const scene = layoutScene(registry, views, { ...options, staircaseId: 'E', level: 1 });

    expect(scene.units).toHaveLength(10);
    expect(scene.units.filter((unit) => unit.isolated).map((unit) => unit.view.id)).toEqual([
      'E2',
      'E3',
    ]);
    expect(scene.cores.find((core) => core.staircase.id === 'D')?.isolated).toBe(false);
  });

  it('separates floors on request and flags common parts only with personal data', () => {
    const compact = layoutScene(registry, views, options);
    const exploded = layoutScene(registry, views, { ...options, exploded: true });
    const reserved = layoutScene(registry, views, { ...options, personalData: false });
    const floorStep = (scene: typeof compact) => {
      const z = (id: string) => scene.units.find((unit) => unit.view.id === id)!.z;
      return z('D3') - z('D1');
    };

    expect(exploded.height).toBeGreaterThan(compact.height);
    expect(floorStep(exploded)).toBeGreaterThan(floorStep(compact));
    expect(compact.units.every((unit) => unit.h === UNIT_H)).toBe(true);
    expect(compact.cores.find((core) => core.staircase.id === 'D')?.spaceId).toBe('D-ascensore');
    expect(reserved.cores.some((core) => core.highlighted)).toBe(false);
  });
});
