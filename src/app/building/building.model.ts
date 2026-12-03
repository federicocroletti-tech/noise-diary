export const BUILDING_FORMAT = 'noise-diary-building';
export const BUILDING_VERSION = 1;

/** Testo mostrato al posto di un dato assente: i valori mancanti non vengono mai dedotti. */
export const NOT_AVAILABLE = 'Dato non disponibile';
export const TO_VERIFY = 'Da verificare';

/** Provenienza di ogni elemento: risulta da un documento, è dichiarato dal titolare o va verificato. */
export const VERIFICATION_STATES = ['documented', 'declared', 'to-verify'] as const;
export type Verification = (typeof VERIFICATION_STATES)[number];

export const OCCUPANCY_STATES = ['owner-occupied', 'rented', 'vacant', 'other', 'unknown'] as const;
export type Occupancy = (typeof OCCUPANCY_STATES)[number];

export const UNIT_KINDS = ['apartment', 'cellar', 'garage', 'shop', 'office', 'other'] as const;
export type UnitKind = (typeof UNIT_KINDS)[number];

export const SPACE_KINDS = [
  'stairwell',
  'elevator',
  'landing',
  'entrance',
  'technical',
  'cellars',
  'garages',
  'roof',
  'courtyard',
  'other',
] as const;
export type SpaceKind = (typeof SPACE_KINDS)[number];

export const ELEVATOR_STATES = ['yes', 'no', 'unknown'] as const;
export type ElevatorState = (typeof ELEVATOR_STATES)[number];

/** Posizione di `to` rispetto a `from`. */
export const RELATION_KINDS = ['above', 'below', 'beside', 'same-landing'] as const;
export type RelationKind = (typeof RELATION_KINDS)[number];

/**
 * Collegamento esplicito tra un episodio del diario e un elemento della palazzina.
 * `suspected-source` resta un'ipotesi dichiarata dall'utente: l'app non attribuisce i rumori.
 */
export const EVENT_LINK_RELATIONS = ['listening', 'suspected-source', 'mentioned'] as const;
export type EventLinkRelation = (typeof EVENT_LINK_RELATIONS)[number];

export const REFERENCE_KINDS = ['report', 'intervention', 'document', 'other'] as const;
export type ReferenceKind = (typeof REFERENCE_KINDS)[number];

export interface PersonEntry {
  /** Nominativo così come riportato nella fonte. */
  name: string;
  /** Ruolo indicato dalla fonte (es. P/I, PR, IN); vuoto se non indicato. */
  role: string;
}

/** Codice di riferimento utile a ritrovare l'unità nei documenti (posizione contatori, codice riparto…). */
export interface Identifier {
  label: string;
  value: string;
}

/** Segnalazione, intervento o documento esterno all'app, registrato come riferimento testuale. */
export interface BuildingReference {
  id: string;
  kind: ReferenceKind;
  title: string;
  /** AAAA-MM-GG oppure vuoto. */
  date: string;
  note: string;
  source: string;
}

export interface Staircase {
  id: string;
  label: string;
  minLevel: number;
  maxLevel: number;
  elevator: ElevatorState;
  notes: string;
  verification: Verification;
  source: string;
}

export interface BuildingUnit {
  id: string;
  staircaseId: string;
  level: number;
  /** Numero interno come nei documenti (es. 12, 68-69, 77bis); vuoto se da verificare. */
  interno: string;
  kind: UnitKind;
  /** Etichetta aggiuntiva facoltativa (es. Mansarda). */
  label: string;
  /** Ordine sul pianerottolo, usato da vista 2D e 3D. */
  order: number;
  owners: PersonEntry[];
  occupants: PersonEntry[];
  occupancy: Occupancy;
  /** Unità del titolare del diario. */
  mine: boolean;
  notes: string;
  identifiers: Identifier[];
  references: BuildingReference[];
  verification: Verification;
  source: string;
}

export interface CommonSpace {
  id: string;
  label: string;
  kind: SpaceKind;
  /** `null` se riguarda l'intero edificio. */
  staircaseId: string | null;
  /** `null` se riguarda più piani o il piano non è indicato. */
  level: number | null;
  notes: string;
  references: BuildingReference[];
  verification: Verification;
  source: string;
}

