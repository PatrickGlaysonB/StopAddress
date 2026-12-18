/**
 * IndexedDB хранилище. Все данные — только на устройстве.
 * Книги, история и настройки переживают перезапуск браузера.
 */

const DB_NAME = 'stopaddress';
const DB_VERSION = 1;

const STORES = ['book', 'history', 'settings'] as const;

export type HistoryRecord = {
  id: string;
  address: string;
  status: 'exact' | 'similar' | 'new' | 'invalid';
  network?: string;
  matchedLabel?: string;
  at: number;
};

export type Settings = {
  theme: 'dark' | 'light';
  lang: string;
  tutorialDone: boolean;
  lastExportFingerprint?: string;
  [key: string]: string | boolean | undefined;
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const name of STORES) {
        if (!db.objectStoreNames.contains(name)) {
          db.createObjectStore(name, { keyPath: 'id' });
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function idbGetAll<T>(store: string, keyPrefix?: string): Promise<T[]> {
  const db = await openDb();
  try {
    const tx = db.transaction(store, 'readonly');
    const out: T[] = await new Promise((resolve, reject) => {
      const req = tx.objectStore(store).getAll();
      req.onsuccess = () => resolve(req.result as T[]);
      req.onerror = () => reject(req.error);
    });
    return keyPrefix ? out.filter((r) => (r as { id: string }).id.startsWith(keyPrefix)) : out;
  } finally {
    db.close();
  }
}

export async function idbPutAll<T extends { id: string }>(store: string, rows: T[]): Promise<void> {
  if (rows.length === 0) return;
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      for (const row of rows) tx.objectStore(store).put(row);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function idbPut<T extends { id: string }>(store: string, row: T): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      const req = tx.objectStore(store).put(row);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

export async function idbDelete(store: string, id: string): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      const req = tx.objectStore(store).delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

export async function idbClear(store: string): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      const req = tx.objectStore(store).clear();
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}
