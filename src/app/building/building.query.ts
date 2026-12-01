import { NoiseEvent } from '../domain/noise-event.model';
import {
  BuildingElement,
  BuildingRegistry,
  BuildingUnit,
  BUILDING_FORMAT,
  BUILDING_VERSION,
  buildingLabel,
  CommonSpace,
  EventLink,
  EventLinkRelation,
  findElement,
  inverseRelation,
  levelLabel,
  Occupancy,
  OCCUPANCY_STATES,
  PersonEntry,
  RelationKind,
  shortUnitLabel,
  Staircase,
  unitTitle,
  Verification,
} from './building.model';

export const STATUS_FILTERS = ['all', 'linked', 'mine', 'to-verify', ...OCCUPANCY_STATES] as const;
export type StatusFilter = (typeof STATUS_FILTERS)[number];

export interface BuildingFilters {
  /** Vuoto = tutte le scale. */
  staircaseId: string;
  /** `null` = tutti i piani. */
  level: number | null;
  status: StatusFilter;
  query: string;
}

export const EMPTY_FILTERS: BuildingFilters = {
  staircaseId: '',
  level: null,
  status: 'all',
  query: '',
};

/** Cosa può comparire a schermo: senza autorizzazione restano solo struttura e numerazione. */
export interface ViewContext {
  personalData: boolean;
  diaryLinks: boolean;
}

export interface LinkSummary {
  listening: number;
  suspected: number;
  mentioned: number;
  /** Episodi contati sull'unità del titolare senza un collegamento esplicito. */
  derived: number;
  eventIds: string[];
}

export type Highlight = 'suspected' | 'listening' | 'mentioned' | null;

export interface UnitView {
  id: string;
  unit: BuildingUnit;
  label: string;
  title: string;
  /** Rispetta stato e ricerca; le unità escluse restano visibili ma attenuate. */
  matches: boolean;
  highlight: Highlight;
  links: number;
  mine: boolean;
  tone: Occupancy | 'hidden';
  toVerify: boolean;
  ownerHint: string;
  ariaLabel: string;
}

export interface LinkedEvent {
  event: NoiseEvent;
  relation: EventLinkRelation;
  note: string;
  derived: boolean;
}

export interface RelatedElement {
  element: BuildingElement;
  kind: RelationKind;
  note: string;
  verification: Verification;
  source: string;
}

export function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Unità a cui attribuire gli episodi non collegati: l'appartamento del titolare, se indicato. */
export function primaryMineUnit(registry: BuildingRegistry): BuildingUnit | null {
  return (
    registry.units.find((unit) => unit.mine && unit.kind === 'apartment') ??
    registry.units.find((unit) => unit.mine) ??
    null
  );
}

function emptySummary(): LinkSummary {
  return { listening: 0, suspected: 0, mentioned: 0, derived: 0, eventIds: [] };
}

export function linkTotal(summary: LinkSummary | undefined): number {
  return summary?.eventIds.length ?? 0;
}

/**
 * Conta gli episodi collegati a ogni elemento. Gli episodi senza un luogo di ascolto esplicito
 * vengono attribuiti come ascolto all'unità del titolare: sono annotati nel suo diario.
 */
export function summarizeLinks(
  registry: BuildingRegistry,
  events: readonly NoiseEvent[],
): Map<string, LinkSummary> {
  const active = new Set(events.filter((event) => !event.deletedAt).map((event) => event.id));
  const summaries = new Map<string, LinkSummary>();
  const explicitListening = new Set<string>();
  const add = (targetId: string, eventId: string, relation: EventLinkRelation, derived = false) => {
    const summary = summaries.get(targetId) ?? emptySummary();
    if (relation === 'listening') {
      summary.listening += 1;
    } else if (relation === 'suspected-source') {
      summary.suspected += 1;
    } else {
      summary.mentioned += 1;
    }
    if (derived) {
      summary.derived += 1;
    }
    if (!summary.eventIds.includes(eventId)) {
      summary.eventIds.push(eventId);
    }
    summaries.set(targetId, summary);
  };
  for (const link of registry.eventLinks) {
    if (active.has(link.eventId)) {
      add(link.targetId, link.eventId, link.relation);
      if (link.relation === 'listening') {
        explicitListening.add(link.eventId);
      }
    }
  }
  const mine = primaryMineUnit(registry);
  if (mine) {
    for (const eventId of active) {
      if (!explicitListening.has(eventId)) {
        add(mine.id, eventId, 'listening', true);
      }
    }
  }
  return summaries;
}

