export type RoomKind = 'apartment' | 'cellar' | 'attic' | 'garage' | 'other';

/** Rettangolo del locale sulla pagina intera, in frazioni (0–1) di larghezza e altezza. */
export interface PlanCrop {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PlanRoom {
  id: string;
  kind: RoomKind;
  label: string;
  image: Blob;
  width: number;
  height: number;
  crop?: PlanCrop;
}

export interface StoredPlan {
  fileName: string;
  savedAt: string;
  pdf: Blob;
  rooms: PlanRoom[];
}

export interface PlanCipherPayload {
  iv: ArrayBuffer;
  ciphertext: ArrayBuffer;
}

/** Cifratura con la chiave del diario (profili locali). */
export interface PlanCipher {
  encrypt(bytes: Uint8Array): Promise<PlanCipherPayload>;
  decrypt(payload: PlanCipherPayload): Promise<ArrayBuffer>;
}

/** Diario a cui appartiene la planimetria: `account:<utente>` o `local:<profilo>`. */
export interface PlanScope {
  id: string;
  cipher?: PlanCipher;
}

type PlanRecord =
  { encrypted: false; plan: StoredPlan } | { encrypted: true; payload: PlanCipherPayload };

const DB_NAME = 'noise-diary-plans';
const STORE = 'plans';
/** Chiave unica delle versioni precedenti, condivisa da tutti i profili del browser. */
const LEGACY_KEY = 'current';

function keyFor(scope: PlanScope): string {
  return `plan:${scope.id}`;
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Impossibile aprire l’archivio planimetrie.'));
  });
}

async function run<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = action(db.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

interface PackedBlob {
  type: string;
  size: number;
}

interface PackedPlan {
  fileName: string;
  savedAt: string;
  pdf: PackedBlob;
  rooms: (Omit<PlanRoom, 'image'> & { image: PackedBlob })[];
}

async function readBytes(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === 'function') {
    return new Uint8Array(await blob.arrayBuffer());
  }
  return new Uint8Array(await new Response(blob).arrayBuffer());
}

/** Planimetria in un unico buffer: intestazione JSON seguita dai file (PDF e immagini dei locali). */
async function pack(plan: StoredPlan): Promise<Uint8Array> {
  const blobs = [plan.pdf, ...plan.rooms.map((room) => room.image)];
  const bytes = await Promise.all(blobs.map(readBytes));
  const describe = (blob: Blob, index: number): PackedBlob => ({
    type: blob.type,
    size: bytes[index].length,
  });
  const header: PackedPlan = {
    fileName: plan.fileName,
    savedAt: plan.savedAt,
    pdf: describe(plan.pdf, 0),
    rooms: plan.rooms.map((room, index) => ({ ...room, image: describe(room.image, index + 1) })),
  };
  const headerBytes = new TextEncoder().encode(JSON.stringify(header));
  const total = 4 + headerBytes.length + bytes.reduce((sum, item) => sum + item.length, 0);
  const output = new Uint8Array(total);
  new DataView(output.buffer).setUint32(0, headerBytes.length);
  output.set(headerBytes, 4);
  let offset = 4 + headerBytes.length;
  for (const item of bytes) {
    output.set(item, offset);
    offset += item.length;
  }
  return output;
}

function unpack(buffer: ArrayBuffer): StoredPlan {
  const view = new Uint8Array(buffer);
  const headerLength = new DataView(buffer).getUint32(0);
  const header = JSON.parse(
    new TextDecoder().decode(view.subarray(4, 4 + headerLength)),
  ) as PackedPlan;
  let offset = 4 + headerLength;
  const take = (packed: PackedBlob): Blob => {
    const blob = new Blob([view.slice(offset, offset + packed.size)], { type: packed.type });
    offset += packed.size;
    return blob;
  };
  const pdf = take(header.pdf);
  return {
    fileName: header.fileName,
    savedAt: header.savedAt,
    pdf,
    rooms: header.rooms.map((room) => ({ ...room, image: take(room.image) })),
  };
}

function isRecord(value: unknown): value is PlanRecord {
  return (
    value !== null &&
    typeof value === 'object' &&
    typeof (value as { encrypted?: unknown }).encrypted === 'boolean'
  );
}

async function write(scope: PlanScope, plan: StoredPlan): Promise<void> {
  const record: PlanRecord = scope.cipher
    ? { encrypted: true, payload: await scope.cipher.encrypt(await pack(plan)) }
    : { encrypted: false, plan };
  await run('readwrite', (store) => store.put(record, keyFor(scope)));
}

async function read(scope: PlanScope): Promise<StoredPlan | undefined> {
  const record: unknown = await run('readonly', (store) => store.get(keyFor(scope)));
  if (record !== undefined) {
    if (!isRecord(record)) {
      throw new Error('La planimetria salvata non ha un formato leggibile.');
    }
    if (!record.encrypted) {
      return record.plan;
    }
    if (!scope.cipher) {
      throw new Error('La planimetria è cifrata: sblocca il profilo per leggerla.');
    }
    return unpack(await scope.cipher.decrypt(record.payload));
  }
  // Le versioni precedenti salvavano una sola planimetria per browser: la assegno al primo diario che la apre.
  const legacy = await run<StoredPlan | undefined>('readonly', (store) => store.get(LEGACY_KEY));
  if (legacy) {
    await write(scope, legacy);
    await run('readwrite', (store) => store.delete(LEGACY_KEY));
  }
  return legacy;
}

/** Planimetrie PDF salvate nel browser, separate per diario e cifrate nei profili locali. */
export const PlanStore = {
  load: (scope: PlanScope) => read(scope),
  save: (scope: PlanScope, plan: StoredPlan) => write(scope, plan),
  clear: (scope: PlanScope) => run('readwrite', (store) => store.delete(keyFor(scope))),
  /** Elimina la planimetria di un diario anche se non è aperto (es. profilo eliminato). */
  clearScope: (scopeId: string) =>
    run('readwrite', (store) => store.delete(keyFor({ id: scopeId }))),
};
