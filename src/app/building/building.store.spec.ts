import 'fake-indexeddb/auto';
import { TestBed } from '@angular/core/testing';
import { EncryptedPayload, LocalVaultService } from '../services/local-vault.service';
import { BuildingRegistry } from './building.model';
import { BUILDING_DEV_URL, BUILDING_REMOTE, BuildingStore } from './building.store';
import { syntheticBuilding } from './building.testing';

describe('BuildingStore', () => {
  const remote = {
    stored: null as unknown,
    loadBuilding: vi.fn(async () => remote.stored),
    saveBuilding: vi.fn(async (registry: BuildingRegistry) => {
      remote.stored = JSON.parse(JSON.stringify(registry));
    }),
    deleteBuilding: vi.fn(async () => {
      remote.stored = null;
    }),
  };
  const encryptJson = vi.fn(async (value: unknown): Promise<EncryptedPayload> => ({
    iv: new Uint8Array(12).buffer,
    ciphertext: new TextEncoder().encode(`cifrato:${JSON.stringify(value)}`).buffer,
  }));
  const decryptJson = vi.fn(async (payload: EncryptedPayload) => {
    const text = new TextDecoder().decode(payload.ciphertext);
    return JSON.parse(text.replace(/^cifrato:/, '')) as BuildingRegistry;
  });

  async function readRaw(scope: string): Promise<unknown> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('noise-diary-buildings', 1);
      request.onsuccess = () => {
        const get = request.result.transaction('buildings').objectStore('buildings').get(scope);
        get.onsuccess = () => {
          request.result.close();
          resolve(get.result);
        };
        get.onerror = () => reject(get.error);
      };
      request.onerror = () => reject(request.error);
    });
  }

  function configure(devUrl: string | null = null): BuildingStore {
    TestBed.configureTestingModule({
      providers: [
        { provide: LocalVaultService, useValue: { encryptJson, decryptJson } },
        { provide: BUILDING_DEV_URL, useValue: devUrl },
        { provide: BUILDING_REMOTE, useValue: remote },
      ],
    });
    return TestBed.inject(BuildingStore);
  }

  beforeEach(() => {
    encryptJson.mockClear();
    decryptJson.mockClear();
    remote.stored = null;
    remote.saveBuilding.mockClear();
    remote.deleteBuilding.mockClear();
  });

  afterEach(async () => {
    const store = TestBed.inject(BuildingStore);
    await store.removeScope('local:profilo-a');
    await store.removeScope('local:profilo-b');
    vi.unstubAllGlobals();
  });

  it('encrypts the building of a local profile and keeps profiles separate', async () => {
    const store = configure();
    await store.open({ id: 'local:profilo-a', encrypted: true });
    expect(store.registry()).toBeNull();

    await store.save(syntheticBuilding());

    const raw = (await readRaw('local:profilo-a')) as Record<string, unknown>;
    expect(raw['encrypted']).toBe(true);
    expect(JSON.stringify(raw)).not.toContain('Sintetic');
    await store.open({ id: 'local:profilo-b', encrypted: true });
    expect(store.registry()).toBeNull();
    await store.open({ id: 'local:profilo-a', encrypted: true });
    expect(store.registry()?.units).toHaveLength(10);
  });

  it('keeps the account building in the cloud only and clears memory on close', async () => {
    const store = configure();
    const account = { id: 'account:utente-a', encrypted: false, remote: true };
    await store.open(account);
    await store.save(syntheticBuilding());

    expect(remote.saveBuilding).toHaveBeenCalledOnce();
    expect(await readRaw('account:utente-a')).toBeUndefined();
    store.close();
    expect(store.registry()).toBeNull();
    expect(store.state()).toBe('closed');
    await expect(store.save(syntheticBuilding())).rejects.toThrow('Apri un diario');

    await store.open(account);
    expect(store.inAccount()).toBe(true);
    expect(store.registry()?.name).toBe('Palazzina sintetica di prova');
    await store.remove();
    expect(remote.deleteBuilding).toHaveBeenCalledOnce();
    expect(store.registry()).toBeNull();
  });

  it('refuses to save an invalid building', async () => {
    const store = configure();
    await store.open({ id: 'local:profilo-a', encrypted: true });
    const invalid = syntheticBuilding();
    invalid.units[0] = { ...invalid.units[0], staircaseId: 'Z' };

    await expect(store.save(invalid)).rejects.toThrow('non è valida');
    expect(encryptJson).not.toHaveBeenCalled();
  });

  it('seeds an empty diary from the development file only when one is configured', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify(syntheticBuilding()), {
          headers: { 'content-type': 'application/json' },
        }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const store = configure('dev-local/palazzina.json');

    await store.open({ id: 'local:profilo-a', encrypted: true });

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(store.notice()).toContain('local-dev');
    expect(store.registry()?.units).toHaveLength(10);
    expect(encryptJson).toHaveBeenCalledOnce();
  });
});