export function highlightOf(summary: LinkSummary | undefined): Highlight {
  if (!summary) {
    return null;
  }
  if (summary.suspected > 0) {
    return 'suspected';
  }
  if (summary.listening > 0) {
    return 'listening';
  }
  return summary.mentioned > 0 ? 'mentioned' : null;
}

function internoParts(interno: string): string[] {
  const value = normalizeSearch(interno);
  return value ? [value, ...value.split(/[-/]/).filter(Boolean)] : [];
}

export function matchesQuery(
  unit: BuildingUnit,
  staircase: Pick<Staircase, 'id' | 'label'>,
  rawQuery: string,
  personalData: boolean,
): boolean {
  const query = normalizeSearch(rawQuery).replace(/^(interno|int\.?)\s*/, '');
  if (!query) {
    return true;
  }
  const scala = normalizeSearch(staircase.id);
  const parts = internoParts(unit.interno);
  const compact = query.replace(/^scala\s*/, '').replace(/[\s.]/g, '');
  const unitCodes = parts.flatMap((part) => [part, `${scala}${part}`]);
  if (unitCodes.some((code) => code.startsWith(compact))) {
    return true;
  }
  if (unit.label && normalizeSearch(unit.label).includes(query)) {
    return true;
  }
  if (!personalData || query.length < 2) {
    return false;
  }
  return [...unit.owners, ...unit.occupants].some((person) =>
    normalizeSearch(person.name).includes(query),
  );
}

function matchesStatus(
  unit: BuildingUnit,
  status: StatusFilter,
  summary: LinkSummary | undefined,
  context: ViewContext,
): boolean {
  switch (status) {
    case 'all':
      return true;
    case 'linked':
      return context.diaryLinks && linkTotal(summary) > 0;
    case 'mine':
      return unit.mine;
    case 'to-verify':
      return unit.verification === 'to-verify' || !unit.interno;
    default:
      return context.personalData && unit.occupancy === status;
  }
}

function ownerHint(unit: BuildingUnit): string {
  const [first, ...others] = unit.owners;
  if (!first) {
    return '';
  }
  return others.length ? `${first.name} +${others.length}` : first.name;
}

function ariaLabelFor(
  unit: BuildingUnit,
  staircase: Staircase,
  registry: BuildingRegistry,
  links: number,
  context: ViewContext,
): string {
  // Il nome accessibile ripete il testo visibile nello stesso ordine (WCAG 2.5.3, "label in name").
  const parts = [unitTitle(unit)];
  if (context.personalData && unit.owners.length) {
    parts.push(ownerHint(unit));
  }
  if (context.diaryLinks && links > 0) {
    parts.push(links === 1 ? '1 episodio collegato' : `${links} episodi collegati`);
  }
  parts.push(staircase.label, levelLabel(unit.level, registry.levelNames));
  if (unit.mine) {
    parts.push('il tuo appartamento');
  }
  if (context.personalData) {
    parts.push(buildingLabel(unit.occupancy, 'Altro uso'));
    if (!unit.owners.length) {
      parts.push('proprietari: dato non disponibile');
    }
  }
  if (unit.verification === 'to-verify' || !unit.interno) {
    parts.push('dati da verificare');
  }
  return parts.join(', ');
}

export function visibleStaircases(
  registry: BuildingRegistry,
  filters: BuildingFilters,
): Staircase[] {
  return registry.staircases.filter(
    (staircase) => !filters.staircaseId || staircase.id === filters.staircaseId,
  );
}

