import { Injectable, InjectionToken, inject, isDevMode, signal } from '@angular/core';
import {
  EncryptedPayload,
  isArrayBuffer,
  LocalVaultService,
} from '../services/local-vault.service';
import { NeonDiaryService } from '../services/neon-diary.service';
import { HomePlan, isHomePlan, normalizeHomePlan } from './home-plan.model';

/**
 * Solo sviluppo: piantina personale servita da `local-dev/` (mai committata né inclusa in produzione).
 * Non viene usata nei browser automatizzati, così i test restano sintetici.
 */
export const HOME_PLAN_DEV_URL = new InjectionToken<string | null>('HOME_PLAN_DEV_URL', {
  providedIn: 'root',
  factory: () =>
    isDevMode() && typeof navigator !== 'undefined' && !navigator.webdriver
      ? 'dev-local/piantina-casa.json'
      : null,
});

/** Piantina conservata nell'account online: la stessa su ogni dispositivo dopo l'accesso. */
export interface HomePlanRemote {
  loadHomePlan(): Promise<unknown>;
  saveHomePlan(plan: HomePlan): Promise<void>;
  deleteHomePlan(): Promise<void>;
}

export const HOME_PLAN_REMOTE = new InjectionToken<HomePlanRemote>('HOME_PLAN_REMOTE', {
  providedIn: 'root',
  factory: () => inject(NeonDiaryService),
});

export interface HomePlanScope {
  /** `local:<profilo>` oppure `account:<utente>`: ogni diario ha la propria piantina. */
  id: string;
  /** Nei profili locali la piantina è cifrata con la chiave del diario. */
  encrypted: boolean;
  /** Diario dell'account: la piantina è salvata nel cloud, non in questo browser. */
  remote?: boolean;
}

export type HomePlanState = 'closed' | 'loading' | 'ready' | 'unavailable';

type StoredRecord =
  | { savedAt: string; encrypted: true; payload: EncryptedPayload }
  | { savedAt: string; encrypted: false; plan: unknown };

const DB_NAME = 'noise-diary-home-plans';
const STORE = 'plans';

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(
      new Error('Archivio del browser non disponibile: la piantina non può essere salvata.'),
    );
  }
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Impossibile aprire l’archivio della piantina.'));
  });
}

async function run<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = action(transaction.objectStore(STORE));
      let result: T | undefined;
      request.onsuccess = () => (result = request.result);
      transaction.oncomplete = () => resolve(result as T);
      transaction.onerror = () => reject(transaction.error ?? request.error);
      transaction.onabort = () => reject(transaction.error ?? new Error('Operazione annullata.'));
    });
  } finally {
    db.close();
  }
}

function isStoredRecord(value: unknown): value is StoredRecord {
  if (value === null || typeof value !== 'object') {
    return false;
  }
  const record = value as Record<string, unknown>;
  if (record['encrypted'] === true) {
    const payload = record['payload'] as Record<string, unknown> | undefined;
    return !!payload && isArrayBuffer(payload['iv']) && isArrayBuffer(payload['ciphertext']);
  }
  return record['encrypted'] === false && 'plan' in record;
}

@Injectable({ providedIn: 'root' })
export class HomePlanStore {
  private readonly vault = inject(LocalVaultService);
  private readonly devUrl = inject(HOME_PLAN_DEV_URL);
  private readonly remote = inject(HOME_PLAN_REMOTE);
  private scope: HomePlanScope | null = null;
  private revision = 0;

  readonly plan = signal<HomePlan | null>(null);
  readonly state = signal<HomePlanState>('closed');
  readonly error = signal('');
  readonly notice = signal('');
  readonly encrypted = signal(false);
  readonly inAccount = signal(false);

