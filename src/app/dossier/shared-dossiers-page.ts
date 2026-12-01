import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AudioClipMetadata } from '../audio/models/audio-clip.model';
import { MapContext } from '../floor-map/map-context.service';
import { NativeFileService } from '../services/native-file.service';
import { NeonAuthService } from '../services/neon-auth.service';
import { DossierContent, DossierTab } from './dossier-content';
import { errorMessage, openInNewTab, saveFile } from './dossier-files';
import { DossierRepository } from './dossier.repository';
import { DossierEntry, SharedDossierRef, SharedDossierSnapshot } from './dossier.model';

@Component({
  selector: 'app-shared-dossiers-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DossierContent],
  templateUrl: './shared-dossiers-page.html',
  styleUrl: './dossier-page.scss',
})
export class SharedDossiersPage {
  private readonly repository = inject(DossierRepository);
  private readonly auth = inject(NeonAuthService);
  private readonly files = inject(NativeFileService);
  private readonly router = inject(Router);
  private readonly session = inject(MapContext);

  readonly tabs: { id: DossierTab; label: string }[] = [
    { id: 'overview', label: 'Panoramica' },
    { id: 'diary', label: 'Diario e audio' },
    { id: 'building', label: 'Edificio e vicini' },
    { id: 'analysis', label: 'Analisi' },
    { id: 'documents', label: 'Documenti' },
    { id: 'communications', label: 'Comunicazioni' },
  ];
  readonly tab = signal<DossierTab>('overview');
  readonly state = signal<'loading' | 'ready' | 'local' | 'error'>('loading');
  readonly email = signal('');
  readonly shares = signal<SharedDossierRef[]>([]);
  readonly selected = signal<SharedDossierRef | null>(null);
  readonly snapshot = signal<SharedDossierSnapshot | null>(null);
  readonly loadingSnapshot = signal(false);
  readonly busyId = signal<string | null>(null);
  readonly error = signal('');

  constructor() {
    effect(() => {
      if (this.session.sessionState() === 'closed') {
        void this.router.navigateByUrl('/');
      }
    });
    void this.load();
  }

  ownerLabel(share: SharedDossierRef): string {
    return share.ownerName || share.ownerEmail || 'Proprietario';
  }

  formatDate(value: string | null): string {
    return value ? new Date(value).toLocaleDateString('it-IT') : 'nessuna scadenza';
  }

  async load(): Promise<void> {
    this.error.set('');
    try {
      const user = await this.auth.getCurrentUser();
      if (!user) {
        this.state.set('local');
        return;
      }
      this.email.set(user.email);
      const shares = await this.repository.sharedWithMe();
      this.shares.set(shares);
      this.state.set('ready');
      if (shares.length === 1) {
        await this.select(shares[0]);
      }
    } catch (error) {
      this.error.set(errorMessage(error));
      this.state.set('error');
    }
  }

  async select(share: SharedDossierRef): Promise<void> {
    this.selected.set(share);
    this.snapshot.set(null);
    this.loadingSnapshot.set(true);
    this.error.set('');
    try {
      this.snapshot.set(await this.repository.sharedSnapshot(share.ownerId));
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.loadingSnapshot.set(false);
    }
  }

  async open(entry: DossierEntry): Promise<void> {
    const owner = this.selected();
    const file = entry.file;
    if (owner && file) {
      await this.withBusy(entry.id, () => openInNewTab(() => this.repository.downloadDocument(file, owner.ownerId)));
    }
  }

  async download(entry: DossierEntry): Promise<void> {
    const owner = this.selected();
    const file = entry.file;
    if (owner && file) {
      await this.withBusy(entry.id, async () =>
        saveFile(this.files, file.fileName, await this.repository.downloadDocument(file, owner.ownerId)),
      );
    }
  }

  async downloadClip(clip: AudioClipMetadata): Promise<void> {
    const owner = this.selected();
    if (owner) {
      await this.withBusy(clip.id, async () =>
        saveFile(this.files, clip.fileName, await this.repository.downloadSharedAudio(clip, owner.ownerId)),
      );
    }
  }

  private async withBusy(id: string, action: () => Promise<void>): Promise<void> {
    this.busyId.set(id);
    this.error.set('');
    try {
      await action();
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.busyId.set(null);
    }
  }
}
