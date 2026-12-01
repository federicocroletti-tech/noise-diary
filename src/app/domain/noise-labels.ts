import {
  CONTINUITY_TYPES,
  EVENT_STATUSES,
  EventStatus,
  NOISE_EVENT_TYPES,
  NoiseEvent,
  NoiseEventType,
  PERCEIVED_EFFECTS,
} from './noise-event.model';

export const CHOICE_LABELS: Readonly<Record<string, string>> = {
  HUM: 'Ronzio',
  VIBRATION: 'Vibrazione',
  IMPACT: 'Impatto',
  DRAGGING: 'Trascinamento',
  MUSIC: 'Musica',
  VOICES: 'Voci',
  SYSTEM: 'Impianto',
  APPLIANCE: 'Elettrodomestico',
  TRAFFIC: 'Traffico',
  UNKNOWN: 'Non identificato',
  OTHER: 'Altro',
  continuous: 'Continuo',
  intermittent: 'Intermittente',
  impulsive: 'Impulsivo',
  periodic: 'Periodico',
  variable: 'Variabile',
  unknown: 'Non specificato',
  draft: 'Bozza',
  complete: 'Completo',
  'to-review': 'Da verificare',
  corrected: 'Corretto',
  exported: 'Esportato',
  archived: 'Archiviato',
  awakening: 'Risveglio',
  'difficulty-falling-asleep': 'Difficoltà ad addormentarsi',
  'activity-interruption': 'Interruzione attività',
  'vibration-perceived': 'Vibrazione percepita',
  'concentration-difficulty': 'Difficoltà di concentrazione',
  'simple-observation': 'Sola osservazione',
  other: 'Altro',
};

export function labelFor(value: string): string {
  return CHOICE_LABELS[value] ?? value;
}

export const EVENT_TYPE_OPTIONS: readonly NoiseEventType[] = NOISE_EVENT_TYPES;
export const CONTINUITY_OPTIONS = CONTINUITY_TYPES;
export const STATUS_OPTIONS = EVENT_STATUSES;
export const EFFECT_OPTIONS = PERCEIVED_EFFECTS;
export const OPENING_STATE_OPTIONS: readonly string[] = ['Aperta', 'Socchiusa', 'Chiusa', 'Non so'];

const INTENSITY_LABELS: Readonly<Record<number, string>> = {
  1: 'Molto lieve',
  2: 'Lieve',
  3: 'Moderata',
  4: 'Forte',
  5: 'Molto forte',
};

export function intensityLabel(value: number | null): string {
  return value === null ? 'Non indicata' : (INTENSITY_LABELS[value] ?? `${value}/5`);
}

export type StatusTone = 'neutral' | 'info' | 'success' | 'warning' | 'muted';

const STATUS_TONES: Readonly<Record<EventStatus, StatusTone>> = {
  draft: 'neutral',
  complete: 'success',
  'to-review': 'warning',
  corrected: 'info',
  exported: 'info',
  archived: 'muted',
};

export function statusTone(status: EventStatus): StatusTone {
  return STATUS_TONES[status] ?? 'neutral';
}

/** La sorgente è sempre salvata come ipotesi: in tabella si mostra senza il suffisso ripetuto. */
export function sourceWithoutHypothesis(value: string): string {
  const trimmed = value.replace(/\s*\(ipotesi\)\s*$/i, '').trim();
  return /^non (specificata|identificata)$/i.test(trimmed) ? '' : trimmed;
}

export function formatDurationSeconds(seconds: number | undefined): string {
  if (seconds === undefined || !Number.isFinite(seconds) || seconds <= 0) {
    return '';
  }
  if (seconds < 60) {
    return `${Math.round(seconds)} s`;
  }
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) {
    return `${minutes} min`;
  }
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

/** Fascia notturna di riferimento (22–6) calcolata sull'ora locale del dispositivo. */
export function isNightTime(iso: string): boolean {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) {
    return false;
  }
  const hour = date.getHours();
  return hour >= 22 || hour < 6;
}

export function eventTitle(event: NoiseEvent): string {
  const place = event.room.trim() || event.locationLabel.trim();
  return place ? `${labelFor(event.eventType)} · ${place}` : labelFor(event.eventType);
}
