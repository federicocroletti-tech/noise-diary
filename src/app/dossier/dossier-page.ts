import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { MapContext } from '../floor-map/map-context.service';
import { NativeFileService } from '../services/native-file.service';
import { NeonAuthService } from '../services/neon-auth.service';
import { DossierContent, DossierTab } from './dossier-content';
import { DossierEntryEditor, DossierEntrySave } from './dossier-entry-editor';
import { errorMessage, openInNewTab, saveFile } from './dossier-files';
import { DossierImportProgress, DossierRepository } from './dossier.repository';
import { DossierEntry } from './dossier.model';
import { DossierSharing } from './dossier-sharing';

type OwnerTab = Exclude<DossierTab, 'diary'> | 'sharing';

@Component({
  selector: 'app-dossier-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DossierContent, DossierEntryEditor, DossierSharing],
  templateUrl: './dossier-page.html',
  styleUrl: './dossier-page.scss',
})
export class DossierPage {
  private readonly repository = inject(DossierRepository);
  private readonly auth = inject(NeonAuthService);
  private readonly files = inject(NativeFileService);
  private readonly router = inject(Router);
  private readonly session = inject(MapContext);

  readonly tabs: { id: OwnerTab; label: string }[] = [
    { id: 'overview', label: 'Panoramica' },
    { id: 'building', label: 'Edificio e vicini' },
    { id: 'analysis', label: 'Analisi' },
    { id: 'documents', label: 'Documenti' },
    { id: 'communications', label: 'Comunicazioni' },
    { id: 'sharing', label: 'Condivisione' },
  ];
  readonly tab = signal<OwnerTab>('overview');
  readonly state = signal<'loading' | 'ready' | 'local' | 'error'>('loading');
  readonly entries = signal<DossierEntry[]>([]);
  readonly documents = computed(() => this.entries().filter((entry) => entry.kind === 'document'));
  readonly message = signal('');
  readonly error = signal('');
  readonly busyId = signal<string | null>(null);
  readonly saving = signal(false);
  /** `undefined`: editor chiuso; `null`: nuova voce. */
  readonly editing = signal<DossierEntry | null | undefined>(undefined);
  readonly importProgress = signal<DossierImportProgress | null>(null);

  constructor() {
    effect(() => {
      if (this.session.sessionState() === 'closed') {
        void this.router.navigateByUrl('/');
      }
    });
    void this.load();
  }

  contentTab(): DossierTab {
    const tab = this.tab();
    return tab === 'sharing' ? 'overview' : tab;
  }

  async load(): Promise<void> {
    this.error.set('');
    try {
      if (!(await this.auth.getCurrentUser())) {
        this.state.set('local');
        return;
      }
      this.entries.set(await this.repository.listEntries());
      this.state.set('ready');
    } catch (error) {
      this.error.set(errorMessage(error));
      this.state.set('error');
    }
  }

  async save({ entry, file }: DossierEntrySave): Promise<void> {
    this.saving.set(true);
    this.error.set('');
    try {
      if (file && entry.file) {
        await this.repository.uploadFile(entry.file.fileId, file, entry.file.mimeType);
      }
      await this.repository.saveEntry(entry);
      this.editing.set(undefined);
      this.message.set(`Salvato: «${entry.title}».`);
      this.entries.set(await this.repository.listEntries());
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.saving.set(false);
    }
  }

  async remove(entry: DossierEntry): Promise<void> {
    const fileNote = entry.file ? ' Anche il file verrà cancellato dall’account (non le copie già scaricate).' : '';
    if (!confirm(`Eliminare «${entry.title}» dal fascicolo?${fileNote}`)) {
      return;
    }
    await this.withBusy(entry.id, async () => {
      await this.repository.deleteEntry(entry);
      this.entries.set(await this.repository.listEntries());
      this.message.set(`Eliminato: «${entry.title}».`);
    });
  }

  async open(entry: DossierEntry): Promise<void> {
    const file = entry.file;
    if (file) {
      await this.withBusy(entry.id, () => openInNewTab(() => this.repository.downloadDocument(file)));
    }
  }

  async download(entry: DossierEntry): Promise<void> {
    const file = entry.file;
    if (file) {
      await this.withBusy(entry.id, async () =>
        saveFile(this.files, file.fileName, await this.repository.downloadDocument(file)),
      );
    }
  }

  async importPackage(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    if (
      !confirm(
        'Importare il pacchetto nel fascicolo dell’account? Voci e file con lo stesso ID vengono aggiornati; i dati nel cloud non sono cifrati end-to-end.',
      )
    ) {
      return;
    }
    this.error.set('');
    this.message.set('');
    this.importProgress.set({ done: 0, total: 0, current: 'Verifica del pacchetto…' });
    try {
      const result = await this.repository.importPackage(file, (progress) => this.importProgress.set(progress));
      this.message.set(
        `Importazione completata: ${result.saved} voci salvate, ${result.uploaded} file caricati, ${result.unchangedFiles} file già presenti.`,
      );
      this.entries.set(await this.repository.listEntries());
    } catch (error) {
      this.error.set(`Importazione interrotta: ${errorMessage(error)} Le voci già salvate restano nel fascicolo.`);
    } finally {
      this.importProgress.set(null);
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
