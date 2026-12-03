import { NoiseEvent } from '../domain/noise-event.model';
import { BuildingGeometry, BuildingRegistry, BuildingUnit } from './building.model';

const SOURCE = 'Dato sintetico di prova';

export function syntheticNoiseEvent(id: string, patch: Partial<NoiseEvent> = {}): NoiseEvent {
  return {
    id,
    startedAt: '2026-11-10T10:00:00.000Z',
    createdAt: '2026-11-10T10:00:00.000Z',
    updatedAt: '2026-11-10T10:00:00.000Z',
    locationLabel: 'Luogo sintetico',
    room: '',
    eventType: 'IMPACT',
    continuityType: 'unknown',
    perceivedIntensity: 3,
    perceivedEffects: [],
    suspectedSource: 'Non specificata (ipotesi)',
    description: '',
    notes: '',
    status: 'complete',
    tags: [],
    attachmentIds: [],
    ...patch,
  };
}

function unit(
  partial: Partial<BuildingUnit> & Pick<BuildingUnit, 'id' | 'staircaseId' | 'level' | 'interno'>,
): BuildingUnit {
  return {
    kind: 'apartment',
    label: '',
    order: 0,
    owners: [],
    occupants: [],
    occupancy: 'unknown',
    mine: false,
    notes: '',
    identifiers: [],
    references: [],
    verification: 'documented',
    source: SOURCE,
    ...partial,
  };
}

/** Pianta a L inventata per `syntheticBuilding()`: misure in metri. */
export function syntheticGeometry(): BuildingGeometry {
  const block = (patch: Partial<BuildingGeometry['blocks'][number]>) => ({
    id: '',
    label: '',
    kind: 'units' as const,
    staircaseId: null,
    x: 0,
    y: 0,
    w: 10,
    d: 10,
    minLevel: 0,
    maxLevel: 0,
    unitIds: [],
    split: 'auto' as const,
    ...patch,
  });
  return {
    northAngle: -12,
    floorHeight: 3,
    verification: 'documented',
    source: SOURCE,
    blocks: [
      block({ id: 'D-corpo', staircaseId: 'D', w: 20, maxLevel: 3, unitIds: ['D2'] }),
      block({
        id: 'D-vano',
        kind: 'core',
        staircaseId: 'D',
        x: 20,
        w: 4,
        minLevel: -1,
        maxLevel: 3,
      }),
      block({ id: 'E-ala', staircaseId: 'E', x: 24, d: 20, maxLevel: 3, unitIds: ['E3'] }),
      block({
        id: 'E-vano',
        kind: 'core',
        staircaseId: 'E',
        x: 24,
        y: 20,
        w: 5,
        d: 5,
        minLevel: -1,
        maxLevel: 2,
      }),
      block({ id: 'annesso', kind: 'other', y: 10, w: 8, d: 8, maxLevel: 1 }),
    ],
  };
}

/** Palazzina interamente inventata per i test: nessun dato reale. */
export function syntheticBuilding(): BuildingRegistry {
  return {
    format: 'noise-diary-building',
    version: 1,
    name: 'Palazzina sintetica di prova',
    updatedAt: '2026-01-01T10:00:00.000Z',
    notes: '',
    levelNames: [],
    staircases: [
      {
        id: 'D',
        label: 'Scala D',
        minLevel: -1,
        maxLevel: 3,
        elevator: 'yes',
        notes: '',
        verification: 'documented',
        source: SOURCE,
      },
      {
        id: 'E',
        label: 'Scala E',
        minLevel: -1,
        maxLevel: 2,
        elevator: 'unknown',
        notes: '',
        verification: 'to-verify',
        source: SOURCE,
      },
    ],
    units: [
      unit({
        id: 'D1',
        staircaseId: 'D',
        level: 0,
        interno: '1',
        order: 1,
        owners: [{ name: 'Rossi Sintetico', role: 'P/I' }],
        occupancy: 'owner-occupied',
      }),
      unit({
        id: 'D2',
        staircaseId: 'D',
        level: 0,
        interno: '2',
        order: 2,
        verification: 'to-verify',
      }),
      unit({
        id: 'D3',
        staircaseId: 'D',
        level: 1,
        interno: '3',
        order: 1,
        owners: [
          { name: 'Bianchi Sintetica', role: 'PR' },
          { name: 'Verdi Sintetico', role: 'PR' },
        ],
        occupants: [{ name: 'Inquilino Sintetico', role: 'IN' }],
        occupancy: 'rented',
      }),
      unit({
        id: 'D4',
        staircaseId: 'D',
        level: 1,
        interno: '4',
        order: 2,
        owners: [{ name: 'Nèri Sintetico', role: '' }],
        occupancy: 'vacant',
      }),
      unit({
        id: 'D5',
        staircaseId: 'D',
        level: 2,
        interno: '5-6',
        order: 1,
        owners: [{ name: 'Gialli Sintetica', role: 'P/I' }],
      }),
      unit({ id: 'D7', staircaseId: 'D', level: 3, interno: '7bis', label: 'Mansarda', order: 1 }),
      unit({ id: 'E1', staircaseId: 'E', level: 0, interno: '11', order: 1 }),
      unit({
        id: 'E2',
        staircaseId: 'E',
        level: 1,
        interno: '12',
        order: 1,
        owners: [{ name: 'Azzurri Sintetico', role: 'P/I' }],
      }),
      unit({
        id: 'E3',
        staircaseId: 'E',
        level: 1,
        interno: '13',
        order: 2,
        mine: true,
        owners: [{ name: 'Titolare Sintetico', role: 'P/I' }],
        occupancy: 'owner-occupied',
        verification: 'declared',
      }),
      unit({
        id: 'E4',
        staircaseId: 'E',
        level: 2,
        interno: '14',
        order: 1,
        owners: [{ name: 'Viola Sintetica', role: 'P/I' }],
      }),
    ],
    spaces: [
      {
        id: 'D-ascensore',
        label: 'Ascensore Scala D',
        kind: 'elevator',
        staircaseId: 'D',
        level: null,
        notes: '',
        references: [],
        verification: 'documented',
        source: SOURCE,
      },
      {
        id: 'E-vano',
        label: 'Vano scala E',
        kind: 'stairwell',
        staircaseId: 'E',
        level: 0,
        notes: '',
        references: [],
        verification: 'documented',
        source: SOURCE,
      },
      {
        id: 'locale-tecnico',
        label: 'Locale tecnico sintetico',
        kind: 'technical',
        staircaseId: null,
        level: -1,
        notes: '',
        references: [
          {
            id: 'rif-1',
            kind: 'intervention',
            title: 'Intervento sintetico',
            date: '2026-01-15',
            note: '',
            source: SOURCE,
          },
        ],
        verification: 'to-verify',
        source: SOURCE,
      },
    ],
    relations: [
      { from: 'E3', to: 'E4', kind: 'above', note: '', verification: 'documented', source: SOURCE },
      {
        from: 'E3',
        to: 'D4',
        kind: 'beside',
        note: 'Parete sintetica in comune',
        verification: 'documented',
        source: SOURCE,
      },
      {
        from: 'E2',
        to: 'E3',
        kind: 'same-landing',
        note: '',
        verification: 'documented',
        source: SOURCE,
      },
    ],
    eventLinks: [],
  };
}
