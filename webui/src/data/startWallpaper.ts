import type { ThemeId } from './themes';

// Coalesce concurrent profile and image reads within this document. Release
// the connection after the last transaction so upgrades are never blocked.
let connection: Promise<IDBDatabase> | undefined;
let users = 0;

function openDatabase() {
  if (connection) return connection;
  const pending = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('cuqui.start-wallpapers', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('wallpapers');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  connection = pending;
  return pending;
}

export async function wallpaperRequest<T>(
  mode: IDBTransactionMode,
  issue: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const pending = openDatabase();
  users++;
  let database: IDBDatabase | undefined;
  try {
    database = await pending;
    const db = database;
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction('wallpapers', mode);
      transaction.onabort = () => reject(transaction.error);
      const request = issue(transaction.objectStore('wallpapers'));
      transaction.oncomplete = () => resolve(request.result);
    });
  } finally {
    if (--users === 0) {
      connection = undefined;
      database?.close();
    }
  }
}

export function readWallpaper(theme: ThemeId): Promise<Blob | undefined> {
  return wallpaperRequest('readonly', store => store.get(theme));
}

export async function writeWallpaper(theme: ThemeId, image?: Blob): Promise<void> {
  if (image) {
    await wallpaperRequest('readwrite', store => store.put(image, theme));
  } else {
    await wallpaperRequest('readwrite', store => store.delete(theme));
  }
}
