import { buildUnitViews, EMPTY_FILTERS } from '../building.query';
import { syntheticBuilding, syntheticGeometry } from '../building.testing';
import { Box3d, layoutScene, METER, UNIT_H } from './building-3d.layout';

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
    expect(compact.realShape).toBe(false);
  });

  describe('with a real footprint', () => {
    const shaped = { ...registry, geometry: syntheticGeometry() };
    const overlap = (a: Box3d, b: Box3d) =>
      a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.d && b.y < a.y + a.d && a.z === b.z;

    it('places units inside the blocks of their staircase, honouring the plan', () => {
      const scene = layoutScene(shaped, views, options);
      const box = (id: string) => scene.units.find((unit) => unit.view.id === id)!;
      const inside = (unit: Box3d, x: number, y: number, w: number, d: number) =>
        unit.x >= x * METER &&
        unit.y >= y * METER &&
        unit.x + unit.w <= (x + w) * METER &&
        unit.y + unit.d <= (y + d) * METER;

      expect(scene.realShape).toBe(true);
      expect(scene.units).toHaveLength(10);
      expect(
        ['D1', 'D2', 'D3', 'D4', 'D5', 'D7'].every((id) => inside(box(id), 0, 0, 20, 10)),
      ).toBe(true);
      expect(['E1', 'E2', 'E3', 'E4'].every((id) => inside(box(id), 24, 0, 10, 20))).toBe(true);
      // D2 è collocato dalla pianta: precede D1 nel corpo.
      expect(box('D2').x).toBeLessThan(box('D1').x);
      expect(box('E3').y).toBeLessThan(box('E2').y);
      expect(box('E4').z).toBeGreaterThan(box('E3').z);
      for (const [index, a] of scene.units.entries()) {
        for (const b of scene.units.slice(index + 1)) {
          expect(overlap(a, b)).toBe(false);
        }
      }
      expect(scene.width).toBe(34 * METER);
      expect(scene.depth).toBe(25 * METER);
      expect(scene.north?.angle).toBe(-12);
    });

    it('fills levels without units and unregistered parts with inert masses', () => {
      const scene = layoutScene(shaped, views, { ...options, staircaseId: 'E' });

      expect(scene.masses.map((mass) => [mass.key, mass.isolated]).sort()).toEqual([
        ['E-ala|3', true],
        ['annesso', false],
      ]);
      expect(scene.cores.map((core) => [core.staircase.id, core.x])).toEqual([
        ['D', 20 * METER],
        ['E', 24 * METER],
      ]);
      expect(scene.cores.find((core) => core.staircase.id === 'E')?.isolated).toBe(true);
    });

    it('spreads unplaced units over several blocks by area without losing any', () => {
      const thirds = syntheticGeometry();
      const [corpo] = thirds.blocks.splice(0, 1);
      thirds.blocks.push(
        ...[0, 1, 2].map((i) => ({
          ...corpo,
          id: `D-terzo-${i}`,
          x: (i * 20) / 3,
          w: 20 / 3,
          unitIds: [],
        })),
      );
      const scene = layoutScene({ ...registry, geometry: thirds }, views, options);
      const firstFloor = scene.units.filter((unit) => ['D3', 'D4'].includes(unit.view.id));

      expect(scene.units).toHaveLength(10);
      expect(new Set(firstFloor.map((unit) => unit.x)).size).toBe(2);
    });

    it('falls back to the schematic layout when a unit has no block', () => {
      const partial = syntheticGeometry();
      partial.blocks = partial.blocks.filter((block) => block.id !== 'E-ala');

      expect(layoutScene({ ...registry, geometry: partial }, views, options).realShape).toBe(false);
    });
  });
});
