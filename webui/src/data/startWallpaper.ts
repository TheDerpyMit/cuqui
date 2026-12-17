import type { ThemeId } from './themes';

export async function wallpaperRequest<T>(
  mode: IDBTransactionMode,
  issue: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('cuqui.start-wallpapers', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('wallpapers');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction('wallpapers', mode);
      transaction.onabort = () => reject(transaction.error);
      const request = issue(transaction.objectStore('wallpapers'));
      transaction.oncomplete = () => resolve(request.result);
    });
  } finally {
    database.close();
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
