import { HomeFloor } from './home-plan.model';
import { advanceTour, buildTour, canStand, findTourPath } from './home-tour-path';

const floor: HomeFloor = {
  id: 'piano',
  label: 'Piano',
  width: 700,
  height: 640,
  rooms: [
    {
      id: 'atrio',
      name: 'Atrio',
      kind: 'hall',
      x: 0,
      y: 0,
      width: 300,
      height: 400,
      outline: [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 1, y: 1 },
        { x: 0.5, y: 1 },
        { x: 0.5, y: 0.5 },
        { x: 0, y: 0.5 },
      ],
    },
    { id: 'camera', name: 'Camera', kind: 'bedroom', x: 190, y: 412, width: 240, height: 210 },
    { id: 'terrazza', name: 'Terrazza', kind: 'balcony', x: 340, y: 0, width: 180, height: 235 },
    { id: 'chiusa', name: 'Chiusa', kind: 'other', x: 300, y: 250, width: 240, height: 130 },
  ],
  areas: [],
  openings: [
    { id: 'ingresso', kind: 'door', x1: 0, y1: 35, x2: 0, y2: 125, entry: true },
    { id: 'porta', kind: 'door', x1: 194, y1: 406, x2: 284, y2: 406 },
    { id: 'terrazza', kind: 'door', x1: 300, y1: 55, x2: 300, y2: 150 },
    { id: 'finestra', kind: 'window', x1: 300, y1: 270, x2: 300, y2: 355 },
  ],
};

it('starts inside the entrance and routes to the bedroom around the inside corner', () => {
  const layout = buildTour(floor);
  const start = layout.start?.point;
  const bedroom = layout.stops.find(({ room }) => room.id === 'camera')?.point;
  if (!start || !bedroom) throw new Error('Expected both ends of the tour');
  expect(start).toEqual({ x: 30, y: 80 });
  expect(advanceTour(layout, start, bedroom)).not.toBe(bedroom);
  const path = findTourPath(layout, start, bedroom);
  expect(path?.length).toBeGreaterThan(1);
  expect(path?.at(-1)).toBe(bedroom);
  let point = start;
  for (const waypoint of path ?? []) {
    expect(advanceTour(layout, point, waypoint)).toBe(waypoint);
    point = waypoint;
  }
});

it('crosses the terrace threshold but not walk-through windows, closed walls, or low doorways', () => {
  const layout = buildTour(floor);
  expect(canStand(layout, { x: 318, y: 100 })).toBe(true);
  expect(canStand(layout, { x: 300, y: 300 })).toBe(false);
  expect(canStand(layout, { x: 267, y: 406 })).toBe(true);
  const low = buildTour({
    ...floor,
    openings: floor.openings.map((opening) =>
      opening.id === 'porta' ? { ...opening, heightCm: 140 } : opening,
    ),
  });
  expect(canStand(low, { x: 267, y: 406 })).toBe(false);
});
