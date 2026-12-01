export const NOISE_EVENT_TYPES = [
  'HUM',
  'VIBRATION',
  'IMPACT',
  'DRAGGING',
  'MUSIC',
  'VOICES',
  'SYSTEM',
  'APPLIANCE',
  'TRAFFIC',
  'UNKNOWN',
  'OTHER',
] as const;

export type NoiseEventType = (typeof NOISE_EVENT_TYPES)[number];
export const EVENT_STATUSES = [
  'draft',
  'complete',
  'to-review',
  'corrected',
  'exported',
  'archived',
] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];
export const CONTINUITY_TYPES = [
  'continuous',
  'intermittent',
  'impulsive',
  'periodic',
  'variable',
  'unknown',
] as const;
export type ContinuityType = (typeof CONTINUITY_TYPES)[number];
export const PERCEIVED_EFFECTS = [
  'awakening',
  'difficulty-falling-asleep',
  'activity-interruption',
  'vibration-perceived',
  'concentration-difficulty',
  'simple-observation',
  'other',
] as const;
export type PerceivedEffect = (typeof PERCEIVED_EFFECTS)[number];

export const DATA_PROVENANCE_CLASSES = [
  'USER_DECLARED',
  'DEVICE_METADATA',
  'ORIGINAL_FILE',
  'SYSTEM_CALCULATED',
  'EXTERNAL_SOURCE',
  'AI_HYPOTHESIS',
  'PROFESSIONAL_ASSESSMENT',
  'UNAVAILABLE',
  'NOT_VERIFIED',
] as const;
export type DataProvenanceClass = (typeof DATA_PROVENANCE_CLASSES)[number];

export interface ProvenanceRecord {
  field: string;
  classification: DataProvenanceClass;
  source?: string;
  recordedAt: string;
  note?: string;
}

export interface FrequencyBand {
  label: string;
  amplitude: number;
}

export interface AudioAttachment {
  id: string;
  eventId: string;
  kind: 'recording' | 'background' | 'analysis';
  fileName: string;
  mimeType: string;
  createdAt: string;
  sizeBytes: number;
  durationSeconds?: number;
  note?: string;
}

export interface BackgroundRecording {
  id: string;
  eventId: string;
  startedAt: string;
  endedAt: string;
  durationSeconds: number;
  sampleRate: number;
  fileName: string;
  note: string;
}

export interface AudioAnalysis {
  id: string;
  eventId: string;
  createdAt: string;
  sampleRate: number;
  dominantFrequencies: number[];
  bands: FrequencyBand[];
  notes: string;
}

export interface ExternalMeasurement {
  id: string;
  eventId: string;
  sourceName: string;
  importedAt: string;
  rawSummary: string;
  isInformativeOnly: true;
}

export interface DeviceInformation {
  id: string;
  userAgent: string;
  platform: string;
  microphoneModel?: string;
  sampleRate?: number;
}

export interface ExportRecord {
  id: string;
  exportedAt: string;
  fileName: string;
  recordCount: number;
  fileSizeBytes: number;
}

export interface ApplicationSettings {
  locale: 'it' | 'en';
  privacyMode: 'strict' | 'balanced';
  defaultRoom: string;
  reminderEnabled: boolean;
}

export interface AuditEvent {
  id: string;
  createdAt: string;
  action: string;
  description: string;
}

export interface NoiseEventCorrection {
  changedAt: string;
  reason: string;
  previousSnapshot: string;
}

export interface NoiseEvent {
  id: string;
  startedAt: string;
  endedAt?: string;
  duration?: number;
  createdAt: string;
  updatedAt: string;
  locationLabel: string;
  room: string;
  microphonePosition?: string;
  planX?: number;
  planY?: number;
  /** Locale della planimetria su cui è espresso il punto di origine percepita (planX/planY). */
  planId?: string;
  /** Posizione di ascolto o registrazione: dove si trovava chi annota, in frazioni della piantina. */
  listenX?: number;
  listenY?: number;
  /** Piano della piantina su cui è espressa la posizione di ascolto (listenX/listenY). */
  listenPlanId?: string;
  windowsState?: string;
  doorsState?: string;
  eventType: NoiseEventType;
  continuityType: ContinuityType;
  perceivedIntensity: number | null;
  perceivedEffects: PerceivedEffect[];
  suspectedSource: string;
  description: string;
  notes: string;
  witnessesCount?: number;
  status: EventStatus;
  tags: string[];
  attachmentIds: string[];
  backgroundRecordingId?: string;
  deletedAt?: string;
  correctionHistory?: NoiseEventCorrection[];
  provenance?: ProvenanceRecord[];
}

export interface NoiseEventDraft {
  locationLabel: string;
  room: string;
  planX?: number;
  planY?: number;
  planId?: string;
  listenX?: number;
  listenY?: number;
  listenPlanId?: string;
  eventType: NoiseEventType;
  continuityType: ContinuityType;
  perceivedIntensity: number;
  suspectedSource: string;
  description: string;
  notes: string;
  tags: string;
  perceivedEffects: PerceivedEffect;
  startedAt: string;
  durationMinutes: number | null;
  status: EventStatus;
  windowsState: string;
  doorsState: string;
  microphonePosition: string;
}

type NoiseEventCandidate = { [K in keyof NoiseEvent]?: unknown };

