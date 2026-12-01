import 'fake-indexeddb/auto';
import { TestBed } from '@angular/core/testing';
import { EncryptedPayload, LocalVaultService } from '../services/local-vault.service';
import { createStarterPlan } from './home-plan.geometry';
import { HomePlan } from './home-plan.model';
import { HOME_PLAN_DEV_URL, HOME_PLAN_REMOTE, HomePlanStore } from './home-plan.store';

describe('HomePlanStore', () => {
  const remote = {
    stored: null as unknown,
    loadHomePlan: vi.fn(async () => remote.stored),
    saveHomePlan: vi.fn(async (plan: HomePlan) => {
      remote.stored = JSON.parse(JSON.stringify(plan));
    }),
    deleteHomePlan: vi.fn(async () => {
      remote.stored = null;
    }),
  };
  const encryptJson = vi.fn(async (value: unknown): Promise<EncryptedPayload> => ({
    iv: new Uint8Array(12).buffer,
    ciphertext: new TextEncoder().encode(`cifrato:${JSON.stringify(value)}`).buffer,
  }));
  const decryptJson = vi.fn(async (payload: EncryptedPayload) => {
    const text = new TextDecoder().decode(payload.ciphertext);
    return JSON.parse(text.replace(/^cifrato:/, '')) as HomePlan;
  });

  async function readRaw(scope: string): Promise<unknown> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('noise-diary-home-plans', 1);
      request.onsuccess = () => {
        const get = request.result.transaction('plans').objectStore('plans').get(scope);
        get.onsuccess = () => {
          request.result.close();
          resolve(get.result);
        };
        get.onerror = () => reject(get.error);
      };
      request.onerror = () => reject(request.error);
    });
  }

  beforeEach(() => {
    encryptJson.mockClear();
    decryptJson.mockClear();
    remote.stored = null;
    remote.saveHomePlan.mockClear();
    remote.deleteHomePlan.mockClear();
    TestBed.configureTestingModule({
      providers: [
        { provide: LocalVaultService, useValue: { encryptJson, decryptJson } },
        { provide: HOME_PLAN_DEV_URL, useValue: null },
        { provide: HOME_PLAN_REMOTE, useValue: remote },
      ],
    });
  });

  afterEach(async () => {
    const store = TestBed.inject(HomePlanStore);
    await store.removeScope('local:profilo-a');
    await store.removeScope('local:profilo-b');
    await store.removeScope('account:utente-a');
  });

  it('encrypts the plan of a local profile and keeps profiles separate', async () => {
    const store = TestBed.inject(HomePlanStore);
    await store.open({ id: 'local:profilo-a', encrypted: true });
    expect(store.plan()).toBeNull();

    await store.save(createStarterPlan());

    const raw = (await readRaw('local:profilo-a')) as Record<string, unknown>;
    expect(raw['encrypted']).toBe(true);
    expect(raw).not.toHaveProperty('plan');
    expect(encryptJson).toHaveBeenCalledOnce();

    await store.open({ id: 'local:profilo-b', encrypted: true });
    expect(store.plan()).toBeNull();

    await store.open({ id: 'local:profilo-a', encrypted: true });
    expect(decryptJson).toHaveBeenCalledOnce();
    expect(store.plan()?.floors[0].rooms.map((room) => room.name)).toContain('Soggiorno');
  });

  it('clears the plan from memory when the diary closes', async () => {
    const store = TestBed.inject(HomePlanStore);
    await store.open({ id: 'account:utente-a', encrypted: false });
    await store.save(createStarterPlan());
    expect(((await readRaw('account:utente-a')) as Record<string, unknown>)['encrypted']).toBe(
      false,
    );

    store.close();

    expect(store.plan()).toBeNull();
    expect(store.state()).toBe('closed');
    await expect(store.save(createStarterPlan())).rejects.toThrow('Apri un diario');
  });

  it('keeps the account plan in the cloud so every device finds it after sign-in', async () => {
    const store = TestBed.inject(HomePlanStore);
    const account = { id: 'account:utente-a', encrypted: false, remote: true };
    await store.open(account);
    expect(store.plan()).toBeNull();
    expect(store.inAccount()).toBe(true);

    await store.save(createStarterPlan());

    expect(remote.saveHomePlan).toHaveBeenCalledOnce();
    expect(await readRaw('account:utente-a')).toBeUndefined();
    store.close();
    await store.open(account);
    expect(store.plan()?.floors[0].rooms.map((room) => room.name)).toContain('Soggiorno');

    await store.remove();

    expect(remote.deleteHomePlan).toHaveBeenCalledOnce();
    expect(store.plan()).toBeNull();
  });

  it('moves an account plan kept in this browser by an earlier version into the account', async () => {
    const store = TestBed.inject(HomePlanStore);
    await store.open({ id: 'account:utente-a', encrypted: false });
    await store.save(createStarterPlan());

    await store.open({ id: 'account:utente-a', encrypted: false, remote: true });

    expect(remote.saveHomePlan).toHaveBeenCalledOnce();
    expect(store.plan()?.floors[0].rooms.map((room) => room.name)).toContain('Soggiorno');
    expect(await readRaw('account:utente-a')).toBeUndefined();
  });
});
