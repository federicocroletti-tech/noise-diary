import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { AudioClipMetadata } from '../audio/models/audio-clip.model';
import { NoiseEvent, NoiseEventType } from '../domain/noise-event.model';
import {
  DOSSIER_AREA_LABELS,
  DossierArea,
  DossierEntry,
  EVIDENCE_STATUS_LABELS,
  EvidenceStatus,
  formatBytes,
  isPreviewableMimeType,
  sortDossierEntries,
  UNIT_RELATION_LABELS,
  UNIT_RELATIONS,
  UnitRelation,
  unitsByRelation,
} from './dossier.model';

export type DossierTab = 'overview' | 'building' | 'analysis' | 'documents' | 'communications' | 'diary';

const EVENT_TYPE_LABELS: Record<NoiseEventType, string> = {
  HUM: 'Ronzio',
  VIBRATION: 'Vibrazione',
  IMPACT: 'Colpo / impatto',
  DRAGGING: 'Trascinamento',
  MUSIC: 'Musica',
  VOICES: 'Voci',
  SYSTEM: 'Impianto',
  APPLIANCE: 'Elettrodomestico',
  TRAFFIC: 'Traffico',
  UNKNOWN: 'Non identificato',
  OTHER: 'Altro',
};

@Component({
  selector: 'app-dossier-content',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet],
  templateUrl: './dossier-content.html',
  styleUrl: './dossier-content.scss',
})
export class DossierContent {
  readonly entries = input.required<DossierEntry[]>();
  readonly tab = input.required<DossierTab>();
  readonly readOnly = input(false);
  readonly events = input<NoiseEvent[]>([]);
  readonly clips = input<AudioClipMetadata[]>([]);
  readonly busyId = input<string | null>(null);

  readonly openDocument = output<DossierEntry>();
  readonly downloadDocument = output<DossierEntry>();
  readonly edit = output<DossierEntry>();
  readonly remove = output<DossierEntry>();
  readonly downloadClip = output<AudioClipMetadata>();

  readonly search = signal('');
  readonly category = signal('');

  readonly statusLabels = EVIDENCE_STATUS_LABELS;
  readonly relationLabels = UNIT_RELATION_LABELS;
  readonly relations = UNIT_RELATIONS;
  readonly eventTypeLabels = EVENT_TYPE_LABELS;

  readonly sorted = computed(() => sortDossierEntries(this.entries()));
  readonly units = computed(() => unitsByRelation(this.entries()));
  readonly mine = computed<DossierEntry | null>(() => this.units().mine[0] ?? null);
  readonly documentsById = computed(
    () => new Map(this.entries().filter((entry) => entry.kind === 'document').map((entry) => [entry.id, entry])),
  );
  readonly documents = computed(() => this.sorted().filter((entry) => entry.kind === 'document'));
  readonly categories = computed(() =>
    [...new Set(this.documents().map((entry) => entry.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'it')),
  );
  readonly filteredDocuments = computed(() => {
    const query = this.search().trim().toLowerCase();
    const category = this.category();
    return this.documents()
      .filter((entry) => !category || entry.category === category)
      .filter(
        (entry) =>
          !query ||
          [entry.title, entry.body, entry.file?.fileName ?? '', entry.tags.join(' ')]
            .join(' ')
            .toLowerCase()
            .includes(query),
      )
      .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || a.order - b.order);
  });
  readonly findings = computed(() => this.sorted().filter((entry) => entry.kind === 'finding'));
  readonly communications = computed(() =>
    this.entries()
      .filter((entry) => entry.kind === 'communication')
      .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || a.order - b.order),
  );
  readonly clipsByEvent = computed(() => {
    const map = new Map<string, AudioClipMetadata[]>();
    for (const clip of this.clips()) {
      map.set(clip.eventId, [...(map.get(clip.eventId) ?? []), clip]);
    }
    return map;
  });

  sectionsFor(areas: DossierArea[]): DossierEntry[] {
    return this.sorted().filter((entry) => entry.kind === 'section' && areas.includes(entry.category as DossierArea));
  }

  areaLabel(category: string): string {
    return DOSSIER_AREA_LABELS[category as DossierArea] ?? category;
  }

  statusClass(status: EvidenceStatus): string {
    return `chip status-${status}`;
  }

  statusLabel(status: string): string {
    return EVIDENCE_STATUS_LABELS[status as EvidenceStatus] ?? status;
  }

  relationLabel(relation: string): string {
    return UNIT_RELATION_LABELS[relation as UnitRelation] ?? relation;
  }

  sources(entry: DossierEntry): DossierEntry[] {
    return entry.sourceIds.flatMap((id) => this.documentsById().get(id) ?? []);
  }

  canPreview(entry: DossierEntry): boolean {
    return !!entry.file && isPreviewableMimeType(entry.file.mimeType);
  }

  size(bytes: number): string {
    return formatBytes(bytes);
  }

  formatDate(value: string | undefined): string {
    if (!value) {
      return '—';
    }
    const date = new Date(value.length === 10 ? `${value}T12:00:00` : value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('it-IT');
  }

  formatDateTime(value: string): string {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? value
      : date.toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Rome' });
  }

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  onCategory(event: Event): void {
    this.category.set((event.target as HTMLSelectElement).value);
  }
}