function isCorrectionHistory(value: unknown): value is NoiseEventCorrection[] {
  return (
    Array.isArray(value) &&
    value.every((entry) => {
      if (
        entry === null ||
        typeof entry !== 'object' ||
        !('changedAt' in entry) ||
        typeof entry.changedAt !== 'string' ||
        !Number.isFinite(Date.parse(entry.changedAt)) ||
        !('reason' in entry) ||
        typeof entry.reason !== 'string' ||
        !entry.reason.trim() ||
        !('previousSnapshot' in entry) ||
        typeof entry.previousSnapshot !== 'string'
      ) {
        return false;
      }
      try {
        return isNoiseEvent(JSON.parse(entry.previousSnapshot) as unknown);
      } catch {
        return false;
      }
    })
  );
}

function isProvenanceRecord(value: unknown): value is ProvenanceRecord {
  if (value === null || typeof value !== 'object') {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    typeof record['field'] === 'string' &&
    record['field'].length > 0 &&
    typeof record['classification'] === 'string' &&
    DATA_PROVENANCE_CLASSES.includes(record['classification'] as DataProvenanceClass) &&
    (record['source'] === undefined || typeof record['source'] === 'string') &&
    typeof record['recordedAt'] === 'string' &&
    Number.isFinite(Date.parse(record['recordedAt'])) &&
    (record['note'] === undefined || typeof record['note'] === 'string')
  );
}

export function isNoiseEvent(value: unknown): value is NoiseEvent {
  if (value === null || typeof value !== 'object') {
    return false;
  }
  const event = value as NoiseEventCandidate;
  return (
    typeof event.id === 'string' &&
    event.id.length > 0 &&
    typeof event.startedAt === 'string' &&
    Number.isFinite(Date.parse(event.startedAt)) &&
    (event.endedAt === undefined ||
      (typeof event.endedAt === 'string' && Number.isFinite(Date.parse(event.endedAt)))) &&
    typeof event.createdAt === 'string' &&
    Number.isFinite(Date.parse(event.createdAt)) &&
    typeof event.updatedAt === 'string' &&
    Number.isFinite(Date.parse(event.updatedAt)) &&
    typeof event.locationLabel === 'string' &&
    typeof event.room === 'string' &&
    (event.microphonePosition === undefined || typeof event.microphonePosition === 'string') &&
    (event.planX === undefined ||
      (typeof event.planX === 'number' && event.planX >= 0 && event.planX <= 1)) &&
    (event.planY === undefined ||
      (typeof event.planY === 'number' && event.planY >= 0 && event.planY <= 1)) &&
    (event.planId === undefined || typeof event.planId === 'string') &&
    (event.listenX === undefined ||
      (typeof event.listenX === 'number' && event.listenX >= 0 && event.listenX <= 1)) &&
    (event.listenY === undefined ||
      (typeof event.listenY === 'number' && event.listenY >= 0 && event.listenY <= 1)) &&
    (event.listenPlanId === undefined || typeof event.listenPlanId === 'string') &&
    (event.windowsState === undefined || typeof event.windowsState === 'string') &&
    (event.doorsState === undefined || typeof event.doorsState === 'string') &&
    typeof event.eventType === 'string' &&
    NOISE_EVENT_TYPES.includes(event.eventType as NoiseEventType) &&
    typeof event.continuityType === 'string' &&
    CONTINUITY_TYPES.includes(event.continuityType as ContinuityType) &&
    (event.perceivedIntensity === null ||
      (typeof event.perceivedIntensity === 'number' &&
        Number.isInteger(event.perceivedIntensity) &&
        event.perceivedIntensity >= 1 &&
        event.perceivedIntensity <= 5)) &&
    Array.isArray(event.perceivedEffects) &&
    event.perceivedEffects.every(
      (effect) =>
        typeof effect === 'string' && PERCEIVED_EFFECTS.includes(effect as PerceivedEffect),
    ) &&
    typeof event.suspectedSource === 'string' &&
    /ipotesi/i.test(event.suspectedSource) &&
    typeof event.description === 'string' &&
    typeof event.notes === 'string' &&
    (event.duration === undefined ||
      (typeof event.duration === 'number' &&
        Number.isFinite(event.duration) &&
        event.duration > 0)) &&
    (event.witnessesCount === undefined ||
      (typeof event.witnessesCount === 'number' &&
        Number.isInteger(event.witnessesCount) &&
        event.witnessesCount >= 0)) &&
    typeof event.status === 'string' &&
    EVENT_STATUSES.includes(event.status as EventStatus) &&
    Array.isArray(event.tags) &&
    event.tags.every((tag) => typeof tag === 'string') &&
    Array.isArray(event.attachmentIds) &&
    event.attachmentIds.every((id) => typeof id === 'string') &&
    (event.backgroundRecordingId === undefined ||
      typeof event.backgroundRecordingId === 'string') &&
    (event.deletedAt === undefined ||
      (typeof event.deletedAt === 'string' && Number.isFinite(Date.parse(event.deletedAt)))) &&
    (event.correctionHistory === undefined || isCorrectionHistory(event.correctionHistory)) &&
    (event.provenance === undefined ||
      (Array.isArray(event.provenance) && event.provenance.every(isProvenanceRecord)))
  );
}
