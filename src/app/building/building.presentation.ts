import { BUILDING_ICONS } from './building-icons';
import { buildingLabel, Occupancy, OCCUPANCY_STATES, SpaceKind } from './building.model';
import { Highlight } from './building.query';

/** Forma oltre al colore: lo stato resta leggibile anche senza distinguere i colori. */
export const TONE_SYMBOLS: Readonly<Record<Occupancy | 'hidden', string>> = {
  'owner-occupied': '●',
  rented: '◐',
  vacant: '○',
  other: '◆',
  unknown: '?',
  hidden: '',
};

export const LEGEND_TONES = OCCUPANCY_STATES.map((tone) => ({
  tone,
  symbol: TONE_SYMBOLS[tone],
  label: buildingLabel(tone, 'Altro uso'),
}));

export const HIGHLIGHT_LEGEND: readonly { highlight: Exclude<Highlight, null>; label: string }[] = [
  { highlight: 'listening', label: 'Episodi percepiti qui' },
  { highlight: 'suspected', label: 'Ipotesi di provenienza (tua annotazione, non accertata)' },
  { highlight: 'mentioned', label: 'Citato in un episodio' },
];

const SPACE_ICONS: Partial<Record<SpaceKind, string>> = {
  stairwell: BUILDING_ICONS.stairs,
  landing: BUILDING_ICONS.stairs,
  elevator: BUILDING_ICONS.elevator,
  roof: BUILDING_ICONS.roof,
};

/** Tracciato SVG dell'icona di uno spazio comune. */
export function spaceIcon(kind: SpaceKind): string {
  return SPACE_ICONS[kind] ?? BUILDING_ICONS.building;
}
