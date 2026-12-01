import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NativeFileService } from '../services/native-file.service';

/** Istruzioni di importazione: caricate a richiesta perché lunghe e non necessarie all'avvio. */
@Component({
  selector: 'app-import-guide',
  templateUrl: './import-guide.html',
  styles: `
    :host {
      display: block;
    }
    .import-guide {
      overflow-wrap: anywhere;
      line-height: 1.6;
    }
    summary {
      cursor: pointer;
      font-weight: 600;
    }
    li + li {
      margin-top: 8px;
    }
    .privacy-note {
      color: var(--muted);
    }
    a {
      color: var(--primary);
    }
    .guide-error {
      margin: 8px 0 0;
      color: #fecaca;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ImportGuide {
  private readonly files = inject(NativeFileService);
  protected readonly error = signal('');

  protected async downloadTemplate(event: Event): Promise<void> {
    event.preventDefault();
    this.error.set('');
    try {
      const response = await fetch('./modello-importazione-diario.json');
      if (!response.ok) {
        throw new Error(`Impossibile scaricare il modello (HTTP ${response.status}).`);
      }
      await this.files.saveOrShare('modello-importazione-diario.json', await response.blob());
    } catch (error) {
      this.error.set(
        error instanceof Error ? error.message : 'Impossibile scaricare il modello JSON.',
      );
    }
  }
}