export interface ElementRelation {
  from: string;
  to: string;
  kind: RelationKind;
  note: string;
  verification: Verification;
  source: string;
}

export interface EventLink {
  eventId: string;
  /** ID di un'unità o di uno spazio comune. */
  targetId: string;
  relation: EventLinkRelation;
  note: string;
  linkedAt: string;
}

export interface LevelName {
  level: number;
  label: string;
}

/** Corpo con appartamenti, vano scala o altra parte (scale non censite, collegamenti). */
export const FOOTPRINT_KINDS = ['units', 'core', 'other'] as const;
export type FootprintKind = (typeof FOOTPRINT_KINDS)[number];

/**
 * Corpo di fabbrica rettangolare della pianta reale. Misure in metri negli assi dell'edificio:
 * x lungo il fronte principale, y verso l'interno; l'origine è libera.
 */
export interface FootprintBlock {
  id: string;
  label: string;
  kind: FootprintKind;
  /** Scala censita a cui appartiene; `null` per parti fuori dall'anagrafe. */
  staircaseId: string | null;
  x: number;
  y: number;
  w: number;
  d: number;
  minLevel: number;
  maxLevel: number;
  /** Unità che la planimetria colloca in questo corpo; le altre della scala vengono distribuite. */
  unitIds: string[];
  /** Direzione in cui affiancare le unità di un piano; `auto` = lungo il lato più lungo. */
  split: FootprintSplit;
}

export const FOOTPRINT_SPLITS = ['auto', 'x', 'y'] as const;
export type FootprintSplit = (typeof FOOTPRINT_SPLITS)[number];

/** Forma reale della palazzina, ricavata da planimetrie o catasto. */
export interface BuildingGeometry {
  /** Direzione del nord, in gradi in senso orario rispetto all'asse −y dell'edificio. */
  northAngle: number;
  /** Altezza di interpiano in metri. */
  floorHeight: number;
  blocks: FootprintBlock[];
  verification: Verification;
  source: string;
}

export interface BuildingRegistry {
  format: typeof BUILDING_FORMAT;
  version: typeof BUILDING_VERSION;
  name: string;
  updatedAt: string;
  notes: string;
  levelNames: LevelName[];
  staircases: Staircase[];
  units: BuildingUnit[];
  spaces: CommonSpace[];
  relations: ElementRelation[];
  eventLinks: EventLink[];
  /** Facoltativa: senza, la vista 3D resta schematica. */
  geometry?: BuildingGeometry;
}

export type BuildingElement =
  | { type: 'unit'; id: string; unit: BuildingUnit }
  | { type: 'space'; id: string; space: CommonSpace };

export const MIN_LEVEL = -10;
export const MAX_LEVEL = 200;
const SHORT_TEXT = 120;
const SOURCE_TEXT = 300;
const LONG_TEXT = 2000;
const ELEMENT_ID = /^[A-Za-z0-9][\w.-]{0,59}$/;
const STAIRCASE_ID = /^[A-Za-z0-9][\w-]{0,19}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isText(value: unknown, max: number, required = false): value is string {
  return typeof value === 'string' && value.length <= max && (!required || value.trim() !== '');
}

function isLevel(value: unknown): value is number {
  return (
    Number.isInteger(value) && (value as number) >= MIN_LEVEL && (value as number) <= MAX_LEVEL
  );
}

function isOneOf<T extends string>(values: readonly T[], value: unknown): value is T {
  return values.includes(value as T);
}

function isList<T>(
  value: unknown,
  max: number,
  item: (entry: unknown) => entry is T,
): value is T[] {
  return Array.isArray(value) && value.length <= max && value.every(item);
}

function isPerson(value: unknown): value is PersonEntry {
  return isRecord(value) && isText(value['name'], SHORT_TEXT, true) && isText(value['role'], 20);
}

function isIdentifier(value: unknown): value is Identifier {
  return (
    isRecord(value) && isText(value['label'], 60, true) && isText(value['value'], SHORT_TEXT, true)
  );
}

