import { AudioClipMetadata, isAudioClipMetadata } from '../audio/models/audio-clip.model';
import { isNoiseEvent, NoiseEvent } from '../domain/noise-event.model';

export const DOSSIER_ENTRY_KINDS = ['section', 'unit', 'document', 'communication', 'finding'] as const;
export type DossierEntryKind = (typeof DOSSIER_ENTRY_KINDS)[number];

export const DOSSIER_KIND_LABELS: Record<DossierEntryKind, string> = {
  section: 'Nota',
  unit: 'Unità / locale',
  document: 'Documento',
  communication: 'Comunicazione',
  finding: 'Fatto o ipotesi',
};

export const EVIDENCE_STATUSES = [
  'documented',
  'declared',
  'observed',
  'hypothesis',
  'professional',
  'contested',
  'to-verify',
  'missing',
  'resolved',
  'superseded',
] as const;
export type EvidenceStatus = (typeof EVIDENCE_STATUSES)[number];

export const EVIDENCE_STATUS_LABELS: Record<EvidenceStatus, string> = {
  documented: 'Documentato',
  declared: 'Dichiarato da una parte',
  observed: 'Osservato',
  hypothesis: 'Ipotesi tecnica',
  professional: 'Valutazione professionale',
  contested: 'Contestato',
  'to-verify': 'Da verificare',
  missing: 'Documento mancante',
  resolved: 'Risolto',
  superseded: 'Superato',
};

export const UNIT_RELATIONS = ['mine', 'above', 'below', 'side', 'landing', 'common'] as const;
export type UnitRelation = (typeof UNIT_RELATIONS)[number];

export const UNIT_RELATION_LABELS: Record<UnitRelation, string> = {
  mine: 'Il mio appartamento',
  above: 'Sopra',
  below: 'Sotto',
  side: 'Di fianco',
  landing: 'Stesso pianerottolo',
  common: 'Parti comuni e impianti',
};

export const DOSSIER_AREAS = ['overview', 'building', 'analysis', 'legal', 'technical', 'other'] as const;
export type DossierArea = (typeof DOSSIER_AREAS)[number];

export const DOSSIER_AREA_LABELS: Record<DossierArea, string> = {
  overview: 'Panoramica',
  building: 'Edificio e vicini',
  analysis: 'Analisi del rumore',
  legal: 'Legale',
  technical: 'Tecnico',
  other: 'Altro',
};

export interface DossierUnitInfo {
  relation: UnitRelation;
  staircase: string;
  floor: string;
  reference: string;
  codes: string[];
  occupants: string;
  contact: string;
}

export interface DossierFileInfo {
  fileId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  source: string;
}

export interface DossierCommunicationInfo {
  channel: string;
  from: string;
  to: string;
  outcome: string;
}

export interface DossierEntry {
  id: string;
  kind: DossierEntryKind;
  title: string;
  body: string;
  status: EvidenceStatus;
  category: string;
  date?: string;
  tags: string[];
  sourceIds: string[];
  order: number;
  createdAt: string;
  updatedAt: string;
  unit?: DossierUnitInfo;
  file?: DossierFileInfo;
  communication?: DossierCommunicationInfo;
}

export interface DossierShare {
  id: string;
  granteeEmail: string;
  label: string;
  createdAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
}

export type DossierShareState = 'active' | 'expired' | 'revoked';

export interface SharedDossierRef {
  ownerId: string;
  ownerEmail: string | null;
  ownerName: string | null;
  shareId: string;
  label: string;
  createdAt: string;
  expiresAt: string | null;
}

export interface DossierAccessLogRow {
  id: number;
  actorEmail: string;
  action: string;
  target: string | null;
  at: string;
}

export interface SharedDossierSnapshot {
  events: NoiseEvent[];
  clips: AudioClipMetadata[];
  entries: DossierEntry[];
  /** Elementi scartati perché non validi: mostrati per trasparenza, mai corretti in silenzio. */
  rejected: number;
}

/** Stesso formato accettato dalla Function file (chiave di oggetto sicura). */
export const DOSSIER_ID_PATTERN = /^(?!\.{1,2}$)[A-Za-z0-9._-]{1,128}$/;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const SHA256_PATTERN = /^[a-f0-9]{64}$/i;
export const MAX_DOSSIER_FILE_BYTES = 100 * 1024 * 1024;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isBoundedString(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.length <= max;
}

function isStringList(value: unknown, maxItems: number, maxLength: number): value is string[] {
  return (
    Array.isArray(value) &&
    value.length <= maxItems &&
    value.every((item) => typeof item === 'string' && item.length > 0 && item.length <= maxLength)
  );
}

function isTimestamp(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}

function isUnitInfo(value: unknown): value is DossierUnitInfo {
  return (
    isRecord(value) &&
    UNIT_RELATIONS.includes(value['relation'] as UnitRelation) &&
    isBoundedString(value['staircase'], 40) &&
    isBoundedString(value['floor'], 40) &&
    isBoundedString(value['reference'], 80) &&
    isStringList(value['codes'], 20, 80) &&
    isBoundedString(value['occupants'], 300) &&
    isBoundedString(value['contact'], 2000)
  );
}

