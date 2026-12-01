import { ChangeDetectionStrategy, Component, effect, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { mimeTypeForFileName, sha256Hex } from './dossier-package';
import {
  createDossierId,
  DOSSIER_AREA_LABELS,
  DOSSIER_AREAS,
  DOSSIER_ENTRY_KINDS,
  DOSSIER_KIND_LABELS,
  DossierEntry,
  DossierEntryKind,
  EVIDENCE_STATUS_LABELS,
  EVIDENCE_STATUSES,
  EvidenceStatus,
  isDossierEntry,
  MAX_DOSSIER_FILE_BYTES,
  UNIT_RELATION_LABELS,
  UNIT_RELATIONS,
  UnitRelation,
} from './dossier.model';

export interface DossierEntrySave {
  entry: DossierEntry;
  file: File | null;
}

interface EditorDraft {
  kind: DossierEntryKind;
  title: string;
  body: string;
  status: EvidenceStatus;
  category: string;
  date: string;
  tags: string;
  order: number;
  sourceIds: string[];
  relation: UnitRelation;
  staircase: string;
  floor: string;
  reference: string;
  codes: string;
  occupants: string;
  contact: string;
  channel: string;
  from: string;
  to: string;
  outcome: string;
  source: string;
}

function splitList(value: string): string[] {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function draftFor(entry: DossierEntry | null): EditorDraft {
  return {
    kind: entry?.kind ?? 'finding',
    title: entry?.title ?? '',
    body: entry?.body ?? '',
    status: entry?.status ?? 'to-verify',
    category: entry?.category ?? 'analysis',
    date: entry?.date ?? '',
    tags: entry?.tags.join(', ') ?? '',
    order: entry?.order ?? 100,
    sourceIds: [...(entry?.sourceIds ?? [])],
    relation: entry?.unit?.relation ?? 'side',
    staircase: entry?.unit?.staircase ?? '',
    floor: entry?.unit?.floor ?? '',
    reference: entry?.unit?.reference ?? '',
    codes: entry?.unit?.codes.join(', ') ?? '',
    occupants: entry?.unit?.occupants ?? '',
    contact: entry?.unit?.contact ?? '',
    channel: entry?.communication?.channel ?? '',
    from: entry?.communication?.from ?? '',
    to: entry?.communication?.to ?? '',
    outcome: entry?.communication?.outcome ?? '',
    source: entry?.file?.source ?? '',
  };
}

@Component({
  selector: 'app-dossier-entry-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule],
  templateUrl: './dossier-entry-editor.html',
  styleUrl: './dossier-entry-editor.scss',
})
export class DossierEntryEditor {
  readonly entry = input<DossierEntry | null>(null);
  readonly documents = input<DossierEntry[]>([]);
  readonly busy = input(false);
  readonly save = output<DossierEntrySave>();
  readonly cancel = output<void>();

  readonly kinds = DOSSIER_ENTRY_KINDS;
  readonly kindLabels = DOSSIER_KIND_LABELS;
  readonly statuses = EVIDENCE_STATUSES;
  readonly statusLabels = EVIDENCE_STATUS_LABELS;
  readonly areas = DOSSIER_AREAS;
  readonly areaLabels = DOSSIER_AREA_LABELS;
  readonly relations = UNIT_RELATIONS;
  readonly relationLabels = UNIT_RELATION_LABELS;

  readonly error = signal('');
  readonly hashing = signal(false);
  draft: EditorDraft = draftFor(null);
  private file: File | null = null;

  constructor() {
    effect(() => {
      this.draft = draftFor(this.entry());
      this.file = null;
      this.error.set('');
    });
  }

  onFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.file = input.files?.[0] ?? null;
    if (this.file && !this.draft.title.trim()) {
      this.draft.title = this.file.name.replace(/\.[^.]+$/, '');
    }
  }

  async submit(): Promise<void> {
    this.error.set('');
    const previous = this.entry();
    const draft = this.draft;
    const now = new Date().toISOString();
    const id = previous?.id ?? createDossierId(draft.kind);
    const entry: DossierEntry = {
      id,
      kind: draft.kind,
      title: draft.title.trim(),
      body: draft.body.trim(),
      status: draft.status,
      category: draft.category.trim(),
      ...(draft.date ? { date: draft.date } : {}),
      tags: splitList(draft.tags),
      sourceIds: draft.kind === 'document' ? [] : draft.sourceIds.filter((sourceId) => sourceId !== id),
      order: Number.isFinite(Number(draft.order)) ? Number(draft.order) : 100,
      createdAt: previous?.createdAt ?? now,
      updatedAt: now,
    };
    if (draft.kind === 'unit') {
      entry.unit = {
        relation: draft.relation,
        staircase: draft.staircase.trim(),
        floor: draft.floor.trim(),
        reference: draft.reference.trim(),
        codes: splitList(draft.codes),
        occupants: draft.occupants.trim(),
        contact: draft.contact.trim(),
      };
    }
    if (draft.kind === 'communication') {
      entry.communication = {
        channel: draft.channel.trim(),
        from: draft.from.trim(),
        to: draft.to.trim(),
        outcome: draft.outcome.trim(),
      };
    }
    if (draft.kind === 'document') {
      if (this.file) {
        if (this.file.size < 1 || this.file.size > MAX_DOSSIER_FILE_BYTES) {
          this.error.set('Il file deve avere una dimensione tra 1 byte e 100 MB.');
          return;
        }
        this.hashing.set(true);
        try {
          entry.file = {
            fileId: id,
            fileName: this.file.name.slice(0, 255),
            mimeType: mimeTypeForFileName(this.file.name, this.file.type),
            sizeBytes: this.file.size,
            sha256: await sha256Hex(new Uint8Array(await this.file.arrayBuffer())),
            source: draft.source.trim(),
          };
        } finally {
          this.hashing.set(false);
        }
      } else if (previous?.file) {
        entry.file = { ...previous.file, source: draft.source.trim() };
      } else {
        this.error.set('Seleziona il file del documento.');
        return;
      }
    }
    if (!isDossierEntry(entry)) {
      this.error.set('Controlla i campi: titolo obbligatorio, testi entro i limiti e data valida.');
      return;
    }
    this.save.emit({ entry, file: draft.kind === 'document' ? this.file : null });
  }
}
