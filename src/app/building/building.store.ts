import { Injectable, InjectionToken, inject, isDevMode, signal } from '@angular/core';
import { DiaryScope } from '../floor-map/map-context.service';
import {
  EncryptedPayload,
  isArrayBuffer,
  LocalVaultService,
} from '../services/local-vault.service';
import { BuildingRegistry, isBuildingRegistry, normalizeBuilding } from './building.model';
import { NeonBuildingRemote } from './building-remote';
import { deleteBuildingRecord, runBuildingStore } from './building-storage';

/**
 * Solo sviluppo: palazzina servita da `local-dev/` (ignorata da git, mai nella build di produzione).
 * Non viene usata nei browser automatizzati, così i test restano sintetici.
 */
export const BUILDING_DEV_URL = new InjectionToken<string | null>('BUILDING_DEV_URL', {
  providedIn: 'root',
  factory: () =>
    isDevMode() && typeof navigator !== 'undefined' && !navigator.webdriver
      ? 'dev-local/palazzina.json'
      : null,
});

/** Palazzina conservata nell'account online, visibile solo al titolare (RLS). */
export interface BuildingRemote {
  loadBuilding(): Promise<unknown>;
  saveBuilding(registry: BuildingRegistry): Promise<void>;
  deleteBuilding(): Promise<void>;
}

export const BUILDING_REMOTE = new InjectionToken<BuildingRemote>('BUILDING_REMOTE', {
  providedIn: 'root',
  factory: () => inject(NeonBuildingRemote),
});

/** Diario a cui appartiene la palazzina: ogni profilo locale o account ha la propria. */
export type BuildingScope = DiaryScope;

export type BuildingState = 'closed' | 'loading' | 'ready' | 'unavailable';

type StoredRecord =
  | { savedAt: string; encrypted: true; payload: EncryptedPayload }
  | { savedAt: string; encrypted: false; registry: unknown };

function isStoredRecord(value: unknown): value is StoredRecord {
  if (value === null || typeof value !== 'object') {
    return false;
  }
  const record = value as Record<string, unknown>;
  if (record['encrypted'] === true) {
    const payload = record['payload'] as Record<string, unknown> | undefined;
    return !!payload && isArrayBuffer(payload['iv']) && isArrayBuffer(payload['ciphertext']);
  }
  return record['encrypted'] === false && 'registry' in record;
}

@Injectable({ providedIn: 'root' })
export class BuildingStore {
  private readonly vault = inject(LocalVaultService);
  private readonly devUrl = inject(BUILDING_DEV_URL);
  private readonly remote = inject(BUILDING_REMOTE);
  private scope: BuildingScope | null = null;
  private revision = 0;

  readonly registry = signal<BuildingRegistry | null>(null);
  readonly state = signal<BuildingState>('closed');
  readonly error = signal('');
  readonly notice = signal('');
  readonly encrypted = signal(false);
  readonly inAccount = signal(false);

  async open(scope: BuildingScope): Promise<void> {
    const revision = ++this.revision;
    this.scope = scope;
    this.registry.set(null);
    this.error.set('');
    this.notice.set('');
    this.encrypted.set(scope.encrypted);
    this.inAccount.set(!!scope.remote);
    this.state.set('loading');
    try {
      let registry = await this.read(scope);
      if (!registry && this.devUrl && revision === this.revision) {
        registry = await this.fetchDevBuilding(this.devUrl);
        if (registry && revision === this.revision) {
          await this.write(scope, registry);
          this.notice.set('Palazzina di sviluppo caricata da local-dev.');
        }
      }
      if (revision !== this.revision) {
        return;
      }
      this.registry.set(registry);
      this.state.set('ready');
    } catch (error) {
      if (revision !== this.revision) {
        return;
      }
      this.state.set('unavailable');
      this.error.set(
        error instanceof Error ? error.message : 'Impossibile leggere la palazzina salvata.',
      );
    }
  }

  /** Apre l'archivio del diario indicato, se non è già quello aperto. */
  openScope(scope: BuildingScope): void {
    const current = this.scope;
    if (
      current?.id === scope.id &&
      current.remote === scope.remote &&
      this.state() !== 'closed' &&
      this.state() !== 'unavailable'
    ) {
      return;
    }
    void this.open(scope);
  }

  close(): void {
    this.revision += 1;
    this.scope = null;
    this.registry.set(null);
    this.state.set('closed');
    this.error.set('');
    this.notice.set('');
  }

  async save(registry: BuildingRegistry): Promise<BuildingRegistry> {
    const scope = this.requireScope();
    const revision = this.revision;
    const updated: BuildingRegistry = { ...registry, updatedAt: new Date().toISOString() };
    if (!isBuildingRegistry(updated)) {
      throw new Error('La palazzina non è valida: nessuna modifica è stata salvata.');
    }
    await this.write(scope, updated);
    if (revision === this.revision) {
      this.registry.set(updated);
      this.notice.set('');
    }
    return updated;
  }

  async remove(): Promise<void> {
    const scope = this.requireScope();
    if (scope.remote) {
      await this.remote.deleteBuilding();
    } else {
      await this.removeScope(scope.id);
    }
    if (this.scope?.id === scope.id) {
      this.registry.set(null);
    }
  }

  /** Elimina la palazzina salvata in questo browser per un diario (anche non aperto). */
  async removeScope(scopeId: string): Promise<void> {
    await deleteBuildingRecord(scopeId);
  }

  private requireScope(): BuildingScope {
    if (!this.scope) {
      throw new Error('Apri un diario prima di modificare la palazzina.');
    }
    return this.scope;
  }

  private async read(scope: BuildingScope): Promise<BuildingRegistry | null> {
    if (scope.remote) {
      const stored = await this.remote.loadBuilding();
      if (stored === null || stored === undefined) {
        return null;
      }
      const registry = normalizeBuilding(stored);
      if (!registry) {
        throw new Error('La palazzina dell’account non ha un formato leggibile.');
      }
      return registry;
    }
    const record: unknown = await runBuildingStore('readonly', (store) => store.get(scope.id));
    if (record === undefined) {
      return null;
    }
    if (!isStoredRecord(record)) {
      throw new Error('La palazzina salvata non ha un formato leggibile.');
    }
    const registry = record.encrypted
      ? await this.vault.decryptJson(record.payload, isBuildingRegistry)
      : normalizeBuilding(record.registry);
    if (!registry) {
      throw new Error('La palazzina salvata non ha un formato leggibile.');
    }
    return registry;
  }

  private async write(scope: BuildingScope, registry: BuildingRegistry): Promise<void> {
    if (scope.remote) {
      await this.remote.saveBuilding(registry);
      return;
    }
    const savedAt = new Date().toISOString();
    const record: StoredRecord = scope.encrypted
      ? { savedAt, encrypted: true, payload: await this.vault.encryptJson(registry) }
      : { savedAt, encrypted: false, registry };
    await runBuildingStore('readwrite', (store) => store.put(record, scope.id));
  }

  private async fetchDevBuilding(url: string): Promise<BuildingRegistry | null> {
    try {
      const response = await fetch(url, { cache: 'no-store' });
      if (!response.ok || !(response.headers.get('content-type') ?? '').includes('json')) {
        return null;
      }
      return normalizeBuilding(await response.json());
    } catch {
      return null;
    }
  }
}
