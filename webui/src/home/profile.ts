import { useEffect, useRef, useState } from 'react';
import { wallpaperRequest } from '../data/startWallpaper';
import { cleanState, uid, type Profile } from './model';

const key = 'home:profile';
const mediaKey = (id: string) => 'home:media:' + id;
function images(p: Profile) {
  return new Set(
    p.layouts.flatMap((l) => [l.bg.media, ...l.items.map((i) => i.data.media)]).filter(Boolean) as string[],
  );
}
function read() {
  return wallpaperRequest<unknown>('readonly', (s) => s.get(key));
}
// Compare revisions inside the same transaction as the write. A stale tab must
// never silently put a deleted layout or an old version of a note back.
function save(p: Profile, files: Map<string, Blob>, recover: boolean) {
  return wallpaperRequest('readwrite', (store) => {
    const req = store.get(key);
    req.onsuccess = () => {
      const before = req.result;
      if (!recover && (before?.revision ?? 0) !== p.revision - 1) {
        store.transaction.abort();
        return;
      }
      const keep = images(p);
      if (before && !recover)
        for (const id of images(cleanState(before))) {
          if (!keep.has(id)) store.delete(mediaKey(id));
        }
      for (const [id, blob] of files) if (keep.has(id)) store.put(blob, mediaKey(id));
      store.put(p, key);
    };
    return req;
  });
}
export function useProfile(initial: Profile, isolated: boolean) {
  const [profile, setProfile] = useState(initial);
  const [mediaRevision, bump] = useState(0);
  const [ready, setReady] = useState(false);
  const [issue, setIssue] = useState('');
  const current = useRef(profile);
  const queue = useRef(Promise.resolve());
  const channel = useRef<BroadcastChannel | undefined>(undefined);
  const locked = useRef(false);
  function display(next: Profile) {
    current.current = next;
    setProfile(next);
  }
  useEffect(() => {
    if (isolated) return;
    let alive = true;
    async function refresh() {
      try {
        const data = await read();
        if (!alive) return;
        if (data !== undefined) {
          const next = cleanState(data);
          if (next.revision > current.current.revision) display(next);
        }
        setReady(true);
      } catch {
        if (alive) setIssue('Could not read this profile. Reset to restore Cuqui.');
      }
    }
    const bus = new BroadcastChannel('cuqui.home.v1');
    channel.current = bus;
    bus.onmessage = refresh;
    void refresh();
    return () => {
      alive = false;
      bus.close();
      channel.current = undefined;
    };
  }, [isolated]);
  function update(change: (p: Profile) => Profile, files = new Map<string, Blob>(), recover = false) {
    if (isolated || locked.current || (!ready && !recover)) return;
    const prev = current.current;
    const next = { ...change(prev), revision: prev.revision + 1 };
    display(next);
    queue.current = queue.current.then(async () => {
      if (locked.current) return;
      try {
        await save(next, files, recover);
        if (files.size) bump((n) => n + 1);
        if (channel.current) channel.current.postMessage(next.revision);
        else {
          const bus = new BroadcastChannel('cuqui.home.v1');
          bus.postMessage(next.revision);
          bus.close();
        }
        setReady(true);
        if (recover) setIssue('');
      } catch {
        locked.current = true;
        setIssue('Save failed or another tab changed this layout. Copy unsaved text before reloading.');
      }
    });
  }
  return { profile, mediaRevision, ready, issue, update };
}
export function usePhoto(id?: string, legacy?: string, revision = 0) {
  const [photo, setPhoto] = useState<{ key: string; url: string }>();
  const source = id ? mediaKey(id) : legacy;
  useEffect(() => {
    if (!source) {
      setPhoto(undefined);
      return;
    }
    let live = true,
      url = '';
    void wallpaperRequest<Blob>('readonly', (s) => s.get(source))
      .then((file) => {
        if (live && file instanceof Blob) {
          url = URL.createObjectURL(file);
          setPhoto({ key: source, url });
        } else if (live) setPhoto(undefined);
      })
      .catch(() => { if (live) setPhoto(undefined); });
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [source, revision]);
  return photo && photo.key === source ? photo.url : undefined;
}
// Torii shrinkImage, retaining the alpha channel and excluding active formats.
export async function shrinkImage(file: Blob) {
  if (file.size > 16000000 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
    throw Error('Invalid image');
  const img = new Image();
  img.src = URL.createObjectURL(file);
  try {
    await img.decode();
    const k = Math.min(1, 2560 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.width * k));
    c.height = Math.max(1, Math.round(img.height * k));
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob>((resolve, reject) =>
      c.toBlob((b) => (b ? resolve(b) : reject()), 'image/webp', 0.9),
    );
    return { id: uid(), blob };
  } finally {
    URL.revokeObjectURL(img.src);
  }
}