  async open(scope: HomePlanScope): Promise<void> {
    const revision = ++this.revision;
    this.scope = scope;
    this.plan.set(null);
    this.error.set('');
    this.notice.set('');
    this.encrypted.set(scope.encrypted);
    this.inAccount.set(!!scope.remote);
    this.state.set('loading');
    try {
      let plan = await this.read(scope);
      if (!plan && this.devUrl) {
        plan = await this.fetchDevPlan(this.devUrl);
        if (plan && revision === this.revision) {
          await this.write(scope, plan);
          this.notice.set('Piantina di sviluppo caricata da local-dev.');
        }
      }
      if (revision !== this.revision) {
        return;
      }
      this.plan.set(plan);
      this.state.set('ready');
    } catch (error) {
      if (revision !== this.revision) {
        return;
      }
      this.state.set('unavailable');
      this.error.set(
        error instanceof Error ? error.message : 'Impossibile leggere la piantina salvata.',
      );
    }
  }

  close(): void {
    this.revision += 1;
    this.scope = null;
    this.plan.set(null);
    this.state.set('closed');
    this.error.set('');
    this.notice.set('');
  }

  async save(plan: HomePlan): Promise<void> {
    const scope = this.requireScope();
    const revision = this.revision;
    const updated: HomePlan = { ...plan, updatedAt: new Date().toISOString() };
    if (!isHomePlan(updated)) {
      throw new Error('La piantina non è valida: nessuna modifica è stata salvata.');
    }
    await this.write(scope, updated);
    if (revision === this.revision) {
      this.plan.set(updated);
      this.notice.set('');
    }
  }

  async remove(): Promise<void> {
    const scope = this.requireScope();
    if (scope.remote) {
      await this.remote.deleteHomePlan();
    }
    await this.removeScope(scope.id);
    if (this.scope?.id === scope.id) {
      this.plan.set(null);
    }
  }

  /** Elimina la piantina salvata in questo browser per un diario (anche non aperto). */
  async removeScope(scopeId: string): Promise<void> {
    await run('readwrite', (store) => store.delete(scopeId));
  }

  private requireScope(): HomePlanScope {
    if (!this.scope) {
      throw new Error('Apri un diario prima di modificare la piantina.');
    }
    return this.scope;
  }

  private read(scope: HomePlanScope): Promise<HomePlan | null> {
    return scope.remote ? this.readAccount(scope) : this.readLocal(scope);
  }

  private async write(scope: HomePlanScope, plan: HomePlan): Promise<void> {
    if (scope.remote) {
      await this.remote.saveHomePlan(plan);
      return;
    }
    await this.writeLocal(scope, plan);
  }

  private async readAccount(scope: HomePlanScope): Promise<HomePlan | null> {
    const stored = await this.remote.loadHomePlan();
    if (stored !== null && stored !== undefined) {
      const plan = normalizeHomePlan(stored);
      if (!plan) {
        throw new Error('La piantina dell’account non ha un formato leggibile.');
      }
      return plan;
    }
    // Le versioni precedenti tenevano la piantina dell'account solo in questo browser: la sposto nel cloud.
    const local = await this.readLocal(scope);
    if (local) {
      await this.remote.saveHomePlan(local);
      await this.removeScope(scope.id);
    }
    return local;
  }

  private async readLocal(scope: HomePlanScope): Promise<HomePlan | null> {
    const record: unknown = await run('readonly', (store) => store.get(scope.id));
    if (record === undefined) {
      return null;
    }
    if (!isStoredRecord(record)) {
      throw new Error('La piantina salvata non ha un formato leggibile.');
    }
    if (record.encrypted) {
      return this.vault.decryptJson(record.payload, isHomePlan);
    }
    const plan = normalizeHomePlan(record.plan);
    if (!plan) {
      throw new Error('La piantina salvata non ha un formato leggibile.');
    }
    return plan;
  }

  private async writeLocal(scope: HomePlanScope, plan: HomePlan): Promise<void> {
    const savedAt = new Date().toISOString();
    const record: StoredRecord = scope.encrypted
      ? { savedAt, encrypted: true, payload: await this.vault.encryptJson(plan) }
      : { savedAt, encrypted: false, plan };
    await run('readwrite', (store) => store.put(record, scope.id));
  }

  private async fetchDevPlan(url: string): Promise<HomePlan | null> {
    try {
      const response = await fetch(url, { cache: 'no-store' });
      if (!response.ok || !(response.headers.get('content-type') ?? '').includes('json')) {
        return null;
      }
      return normalizeHomePlan(await response.json());
    } catch {
      return null;
    }
  }
}
