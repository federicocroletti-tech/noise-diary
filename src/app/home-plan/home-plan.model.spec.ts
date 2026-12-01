import {
  findFloor,
  floorIdFromPlanId,
  HomeFloor,
  normalizeHomePlan,
  parseHomePlan,
  planIdForFloor,
} from './home-plan.model';
import { createStarterPlan, describePoint, roomAt } from './home-plan.geometry';

describe('home-plan model', () => {
  it('accepts the synthetic starter plan and completes optional arrays on import', () => {
    const starter = createStarterPlan('2026-12-01T00:00:00.000Z');
    const { areas: _areas, openings: _openings, ...floorWithoutOptional } = starter.floors[0];

    expect(normalizeHomePlan(starter)).toEqual(starter);
    expect(
      normalizeHomePlan({ ...starter, floors: [floorWithoutOptional] })?.floors[0],
    ).toMatchObject({ areas: [], openings: [] });
  });

  it('keeps who lives above and below a floor and rejects non-text values', () => {
    const starter = createStarterPlan('2026-12-01T00:00:00.000Z');
    const floor = { ...starter.floors[0], above: 'Interno 7', below: 'Interno 3' };

    expect(normalizeHomePlan({ ...starter, floors: [floor] })?.floors[0]).toMatchObject({
      above: 'Interno 7',
      below: 'Interno 3',
    });
    expect(normalizeHomePlan({ ...starter, floors: [{ ...floor, below: 3 }] })).toBeNull();
  });

  it('rejects plans with unknown room kinds or duplicated room ids', () => {
    const starter = createStarterPlan();
    const room = starter.floors[0].rooms[0];

    expect(
      normalizeHomePlan({
        ...starter,
        floors: [{ ...starter.floors[0], rooms: [{ ...room, kind: 'garage' }] }],
      }),
    ).toBeNull();
    expect(
      normalizeHomePlan({ ...starter, floors: [{ ...starter.floors[0], rooms: [room, room] }] }),
    ).toBeNull();
    expect(() => parseHomePlan('{"format":')).toThrow('Il file non contiene JSON valido.');
  });

  it('finds the smallest room containing a point and maps plan ids to floors', () => {
    const floor: HomeFloor = {
      id: 'piano-test',
      label: 'Piano sintetico',
      width: 1000,
      height: 800,
      rooms: [
        { id: 'grande', name: 'Grande', kind: 'living', x: 0, y: 0, width: 600, height: 600 },
        {
          id: 'nicchia',
          name: 'Nicchia',
          kind: 'storage',
          x: 100,
          y: 100,
          width: 100,
          height: 100,
        },
      ],
      areas: [],
      openings: [],
    };
    const plan = { ...createStarterPlan(), floors: [floor] };

    expect(roomAt(floor, 150, 150)?.id).toBe('nicchia');
    expect(roomAt(floor, 500, 500)?.id).toBe('grande');
    expect(roomAt(floor, 900, 700)).toBeNull();
    expect(
      describePoint(
        {
          ...floor,
          areas: [
            {
              id: 'vicini',
              label: 'Unità confinante',
              kind: 'neighbor',
              x: 700,
              y: 0,
              width: 300,
              height: 300,
            },
          ],
        },
        0.8,
        0.1,
      ),
    ).toBe('Unità confinante');
    expect(describePoint(floor, 0.95, 0.95)).toBe('Piano sintetico');
    expect(floorIdFromPlanId(planIdForFloor('piano-test'))).toBe('piano-test');
    expect(floorIdFromPlanId('apartment-0')).toBeNull();
    expect(findFloor(plan, 'piantina:piano-test')).toBe(floor);
  });
});