function isReference(value: unknown): value is BuildingReference {
  return (
    isRecord(value) &&
    typeof value['id'] === 'string' &&
    ELEMENT_ID.test(value['id']) &&
    isOneOf(REFERENCE_KINDS, value['kind']) &&
    isText(value['title'], 200, true) &&
    (value['date'] === '' || (typeof value['date'] === 'string' && DATE.test(value['date']))) &&
    isText(value['note'], LONG_TEXT) &&
    isText(value['source'], SOURCE_TEXT)
  );
}

function hasProvenance(value: Record<string, unknown>): boolean {
  return (
    isOneOf(VERIFICATION_STATES, value['verification']) && isText(value['source'], SOURCE_TEXT)
  );
}

function isStaircase(value: unknown): value is Staircase {
  return (
    isRecord(value) &&
    typeof value['id'] === 'string' &&
    STAIRCASE_ID.test(value['id']) &&
    isText(value['label'], SHORT_TEXT, true) &&
    isLevel(value['minLevel']) &&
    isLevel(value['maxLevel']) &&
    (value['minLevel'] as number) <= (value['maxLevel'] as number) &&
    isOneOf(ELEVATOR_STATES, value['elevator']) &&
    isText(value['notes'], LONG_TEXT) &&
    hasProvenance(value)
  );
}

function isUnit(value: unknown): value is BuildingUnit {
  return (
    isRecord(value) &&
    typeof value['id'] === 'string' &&
    ELEMENT_ID.test(value['id']) &&
    typeof value['staircaseId'] === 'string' &&
    isLevel(value['level']) &&
    isText(value['interno'], 20) &&
    isOneOf(UNIT_KINDS, value['kind']) &&
    isText(value['label'], SHORT_TEXT) &&
    Number.isInteger(value['order']) &&
    isList(value['owners'], 20, isPerson) &&
    isList(value['occupants'], 20, isPerson) &&
    isOneOf(OCCUPANCY_STATES, value['occupancy']) &&
    typeof value['mine'] === 'boolean' &&
    isText(value['notes'], LONG_TEXT) &&
    isList(value['identifiers'], 20, isIdentifier) &&
    isList(value['references'], 200, isReference) &&
    hasProvenance(value)
  );
}

function isSpace(value: unknown): value is CommonSpace {
  return (
    isRecord(value) &&
    typeof value['id'] === 'string' &&
    ELEMENT_ID.test(value['id']) &&
    isText(value['label'], SHORT_TEXT, true) &&
    isOneOf(SPACE_KINDS, value['kind']) &&
    (value['staircaseId'] === null || typeof value['staircaseId'] === 'string') &&
    (value['level'] === null || isLevel(value['level'])) &&
    isText(value['notes'], LONG_TEXT) &&
    isList(value['references'], 200, isReference) &&
    hasProvenance(value)
  );
}

function isRelation(value: unknown): value is ElementRelation {
  return (
    isRecord(value) &&
    typeof value['from'] === 'string' &&
    typeof value['to'] === 'string' &&
    value['from'] !== value['to'] &&
    isOneOf(RELATION_KINDS, value['kind']) &&
    isText(value['note'], LONG_TEXT) &&
    hasProvenance(value)
  );
}

function isEventLink(value: unknown): value is EventLink {
  return (
    isRecord(value) &&
    isText(value['eventId'], 200, true) &&
    typeof value['targetId'] === 'string' &&
    isOneOf(EVENT_LINK_RELATIONS, value['relation']) &&
    isText(value['note'], LONG_TEXT) &&
    typeof value['linkedAt'] === 'string' &&
    Number.isFinite(Date.parse(value['linkedAt']))
  );
}

function isLevelName(value: unknown): value is LevelName {
  return isRecord(value) && isLevel(value['level']) && isText(value['label'], 60, true);
}

function unique(values: readonly string[]): boolean {
  return new Set(values).size === values.length;
}

