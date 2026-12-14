export interface CuquiSpace {
  id: string;
  label: string;
}

export interface QuickShortcut {
  id: string;
  label: string;
  url: string;
  icon?: string;
}

export const MAX_SPACES = 6;
export const MAX_SHORTCUTS = 16;

export const DEFAULT_SPACES: CuquiSpace[] = [
  { id: 'personal', label: 'Personal' },
  { id: 'studio', label: 'Studio' },
  { id: 'roam', label: 'Roam' },
];

export const SPACES_STORAGE_KEY = 'cuqui.spaces';
export const SHORTCUTS_STORAGE_KEY = 'cuqui.shortcuts';

export function slugifySpace(value: string, fallback = 'space'): string {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || fallback;
}

function uniqueId(base: string, used: Set<string>): string {
  let id = base;
  let n = 2;
  while (used.has(id)) {
    id = `${base}-${n}`;
    n += 1;
  }
  used.add(id);
  return id;
}

export function normalizeSpaces(input: unknown): CuquiSpace[] {
  const list = Array.isArray(input) ? input : [];
  const used = new Set<string>();
  const spaces: CuquiSpace[] = [];
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Partial<CuquiSpace>;
    const label = String(item.label ?? '').trim().slice(0, 24);
    if (!label) continue;
    const id = uniqueId(slugifySpace(String(item.id ?? ''), slugifySpace(label)), used);
    spaces.push({ id, label });
    if (spaces.length >= MAX_SPACES) break;
  }
  return spaces.length > 0 ? spaces : [...DEFAULT_SPACES];
}

export function normalizeShortcutUrl(value: string): string {
  const raw = value.trim();
  if (!raw) return '';
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw) && !/^[a-z]:\\/i.test(raw)) return raw;
  if (/^(about|chrome|file|data|moz-extension):/i.test(raw)) return raw;
  return `https://${raw.replace(/^\/+/, '')}`;
}

export function normalizeShortcuts(input: unknown): QuickShortcut[] {
  const list = Array.isArray(input) ? input : [];
  const used = new Set<string>();
  const shortcuts: QuickShortcut[] = [];
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Partial<QuickShortcut>;
    const url = normalizeShortcutUrl(String(item.url ?? ''));
    const label = String(item.label ?? '').trim().slice(0, 28) || url;
    if (!url || !label) continue;
    const id = uniqueId(slugifySpace(String(item.id ?? ''), slugifySpace(label, 'shortcut')), used);
    shortcuts.push({ id, label, url, icon: String(item.icon ?? '').slice(0, 12) });
    if (shortcuts.length >= MAX_SHORTCUTS) break;
  }
  return shortcuts;
}

export function spaceLabel(spaces: CuquiSpace[], spaceId: string): string {
  return spaces.find((space) => space.id === spaceId)?.label ?? spaces[0]?.label ?? 'Personal';
}

export function readStoredJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeStoredJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be blocked in private or chrome contexts.
  }
}
