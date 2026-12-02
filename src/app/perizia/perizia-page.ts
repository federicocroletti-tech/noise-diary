import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { AudioClip } from '../audio/models/audio-clip.model';
import { CHOICE_LABELS } from '../domain/noise-labels';
import { NoiseEvent } from '../domain/noise-event.model';
import { MapContext } from '../floor-map/map-context.service';
import { NativeFileService } from '../services/native-file.service';
import {
  analyzeSignal,
  ANALYSIS_DISCLAIMER,
  classifySound,
  SOUND_TYPE_HINTS,
  SOUND_TYPE_LABELS,
} from './acoustic-analysis';
import { decodeAudio, MAX_ANALYSIS_SECONDS } from './audio-decoder';
import {
  AnalyzedClip,
  buildReport,
  clipSummary,
  compareSimilarPlaces,
  rankClips,
  SAME_SOUND_SCORE,
} from './perizia-report';

const UNKNOWN_PLACE = 'Punto non indicato';

function eventPlace(event: NoiseEvent): string {
  return event.room?.trim() || event.microphonePosition?.trim() || UNKNOWN_PLACE;
}

function eventLabel(event: NoiseEvent, clip: AudioClip): string {
  const date = new Date(event.startedAt).toLocaleString('it-IT', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
  const kind = clip.kind === 'background' ? 'rumore di fondo' : 'evento';
  return `${date} · ${CHOICE_LABELS[event.eventType] ?? event.eventType} · ${kind}`;
}

@Component({
  selector: 'app-perizia-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './perizia-page.html',
  styleUrl: './perizia-page.scss',
})
export class PeriziaPage {
  private readonly context = inject(MapContext);
  private readonly router = inject(Router);
  private readonly files = inject(NativeFileService);

  readonly disclaimer = ANALYSIS_DISCLAIMER;
  readonly maxSeconds = MAX_ANALYSIS_SECONDS;
  readonly sameSoundScore = SAME_SOUND_SCORE;
  readonly typeLabels = SOUND_TYPE_LABELS;
  readonly typeHints = SOUND_TYPE_HINTS;
  readonly summary = clipSummary;

  readonly eventsWithAudio = computed(() =>
    this.context.events().filter((event) => event.attachmentIds.length > 0),
  );
  readonly clips = signal<AnalyzedClip[]>([]);
  readonly referenceId = signal<string | null>(null);
  readonly busy = signal(false);
  readonly progress = signal('');
  readonly errors = signal<string[]>([]);
  readonly reference = computed(
    () => this.clips().find((clip) => clip.id === this.referenceId()) ?? null,
  );
  readonly ranked = computed(() => {
    const reference = this.reference();
    return reference ? rankClips(reference, this.clips()) : [];
  });
  readonly places = computed(() => {
    const reference = this.reference();
    return reference ? compareSimilarPlaces(reference, this.ranked()) : null;
  });

  constructor() {
    effect(() => {
      if (this.context.sessionState() === 'closed') {
        this.clips.set([]);
        void this.router.navigateByUrl('/');
      }
    });
  }

  async analyzeDiary(): Promise<void> {
    const events = this.eventsWithAudio();
    this.busy.set(true);
    this.errors.set([]);
    const analyzed: AnalyzedClip[] = this.clips().filter((clip) => clip.source === 'file');
    try {
      for (const [index, event] of events.entries()) {
        this.progress.set(`Episodio ${index + 1} di ${events.length}…`);
        let clips: AudioClip[];
        try {
          clips = await this.context.loadClips(event.attachmentIds);
        } catch (error) {
          this.addError(`Episodio del ${event.startedAt}: ${this.message(error)}`);
          continue;
        }
        for (const clip of clips) {
          const result = await this.analyzeBlob(clip.blob, clip.fileName, {
            id: clip.id,
            source: 'diary',
            label: eventLabel(event, clip),
            place: eventPlace(event),
            startedAt: event.startedAt,
          });
          if (result) {
            analyzed.push(result);
          }
        }
      }
      this.setClips(analyzed);
    } finally {
      this.busy.set(false);
      this.progress.set('');
    }
  }

  async addFiles(input: HTMLInputElement): Promise<void> {
    const files = [...(input.files ?? [])];
    input.value = '';
    if (files.length === 0) {
      return;
    }
    this.busy.set(true);
    this.errors.set([]);
    const analyzed = [...this.clips()];
    try {
      for (const [index, file] of files.entries()) {
        this.progress.set(`File ${index + 1} di ${files.length}…`);
        const result = await this.analyzeBlob(file, file.name, {
          id: `file:${crypto.randomUUID()}`,
          source: 'file',
          label: file.name,
          place: UNKNOWN_PLACE,
        });
        if (result) {
          analyzed.push(result);
        }
      }
      this.setClips(analyzed);
    } finally {
      this.busy.set(false);
      this.progress.set('');
    }
  }

  setPlace(id: string, place: string): void {
    this.clips.update((clips) =>
      clips.map((clip) =>
        clip.id === id ? { ...clip, place: place.trim() || UNKNOWN_PLACE } : clip,
      ),
    );
  }

  remove(id: string): void {
    this.clips.update((clips) => clips.filter((clip) => clip.id !== id));
    if (this.referenceId() === id) {
      this.referenceId.set(this.clips()[0]?.id ?? null);
    }
  }

  async exportReport(): Promise<void> {
    const report = buildReport(this.clips(), this.reference());
    const date = new Date().toISOString().slice(0, 10);
    try {
      await this.files.saveOrShare(
        `perizia-acustica-${date}.md`,
        new Blob([report], { type: 'text/markdown;charset=utf-8' }),
      );
    } catch (error) {
      this.addError(this.message(error));
    }
  }

  scoreClass(score: number): string {
    return score >= SAME_SOUND_SCORE ? 'high' : score >= 50 ? 'medium' : 'low';
  }

  private setClips(clips: AnalyzedClip[]): void {
    this.clips.set(clips);
    if (!clips.some((clip) => clip.id === this.referenceId())) {
      this.referenceId.set(clips[0]?.id ?? null);
    }
  }

  private async analyzeBlob(
    blob: Blob,
    fileName: string,
    base: Omit<AnalyzedClip, 'features' | 'classification' | 'fileName'>,
  ): Promise<AnalyzedClip | null> {
    try {
      const features = analyzeSignal(await decodeAudio(blob));
      return { ...base, fileName, features, classification: classifySound(features) };
    } catch (error) {
      this.addError(`${fileName}: ${this.message(error)}`);
      return null;
    }
  }

  private addError(message: string): void {
    this.errors.update((errors) => [...errors, message]);
  }

  private message(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