function isMeasure(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function isFootprintBlock(value: unknown): value is FootprintBlock {
  return (
    isRecord(value) &&
    typeof value['id'] === 'string' &&
    ELEMENT_ID.test(value['id']) &&
    isText(value['label'], SHORT_TEXT) &&
    isOneOf(FOOTPRINT_KINDS, value['kind']) &&
    (value['staircaseId'] === null || typeof value['staircaseId'] === 'string') &&
    isMeasure(value['x'], -2000, 2000) &&
    isMeasure(value['y'], -2000, 2000) &&
    isMeasure(value['w'], 0.1, 2000) &&
    isMeasure(value['d'], 0.1, 2000) &&
    isLevel(value['minLevel']) &&
    isLevel(value['maxLevel']) &&
    (value['minLevel'] as number) <= (value['maxLevel'] as number) &&
    isList(value['unitIds'], 500, (id): id is string => typeof id === 'string') &&
    isOneOf(FOOTPRINT_SPLITS, value['split'])
  );
}

function isGeometry(value: unknown): value is BuildingGeometry {
  return (
    isRecord(value) &&
    isMeasure(value['northAngle'], -360, 360) &&
    isMeasure(value['floorHeight'], 2, 10) &&
    isList(value['blocks'], 300, isFootprintBlock) &&
    hasProvenance(value)
  );
}

/** Corpi con ID unici, scale esistenti e unità assegnate una sola volta, al corpo della loro scala. */
function isGeometryConsistent(
  geometry: BuildingGeometry,
  staircases: ReadonlyMap<string, Staircase>,
  units: ReadonlyMap<string, BuildingUnit>,
): boolean {
  const assigned = geometry.blocks.flatMap((block) => block.unitIds);
  return (
    unique(geometry.blocks.map((block) => block.id)) &&
    unique(assigned) &&
    geometry.blocks.every(
      (block) =>
        (block.staircaseId === null || staircases.has(block.staircaseId)) &&
        (block.kind === 'units' || block.unitIds.length === 0) &&
        block.unitIds.every((id) => {
          const unit = units.get(id);
          return (
            !!unit &&
            unit.staircaseId === block.staircaseId &&
            unit.level >= block.minLevel &&
            unit.level <= block.maxLevel
          );
        }),
    )
  );
}

/** Coerenza tra le parti: ID unici, scale esistenti, piani entro la scala, collegamenti verso elementi presenti. */
function isConsistent(registry: BuildingRegistry): boolean {
  const staircases = new Map(registry.staircases.map((item) => [item.id, item]));
  const elementIds = [
    ...registry.units.map((unit) => unit.id),
    ...registry.spaces.map((space) => space.id),
  ];
  const elements = new Set(elementIds);
  const linkKeys = registry.eventLinks.map(
    (link) => `${link.eventId}|${link.targetId}|${link.relation}`,
  );
  return (
    staircases.size === registry.staircases.length &&
    unique(elementIds) &&
    unique(registry.levelNames.map((name) => String(name.level))) &&
    registry.units.every((unit) => {
      const staircase = staircases.get(unit.staircaseId);
      return (
        !!staircase &&
        unit.level >= staircase.minLevel &&
        unit.level <= staircase.maxLevel &&
        unique(unit.references.map((reference) => reference.id))
      );
    }) &&
    registry.spaces.every(
      (space) =>
        (space.staircaseId === null || staircases.has(space.staircaseId)) &&
        unique(space.references.map((reference) => reference.id)),
    ) &&
    registry.relations.every(
      (relation) => elements.has(relation.from) && elements.has(relation.to),
    ) &&
    registry.eventLinks.every((link) => elements.has(link.targetId)) &&
    unique(linkKeys) &&
    (!registry.geometry ||
      isGeometryConsistent(
        registry.geometry,
        staircases,
        new Map(registry.units.map((unit) => [unit.id, unit])),
      ))
  );
}

export function isBuildingRegistry(value: unknown): value is BuildingRegistry {
  return (
    isRecord(value) &&
    value['format'] === BUILDING_FORMAT &&
    value['version'] === BUILDING_VERSION &&
    isText(value['name'], SHORT_TEXT, true) &&
    typeof value['updatedAt'] === 'string' &&
    Number.isFinite(Date.parse(value['updatedAt'])) &&
    isText(value['notes'], LONG_TEXT * 2) &&
    isList(value['levelNames'], 250, isLevelName) &&
    isList(value['staircases'], 30, isStaircase) &&
    (value['staircases'] as unknown[]).length >= 1 &&
    isList(value['units'], 2000, isUnit) &&
    isList(value['spaces'], 500, isSpace) &&
    isList(value['relations'], 5000, isRelation) &&
    isList(value['eventLinks'], 5000, isEventLink) &&
    (value['geometry'] === undefined || isGeometry(value['geometry'])) &&
    isConsistent(value as unknown as BuildingRegistry)
  );
}

function orDefault(value: unknown, fallback: unknown = ''): unknown {
  return value === undefined || value === null ? fallback : value;
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function normalizePerson(value: unknown): unknown {
  if (typeof value === 'string') {
    return { name: value.trim(), role: '' };
  }
  return isRecord(value) ? { ...value, role: orDefault(value['role']) } : value;
}

function normalizeReferences(value: unknown): unknown[] {
  return list(value).map((reference, index) =>
    isRecord(reference)
      ? {
          ...reference,
          id: orDefault(reference['id'], `rif-${index + 1}`),
          kind: orDefault(reference['kind'], 'other'),
          date: orDefault(reference['date']),
          note: orDefault(reference['note']),
          source: orDefault(reference['source']),
        }
      : reference,
  );
}

function provenanceDefaults(value: Record<string, unknown>): Record<string, unknown> {
  return {
    verification: orDefault(value['verification'], 'to-verify'),
    source: orDefault(value['source']),
  };
}

function normalizeGeometry(value: unknown): unknown {
  if (value === undefined || value === null) {
    return undefined;
  }
  return isRecord(value)
    ? {
        ...value,
        northAngle: orDefault(value['northAngle'], 0),
        floorHeight: orDefault(value['floorHeight'], 3),
        blocks: list(value['blocks']).map((block) =>
          isRecord(block)
            ? {
                ...block,
                label: orDefault(block['label']),
                staircaseId: orDefault(block['staircaseId'], null),
                kind: orDefault(block['kind'], block['staircaseId'] ? 'units' : 'other'),
                unitIds: list(block['unitIds']),
                split: orDefault(block['split'], 'auto'),
              }
            : block,
        ),
        ...provenanceDefaults(value),
      }
    : value;
}

/** Completa i campi facoltativi (file preparati a mano o versioni compatibili) e valida. */
export function normalizeBuilding(value: unknown): BuildingRegistry | null {
  if (!isRecord(value)) {
    return null;
  }
  const candidate = {
    ...value,
    name: orDefault(value['name'], 'Palazzina'),
    updatedAt:
      typeof value['updatedAt'] === 'string' ? value['updatedAt'] : new Date().toISOString(),
    notes: orDefault(value['notes']),
    levelNames: list(value['levelNames']),
    staircases: list(value['staircases']).map((item) =>
      isRecord(item)
        ? {
            ...item,
            label: orDefault(item['label'], `Scala ${String(item['id'] ?? '')}`),
            elevator: orDefault(item['elevator'], 'unknown'),
            notes: orDefault(item['notes']),
            ...provenanceDefaults(item),
          }
        : item,
    ),
    units: list(value['units']).map((item, index) =>
      isRecord(item)
        ? {
            ...item,
            interno:
              typeof item['interno'] === 'number'
                ? String(item['interno'])
                : orDefault(item['interno']),
            kind: orDefault(item['kind'], 'apartment'),
            label: orDefault(item['label']),
            order: orDefault(item['order'], index),
            owners: list(item['owners']).map(normalizePerson),
            occupants: list(item['occupants']).map(normalizePerson),
            occupancy: orDefault(item['occupancy'], 'unknown'),
            mine: orDefault(item['mine'], false),
            notes: orDefault(item['notes']),
            identifiers: list(item['identifiers']),
            references: normalizeReferences(item['references']),
            ...provenanceDefaults(item),
          }
        : item,
    ),
    spaces: list(value['spaces']).map((item) =>
      isRecord(item)
        ? {
            ...item,
            kind: orDefault(item['kind'], 'other'),
            staircaseId: orDefault(item['staircaseId'], null),
            level: orDefault(item['level'], null),
            notes: orDefault(item['notes']),
            references: normalizeReferences(item['references']),
            ...provenanceDefaults(item),
          }
        : item,
    ),
    relations: list(value['relations']).map((item) =>
      isRecord(item)
        ? { ...item, note: orDefault(item['note']), ...provenanceDefaults(item) }
        : item,
    ),
    eventLinks: list(value['eventLinks']).map((item) =>
      isRecord(item) ? { ...item, note: orDefault(item['note']) } : item,
    ),
    geometry: normalizeGeometry(value['geometry']),
  };
  if (candidate.geometry === undefined) {
    delete (candidate as Record<string, unknown>)['geometry'];
  }
  return isBuildingRegistry(candidate) ? candidate : null;
}

export function parseBuilding(json: string): BuildingRegistry {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    throw new Error('Il file non contiene JSON valido.');
  }
  const registry = normalizeBuilding(value);
  if (!registry) {
    throw new Error(
      'Il file non è una palazzina di Diario Rumore valida: controlla scale, piani, unità e collegamenti.',
    );
  }
  return registry;
}

export function findElement(
  registry: BuildingRegistry | null,
  id: string | null,
): BuildingElement | null {
  if (!registry || !id) {
    return null;
  }
  const unit = registry.units.find((item) => item.id === id);
  if (unit) {
    return { type: 'unit', id, unit };
  }
  const space = registry.spaces.find((item) => item.id === id);
  return space ? { type: 'space', id, space } : null;
}

const LABELS: Readonly<Record<string, string>> = {
  documented: 'Documentato',
  declared: 'Dichiarato',
  'to-verify': TO_VERIFY,
  'owner-occupied': 'Abitato dal proprietario',
  rented: 'In locazione',
  vacant: 'Libero',
  unknown: NOT_AVAILABLE,
  apartment: 'Appartamento',
  cellar: 'Cantina',
  garage: 'Box',
  shop: 'Negozio',
  office: 'Ufficio',
  stairwell: 'Vano scala',
  elevator: 'Ascensore',
  landing: 'Pianerottolo',
  entrance: 'Ingresso o androne',
  technical: 'Locale tecnico',
  cellars: 'Cantine',
  garages: 'Box o autorimessa',
  roof: 'Copertura',
  courtyard: 'Cortile',
  above: 'Sopra',
  below: 'Sotto',
  beside: 'Di fianco',
  'same-landing': 'Stesso pianerottolo',
  listening: 'Ascolto: rumore percepito qui',
  'suspected-source': 'Ipotesi di provenienza (non accertata)',
  mentioned: 'Citato nell’episodio',
  report: 'Segnalazione',
  intervention: 'Intervento',
  document: 'Documento',
  yes: 'Presente',
  no: 'Assente',
};

/** Etichetta italiana di stati e tipi; il significato di `other` dipende dal contesto. */
export function buildingLabel(value: string, otherLabel = 'Altro'): string {
  return value === 'other' ? otherLabel : (LABELS[value] ?? value);
}

export function levelLabel(level: number, names: readonly LevelName[] = []): string {
  const custom = names.find((name) => name.level === level);
  if (custom) {
    return custom.label;
  }
  if (level < 0) {
    return `${-level}° interrato`;
  }
  return level === 0 ? 'Piano terra' : `${level}° piano`;
}

export function shortUnitLabel(unit: Pick<BuildingUnit, 'interno'>): string {
  return unit.interno ? `Int. ${unit.interno}` : 'Int. ?';
}

export function unitTitle(unit: Pick<BuildingUnit, 'interno' | 'label'>): string {
  const base = unit.interno ? `Interno ${unit.interno}` : `Interno ${TO_VERIFY.toLowerCase()}`;
  return unit.label ? `${base} · ${unit.label}` : base;
}

/** Posizione vista dall'altro capo della relazione. */
export function inverseRelation(kind: RelationKind): RelationKind {
  if (kind === 'above') {
    return 'below';
  }
  return kind === 'below' ? 'above' : kind;
}