/** Piani dall'alto verso il basso coperti dalle scale indicate. */
export function levelsOf(staircases: readonly Staircase[], level: number | null = null): number[] {
  if (!staircases.length) {
    return [];
  }
  const max = Math.max(...staircases.map((staircase) => staircase.maxLevel));
  const min = Math.min(...staircases.map((staircase) => staircase.minLevel));
  const levels: number[] = [];
  for (let current = max; current >= min; current -= 1) {
    if (level === null || current === level) {
      levels.push(current);
    }
  }
  return levels;
}

export function buildUnitViews(
  registry: BuildingRegistry,
  summaries: ReadonlyMap<string, LinkSummary>,
  filters: BuildingFilters,
  context: ViewContext,
): UnitView[] {
  const staircases = new Map(visibleStaircases(registry, filters).map((item) => [item.id, item]));
  const staircaseOrder = registry.staircases.map((staircase) => staircase.id);
  return registry.units
    .filter((unit) => staircases.has(unit.staircaseId))
    .filter((unit) => filters.level === null || unit.level === filters.level)
    .sort(
      (first, second) =>
        staircaseOrder.indexOf(first.staircaseId) - staircaseOrder.indexOf(second.staircaseId) ||
        second.level - first.level ||
        first.order - second.order ||
        first.id.localeCompare(second.id),
    )
    .map((unit) => {
      const staircase = staircases.get(unit.staircaseId) as Staircase;
      const summary = summaries.get(unit.id);
      const links = context.diaryLinks ? linkTotal(summary) : 0;
      return {
        id: unit.id,
        unit,
        label: shortUnitLabel(unit),
        title: unitTitle(unit),
        matches:
          matchesStatus(unit, filters.status, summary, context) &&
          matchesQuery(unit, staircase, filters.query, context.personalData),
        highlight: context.diaryLinks ? highlightOf(summary) : null,
        links,
        mine: unit.mine,
        tone: context.personalData ? unit.occupancy : 'hidden',
        toVerify: unit.verification === 'to-verify' || !unit.interno,
        ownerHint: context.personalData ? ownerHint(unit) : '',
        ariaLabel: ariaLabelFor(unit, staircase, registry, links, context),
      };
    });
}

export function spacesAt(
  registry: BuildingRegistry,
  staircaseId: string | null,
  level: number | null,
): CommonSpace[] {
  return registry.spaces.filter(
    (space) => space.staircaseId === staircaseId && space.level === level,
  );
}

/** Spazi dell'intero edificio: quelli di una singola scala compaiono già nella sua colonna. */
export function generalSpaces(registry: BuildingRegistry, filters: BuildingFilters): CommonSpace[] {
  return registry.spaces.filter(
    (space) =>
      space.staircaseId === null &&
      (filters.level === null || space.level === null || space.level === filters.level),
  );
}

export function relationsOf(registry: BuildingRegistry, id: string): RelatedElement[] {
  const related: RelatedElement[] = [];
  for (const relation of registry.relations) {
    const outgoing = relation.from === id;
    if (!outgoing && relation.to !== id) {
      continue;
    }
    const element = findElement(registry, outgoing ? relation.to : relation.from);
    if (element) {
      related.push({
        element,
        kind: outgoing ? relation.kind : inverseRelation(relation.kind),
        note: relation.note,
        verification: relation.verification,
        source: relation.source,
      });
    }
  }
  const order: RelationKind[] = ['above', 'below', 'beside', 'same-landing'];
  return related.sort((first, second) => order.indexOf(first.kind) - order.indexOf(second.kind));
}

export function linkedEvents(
  registry: BuildingRegistry,
  events: readonly NoiseEvent[],
  targetId: string,
): LinkedEvent[] {
  const byId = new Map(
    events.filter((event) => !event.deletedAt).map((event) => [event.id, event]),
  );
  const linked: LinkedEvent[] = registry.eventLinks
    .filter((link) => link.targetId === targetId && byId.has(link.eventId))
    .map((link) => ({
      event: byId.get(link.eventId) as NoiseEvent,
      relation: link.relation,
      note: link.note,
      derived: false,
    }));
  if (primaryMineUnit(registry)?.id === targetId) {
    const explicitListening = new Set(
      registry.eventLinks
        .filter((link) => link.relation === 'listening')
        .map((link) => link.eventId),
    );
    for (const event of byId.values()) {
      if (!explicitListening.has(event.id)) {
        linked.push({ event, relation: 'listening', note: '', derived: true });
      }
    }
  }
  return linked.sort(
    (first, second) => Date.parse(second.event.startedAt) - Date.parse(first.event.startedAt),
  );
}