function isFileInfo(value: unknown): value is DossierFileInfo {
  return (
    isRecord(value) &&
    typeof value['fileId'] === 'string' &&
    DOSSIER_ID_PATTERN.test(value['fileId']) &&
    isBoundedString(value['fileName'], 255) &&
    value['fileName'].length > 0 &&
    isBoundedString(value['mimeType'], 128) &&
    value['mimeType'].length > 0 &&
    typeof value['sizeBytes'] === 'number' &&
    Number.isSafeInteger(value['sizeBytes']) &&
    value['sizeBytes'] > 0 &&
    value['sizeBytes'] <= MAX_DOSSIER_FILE_BYTES &&
    typeof value['sha256'] === 'string' &&
    SHA256_PATTERN.test(value['sha256']) &&
    isBoundedString(value['source'], 500)
  );
}

function isCommunicationInfo(value: unknown): value is DossierCommunicationInfo {
  return (
    isRecord(value) &&
    isBoundedString(value['channel'], 80) &&
    isBoundedString(value['from'], 300) &&
    isBoundedString(value['to'], 300) &&
    isBoundedString(value['outcome'], 4000)
  );
}

export function isDossierEntry(value: unknown): value is DossierEntry {
  if (!isRecord(value)) {
    return false;
  }
  const kind = value['kind'] as DossierEntryKind;
  const baseValid =
    typeof value['id'] === 'string' &&
    DOSSIER_ID_PATTERN.test(value['id']) &&
    DOSSIER_ENTRY_KINDS.includes(kind) &&
    isBoundedString(value['title'], 300) &&
    value['title'].trim().length > 0 &&
    isBoundedString(value['body'], 20000) &&
    EVIDENCE_STATUSES.includes(value['status'] as EvidenceStatus) &&
    isBoundedString(value['category'], 80) &&
    (value['date'] === undefined ||
      (typeof value['date'] === 'string' &&
        ISO_DATE_PATTERN.test(value['date']) &&
        Number.isFinite(Date.parse(value['date'])))) &&
    isStringList(value['tags'], 30, 60) &&
    isStringList(value['sourceIds'], 100, 128) &&
    typeof value['order'] === 'number' &&
    Number.isFinite(value['order']) &&
    isTimestamp(value['createdAt']) &&
    isTimestamp(value['updatedAt']) &&
    (value['unit'] === undefined || isUnitInfo(value['unit'])) &&
    (value['file'] === undefined || isFileInfo(value['file'])) &&
    (value['communication'] === undefined || isCommunicationInfo(value['communication']));
  if (!baseValid) {
    return false;
  }
  if (kind === 'unit') {
    return value['unit'] !== undefined;
  }
  if (kind === 'document') {
    return value['file'] !== undefined;
  }
  if (kind === 'communication') {
    return value['communication'] !== undefined;
  }
  return true;
}

export function createDossierId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

export function normalizeShareEmail(email: string): string {
  const normalized = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    throw new Error('Inserisci un indirizzo email valido per l’invito.');
  }
  return normalized;
}

export function shareState(share: DossierShare, now = new Date()): DossierShareState {
  if (share.revokedAt) {
    return 'revoked';
  }
  if (share.expiresAt && Date.parse(share.expiresAt) <= now.getTime()) {
    return 'expired';
  }
  return 'active';
}

export function sortDossierEntries(entries: readonly DossierEntry[]): DossierEntry[] {
  return [...entries].sort(
    (a, b) =>
      a.order - b.order ||
      (b.date ?? '').localeCompare(a.date ?? '') ||
      a.title.localeCompare(b.title, 'it'),
  );
}

export function unitsByRelation(entries: readonly DossierEntry[]): Record<UnitRelation, DossierEntry[]> {
  const groups = Object.fromEntries(UNIT_RELATIONS.map((relation) => [relation, [] as DossierEntry[]])) as Record<
    UnitRelation,
    DossierEntry[]
  >;
  for (const entry of sortDossierEntries(entries)) {
    if (entry.kind === 'unit' && entry.unit) {
      groups[entry.unit.relation].push(entry);
    }
  }
  return groups;
}

/** Tipi aperti nel browser; gli altri (HTML, Office, ZIP…) vengono solo scaricati. */
export function isPreviewableMimeType(mimeType: string): boolean {
  return /^(application\/pdf|image\/(png|jpeg|webp|gif)|audio\/|video\/(mp4|webm)|text\/(plain|csv|markdown))/.test(
    mimeType,
  );
}

export function parseSharedSnapshot(value: unknown): SharedDossierSnapshot {
  if (!isRecord(value)) {
    throw new Error('Il fascicolo condiviso ha un formato non valido.');
  }
  let rejected = 0;
  const pick = <T>(list: unknown, guard: (item: unknown) => item is T): T[] => {
    if (!Array.isArray(list)) {
      throw new Error('Il fascicolo condiviso ha un formato non valido.');
    }
    return list.filter((item): item is T => {
      const valid = guard(item);
      rejected += valid ? 0 : 1;
      return valid;
    });
  };
  const events = pick(value['events'], isNoiseEvent).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  const clips = pick(value['clips'], isAudioClipMetadata);
  const entries = pick(value['entries'], isDossierEntry);
  return { events, clips, entries, rejected };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(0)} kB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}
