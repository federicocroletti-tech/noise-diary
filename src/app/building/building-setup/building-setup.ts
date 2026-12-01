import { ChangeDetectionStrategy, Component, input, OnInit, output, signal } from '@angular/core';
import { Icon } from '../../shared/icon';
import { MAX_LEVEL, MIN_LEVEL } from '../building.model';
import { SkeletonStaircase } from '../building.query';

interface Row {
  key: number;
  id: string;
  minLevel: string;
  maxLevel: string;
  unitsPerLevel: string;
}

export interface SetupRequest {
  name: string;
  staircases: SkeletonStaircase[];
}

const STAIRCASE_ID = /^[A-Za-z0-9][\w-]{0,19}$/;

@Component({
  selector: 'app-building-setup',
  imports: [Icon],
  templateUrl: './building-setup.html',
  styleUrl: './building-setup.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BuildingSetup implements OnInit {
  readonly mode = input<'create' | 'add'>('create');
  /** ID già presenti, da non duplicare quando si aggiunge una scala. */
  readonly existingIds = input<readonly string[]>([]);
  readonly suggestedIds = input<readonly string[]>([]);
  readonly busy = input(false);
  readonly submitted = output<SetupRequest>();
  readonly cancel = output<void>();

  protected readonly name = signal('');
  protected readonly rows = signal<Row[]>([]);
  protected readonly error = signal('');
  private nextKey = 0;

  ngOnInit(): void {
    const ids = this.suggestedIds().length ? this.suggestedIds() : [''];
    this.rows.set(ids.map((id) => this.row(id)));
  }

  protected addRow(): void {
    this.rows.update((rows) => [...rows, this.row('')]);
  }

  protected removeRow(key: number): void {
    this.rows.update((rows) => rows.filter((row) => row.key !== key));
  }

  protected patch(key: number, patch: Partial<Row>): void {
    this.rows.update((rows) => rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  }

  protected submit(): void {
    this.error.set('');
    const rows = this.rows();
    if (!rows.length) {
      this.error.set('Aggiungi almeno una scala.');
      return;
    }
    const seen = new Set(this.existingIds().map((id) => id.toLowerCase()));
    const staircases: SkeletonStaircase[] = [];
    for (const row of rows) {
      const id = row.id.trim();
      const minLevel = Number(row.minLevel);
      const maxLevel = Number(row.maxLevel);
      const unitsPerLevel = Number(row.unitsPerLevel);
      if (!STAIRCASE_ID.test(id) || seen.has(id.toLowerCase())) {
        this.error.set(
          `La scala “${id || '…'}” manca o è già presente: usa una lettera o un codice unico.`,
        );
        return;
      }
      if (
        row.minLevel.trim() === '' ||
        row.maxLevel.trim() === '' ||
        !Number.isInteger(minLevel) ||
        !Number.isInteger(maxLevel) ||
        minLevel < MIN_LEVEL ||
        maxLevel > MAX_LEVEL ||
        minLevel > maxLevel
      ) {
        this.error.set(
          `Scala ${id}: indica il piano più basso e quello più alto (es. -2 e 7), il primo non superiore al secondo.`,
        );
        return;
      }
      if (
        row.unitsPerLevel.trim() === '' ||
        !Number.isInteger(unitsPerLevel) ||
        unitsPerLevel < 0 ||
        unitsPerLevel > 20
      ) {
        this.error.set(`Scala ${id}: indica quante unità ci sono per piano (da 0 a 20).`);
        return;
      }
      seen.add(id.toLowerCase());
      staircases.push({ id, minLevel, maxLevel, unitsPerLevel });
    }
    this.submitted.emit({ name: this.name(), staircases });
  }

  private row(id: string): Row {
    return { key: this.nextKey++, id, minLevel: '', maxLevel: '', unitsPerLevel: '' };
  }
}
