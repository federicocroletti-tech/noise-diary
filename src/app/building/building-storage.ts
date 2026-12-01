/** Archivio IndexedDB della palazzina: modulo leggero, usabile anche dalla shell senza caricare la sezione. */
const DB_NAME = 'noise-diary-buildings';
const STORE = 'buildings';

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(
      new Error('Archivio del browser non disponibile: la palazzina non può essere salvata.'),
    );
  }
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Impossibile aprire l’archivio della palazzina.'));
  });
}

export async function runBuildingStore<T>(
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

/** Elimina la palazzina salvata in questo browser per un diario (anche non aperto). */
export async function deleteBuildingRecord(scopeId: string): Promise<void> {
  await runBuildingStore('readwrite', (store) => store.delete(scopeId));
}
