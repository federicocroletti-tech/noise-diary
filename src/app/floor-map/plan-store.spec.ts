import 'fake-indexeddb/auto';
import { PlanCipher, PlanStore, StoredPlan } from './plan-store';

function plan(label: string): StoredPlan {
  return {
    fileName: `${label}.pdf`,
    savedAt: '2026-12-01T00:00:00.000Z',
    pdf: new Blob([`pdf ${label}`], { type: 'application/pdf' }),
    rooms: [
      {
        id: `room-${label}`,
        kind: 'apartment',
        label,
        image: new Blob([`image ${label}`], { type: 'image/png' }),
        width: 10,
        height: 5,
      },
    ],
  };
}

const xor = (bytes: Uint8Array) => bytes.map((value) => value ^ 0x5a);
const cipher: PlanCipher = {
  encrypt: async (bytes) => ({
    iv: new ArrayBuffer(12),
    ciphertext: xor(bytes).buffer as ArrayBuffer,
  }),
  decrypt: async (payload) => xor(new Uint8Array(payload.ciphertext)).buffer as ArrayBuffer,
};

function rawRecord(key: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('noise-diary-plans', 1);
    request.onsuccess = () => {
      const get = request.result.transaction('plans').objectStore('plans').get(key);
      get.onsuccess = () => {
        request.result.close();
        resolve(get.result);
      };
      get.onerror = () => reject(get.error);
    };
    request.onerror = () => reject(request.error);
  });
}

describe('PlanStore', () => {
  const alice = { id: 'local:alice', cipher };
  const bob = { id: 'account:bob' };

  afterEach(async () => {
    await PlanStore.clear(alice);
    await PlanStore.clear(bob);
  });

  it('keeps each diary plan separate and encrypts local profiles', async () => {
    await PlanStore.save(alice, plan('alice'));
    expect(await PlanStore.load(bob)).toBeUndefined();

    await PlanStore.save(bob, plan('bob'));
    const loaded = await PlanStore.load(alice);
    expect(loaded?.rooms[0].label).toBe('alice');
    expect(await loaded?.pdf.text()).toBe('pdf alice');
    expect(await loaded?.rooms[0].image.text()).toBe('image alice');
    expect(loaded?.rooms[0].image.type).toBe('image/png');
    expect((await PlanStore.load(bob))?.rooms[0].label).toBe('bob');

    expect(JSON.stringify(await rawRecord('plan:local:alice'))).not.toContain('alice');
    await PlanStore.clearScope('local:alice');
    expect(await PlanStore.load(alice)).toBeUndefined();
    expect(await PlanStore.load(bob)).toBeDefined();
  });

  it('moves the shared plan of older versions to the first diary that opens it', async () => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('noise-diary-plans', 1);
      request.onsuccess = () => {
        const transaction = request.result.transaction('plans', 'readwrite');
        transaction.objectStore('plans').put(plan('legacy'), 'current');
        transaction.oncomplete = () => {
          request.result.close();
          resolve();
        };
        transaction.onerror = () => reject(transaction.error);
      };
      request.onerror = () => reject(request.error);
    });

    expect((await PlanStore.load(alice))?.rooms[0].label).toBe('legacy');
    expect(await rawRecord('current')).toBeUndefined();
    expect(await PlanStore.load(bob)).toBeUndefined();
    expect((await PlanStore.load(alice))?.fileName).toBe('legacy.pdf');
  });
});
