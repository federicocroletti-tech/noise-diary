import {
  findFloor,
  floorIdFromPlanId,
  HomeFloor,
  normalizeHomePlan,
  parseHomePlan,
  planIdForFloor,
} from './home-plan.model';
import {
  createStarterPlan,
  describePoint,
  roomAreaSquareMeters,
  roomAt,
} from './home-plan.geometry';
import { roomCeiling, roomWalls } from './home-plan-3d.geometry';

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

  it('accepts optional ceiling measurements without replacing missing values', () => {
    const starter = createStarterPlan();
    const original = starter.floors[0];
    const [living, kitchen, , , , , balcony] = original.rooms;
    const floor = {
      ...original,
      ceilingHeightCm: 280,
      rooms: [{ ...living, ceilingHeightCm: 224 }, kitchen, balcony],
    };
    const imported = parseHomePlan(JSON.stringify({ ...starter, floors: [floor] })).floors[0];
    expect(roomCeiling(imported.rooms[0], imported)).toEqual({ height: 224, estimated: false });
    expect(roomCeiling(imported.rooms[1], imported)).toEqual({ height: 280, estimated: false });
    expect(roomCeiling(imported.rooms[2], imported)).toBeNull();
    expect(roomCeiling(living, original)).toEqual({ height: 270, estimated: true });
    expect(
      normalizeHomePlan({ ...starter, floors: [{ ...floor, ceilingHeightCm: 0 }] }),
    ).toBeNull();
    expect(
      normalizeHomePlan({
        ...starter,
        floors: [{ ...floor, rooms: [{ ...living, ceilingHeightCm: 250.5 }] }],
      }),
    ).toBeNull();
  });

  it('renders the full height and openings when walls are not cut away', () => {
    const floor = createStarterPlan().floors[0];
    const kitchen = floor.rooms[1];
    const full = roomWalls(kitchen, floor, 255, true);
    const cutaway = roomWalls(kitchen, floor, 255, false);

    expect(full.some((panel) => panel.z + panel.height === 255)).toBe(true);
    expect(full.find((panel) => panel.glass)).toMatchObject({ x: 80, z: 90, width: 160 });
    expect(full.find((panel) => panel.x === 40 && panel.z === 210)).toMatchObject({
      width: 80,
      height: 45,
    });
    expect(cutaway.every((panel) => panel.z + panel.height <= 75)).toBe(true);
    expect(cutaway.some((panel) => panel.x === 40 && panel.width === 80)).toBe(false);
  });

  it('preserves a recessed footprint in the area, room picking, and wall geometry', () => {
    const starter = createStarterPlan();
    const shaped = {
      ...starter.floors[0].rooms[0],
      x: 0,
      y: 0,
      width: 400,
      height: 300,
      outline: [
        { x: 0.25, y: 0 },
        { x: 1, y: 0 },
        { x: 1, y: 1 },
        { x: 0, y: 1 },
        { x: 0, y: 0.5 },
        { x: 0.25, y: 0.5 },
      ],
    };
    const floor: HomeFloor = {
      ...starter.floors[0],
      rooms: [shaped],
      openings: [{ id: 'ingresso', kind: 'door', x1: 0, y1: 180, x2: 0, y2: 270 }],
    };
    const plan = normalizeHomePlan({ ...starter, floors: [floor] });
    expect(plan?.floors[0].rooms[0].outline).toEqual(shaped.outline);
    expect(roomAreaSquareMeters(shaped)).toBe(10.5);
    expect(roomAt(floor, 50, 75)).toBeNull();
    expect(roomAt(floor, 50, 225)?.id).toBe(shaped.id);
    const walls = roomWalls(shaped, floor, 270, true);
    expect(walls).toContainEqual(expect.objectContaining({ x: 0, y: 150.15, width: 100 }));
    expect(walls).toContainEqual(expect.objectContaining({ x: 0.15, y: 180, z: 210, width: 90 }));
    expect(walls.some((panel) => panel.vertical && panel.x < 1 && panel.y < 150)).toBe(false);
    expect(
      normalizeHomePlan({
        ...starter,
        floors: [{ ...floor, rooms: [{ ...shaped, outline: shaped.outline.slice(0, -1) }] }],
      }),
    ).toBeNull();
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