export function withEventLink(registry: BuildingRegistry, link: EventLink): BuildingRegistry {
  const exists = registry.eventLinks.some(
    (item) =>
      item.eventId === link.eventId &&
      item.targetId === link.targetId &&
      item.relation === link.relation,
  );
  if (exists) {
    throw new Error('Questo episodio è già collegato con la stessa relazione.');
  }
  return { ...registry, eventLinks: [...registry.eventLinks, link] };
}

export function withoutEventLink(
  registry: BuildingRegistry,
  link: Pick<EventLink, 'eventId' | 'targetId' | 'relation'>,
): BuildingRegistry {
  return {
    ...registry,
    eventLinks: registry.eventLinks.filter(
      (item) =>
        !(
          item.eventId === link.eventId &&
          item.targetId === link.targetId &&
          item.relation === link.relation
        ),
    ),
  };
}

export function withUnit(registry: BuildingRegistry, unit: BuildingUnit): BuildingRegistry {
  return {
    ...registry,
    units: registry.units.map((item) => {
      if (item.id === unit.id) {
        return unit;
      }
      // Un solo "mio" per tipo di unità: l'appartamento del titolare riceve gli episodi non collegati.
      return unit.mine && item.mine && item.kind === unit.kind ? { ...item, mine: false } : item;
    }),
  };
}

export function withSpace(registry: BuildingRegistry, space: CommonSpace): BuildingRegistry {
  return {
    ...registry,
    spaces: registry.spaces.map((item) => (item.id === space.id ? space : item)),
  };
}

/** Una persona per riga; il ruolo indicato dalla fonte può seguire tra parentesi: "Rossi Mario (P/I)". */
export function parsePeople(text: string): PersonEntry[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 20)
    .map((line) => {
      const match = /^(.+?)\s*\(([^()]{1,20})\)$/.exec(line);
      return match
        ? { name: match[1].trim().slice(0, 120), role: match[2].trim() }
        : { name: line.slice(0, 120), role: '' };
    });
}

export function formatPeople(people: readonly PersonEntry[]): string {
  return people
    .map((person) => (person.role ? `${person.name} (${person.role})` : person.name))
    .join('\n');
}

export interface SkeletonStaircase {
  id: string;
  minLevel: number;
  maxLevel: number;
  unitsPerLevel: number;
}

/** Struttura guidata: genera solo le posizioni, con interni e nominativi da verificare. */
export function createSkeleton(
  name: string,
  staircases: readonly SkeletonStaircase[],
): BuildingRegistry {
  const source = 'Creata con la procedura guidata: interni e dati da completare';
  return {
    format: BUILDING_FORMAT,
    version: BUILDING_VERSION,
    name: name.trim() || 'Palazzina',
    updatedAt: new Date().toISOString(),
    notes: '',
    levelNames: [],
    staircases: staircases.map((staircase) => ({
      id: staircase.id,
      label: `Scala ${staircase.id}`,
      minLevel: staircase.minLevel,
      maxLevel: staircase.maxLevel,
      elevator: 'unknown',
      notes: '',
      verification: 'to-verify',
      source,
    })),
    units: staircases.flatMap((staircase) => {
      const units: BuildingUnit[] = [];
      for (let level = Math.max(0, staircase.minLevel); level <= staircase.maxLevel; level += 1) {
        for (let position = 1; position <= staircase.unitsPerLevel; position += 1) {
          units.push({
            id: `${staircase.id}-${level}-${position}`,
            staircaseId: staircase.id,
            level,
            interno: '',
            kind: 'apartment',
            label: '',
            order: position,
            owners: [],
            occupants: [],
            occupancy: 'unknown',
            mine: false,
            notes: '',
            identifiers: [],
            references: [],
            verification: 'to-verify',
            source,
          });
        }
      }
      return units;
    }),
    spaces: [],
    relations: [],
    eventLinks: [],
  };
}
