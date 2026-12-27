import { ChromeLayout, GlassDensity, ShaderMood, ThemeId } from '../data/themes';
import { CuquiSpace, DEFAULT_SPACES, QuickShortcut } from '../data/customize';

export type SpaceKey = string;
export type GeckoPageMode = 'start' | 'theme' | 'welcome' | 'reading' | 'whats-new';

export type CuquiUpdateResult =
  | { status: 'available'; offer: number }
  | { status: 'ready'; tag: string; portable: boolean }
  | { status: 'current' | 'unsupported' | 'busy' | 'error' | 'installing' };

export type CuquiUpdateStage =
  | 'idle' | 'available' | 'checking' | 'downloading' | 'verifying' | 'ready'
  | 'rechecking' | 'installing' | 'current' | 'unsupported' | 'error';

export interface CuquiUpdateState {
  status: CuquiUpdateStage;
  automatic?: boolean;
  offer?: number;
  tag?: string;
  version?: string;
  totalBytes?: number;
  downloadedBytes?: number;
  bytesPerSecond?: number;
  portable?: boolean;
  httpStatus?: number;
  phase?: CuquiUpdateStage;
}

export interface CuquiKeyboardSettings {
  enabled: boolean;
  pack: string;
  volume: number;
  spatial: boolean;
  packs: Record<string, string>;
}

export type KeyboardSoundsPatch = Partial<Omit<CuquiKeyboardSettings, 'packs'>>;

export interface FirefoxThemeState {
  active: boolean;
  id: string;
  name: string;
  dark: boolean;
  palette: Record<string, string>;
  shaderColors: [string, string, string, string];
}

export interface ThemeDraft {
  name: string;
  frame: string;
  toolbar: string;
  ink: string;
  accent: string;
}

export type SavedTheme = ThemeDraft & { id: `custom-${string}` };

export interface CuquiGeckoState {
  savedThemes?: SavedTheme[];
  customId?: SavedTheme['id'];
  theme: ThemeId;
  firefoxTheme: FirefoxThemeState;
  glass: GlassDensity;
  effects?: import('../data/themes').SavedEffect[];
  shader: ShaderMood;
  layout: ChromeLayout;
  compactDensity: boolean;
  tabSnap: boolean;
  smoothScroll: boolean;
  showSpaces: boolean;
  frameless: boolean;
  startOptions: string;
  quickSearchOptions: string;
  pureGlass: boolean;
  pureFrost: number;
  pureBlur: number;
  reactiveGlass: boolean;
  glassComponents: boolean;
  pureTint: string;
  liveGlass: boolean;
  glassRadius: number;
  glassFollowTheme: boolean;
  frostColor: string;
  frostTint: number;
  windows: boolean;
  preferCuquiTheme: boolean;
  themeWebsites: boolean;
  lightweight: boolean;
  shaderPaused: boolean;
  activeSpace: SpaceKey;
  spaces: CuquiSpace[];
  shortcuts: QuickShortcut[];
  nativeRustLoaded: boolean;
  rustVersion: string;
  unlockify: boolean;
  spotifyAdBlock: boolean;
  inertiaScroll: boolean;
  inertiaGlide: 'slow' | 'medium' | 'long';
  behindTheOverlay: boolean;
  idleSleepMs: number;
  onboardingCompleted: boolean;
}

export interface AppearancePatch {
  theme?: ThemeId | SavedTheme['id'];
  glass?: GlassDensity;
  shader?: ShaderMood;
  layout?: ChromeLayout;
  compactDensity?: boolean;
  tabSnap?: boolean;
  smoothScroll?: boolean;
  showSpaces?: boolean;
  frameless?: boolean;
  pureGlass?: boolean;
  pureFrost?: number;
  pureBlur?: number;
  reactiveGlass?: boolean;
  glassComponents?: boolean;
  pureTint?: string;
  liveGlass?: CuquiGeckoState['liveGlass'];
  glassRadius?: number;
  glassFollowTheme?: boolean;
  frostColor?: string;
  frostTint?: number;
  lightweight?: boolean;
  shaderPaused?: boolean;
  preferCuquiTheme?: boolean;
  themeWebsites?: boolean;
  onboardingCompleted?: boolean;
}

export interface CuquiProcessUsage {
  pid: number;
  type: string;
  ram: number;
  cpu: number | null;
}

export interface CuquiTabUsage {
  id: string;
  title: string;
  site: string;
  state: 'active' | 'idle' | 'sleeping' | 'protected' | 'pinned' | 'unavailable';
  otherWindow: boolean;
  space: string;
  ram: number | null;
  cpu: number | null;
  shared: boolean;
  canSleep: boolean;
  canTerminate: boolean;
}

export interface CuquiPerformanceSnapshot {
  cpu: number;
  ram: number;
  cpuLimit: number;
  ramLimit: number;
  cpuStatus: string;
  partial?: boolean;
  processes: CuquiProcessUsage[];
  tabs: CuquiTabUsage[];
}

export type CuquiTabActionStatus = 'slept' | 'closed' | 'close-requested' | 'protected' | 'busy' | 'missing' | 'invalid' | 'error';

export interface CuquiGeckoBridge {
  resources: (patch?: { cpuLimit?: number; ramLimit?: number }) => Promise<{
    cpu: number; ram: number; cpuLimit: number; ramLimit: number; cpuStatus: string;
  }>;
  getState: () => CuquiGeckoState;
  openDesigner: (kind?: 'effects' | 'designer', id?: string, draft?: string) => boolean;
  editorDraft: () => string;
  saveCustomizationFile: (kind: 'theme' | 'shader' | 'cursors' | 'cursor', name: string, raw: string) => Promise<boolean>;
  editingId: () => string;
  deleteCustom: (kind: 'effects' | 'designer', id: string) => boolean;
  saveEffect: (name: string, source: string, thumbnail?: string) => boolean;
  previewTheme: (colors: ThemeDraft) => {
    dark: boolean;
    webui: Record<string, string>;
    shaderColors: FirefoxThemeState['shaderColors'];
  };
  saveTheme: (draft: ThemeDraft) => boolean;
  setAppearance: (patch: AppearancePatch) => void;
  setDefaultBrowser: () => void;
  buildInfo: () => { alpha: boolean; cuqui: string; gecko: string; patch: string; date: string };
  getUpdateState: () => CuquiUpdateState;
  setAutoUpdates: (enabled: boolean) => CuquiUpdateState;
  downloadUpdate: (offer: number) => Promise<CuquiUpdateResult>;
  prepareUpdate: () => Promise<CuquiUpdateResult>;
  installUpdate: () => Promise<CuquiUpdateResult>;
  deleteCustomCursors: (expected: string) => string;
  getCursors: () => string;
  setCursors: (pack: string) => string;
  getKeyboardSounds: () => CuquiKeyboardSettings;
  browserSoundNames: () => Record<string, string>;
  saveBrowserSound: (action: string, file: File | null) => Promise<boolean>;
  previewBrowserSound: (action: string) => Promise<boolean | 'private' | 'unavailable'>;
  getBrowserSounds: () => boolean;
  setBrowserSounds: (enabled: boolean) => boolean;
  setKeyboardSounds: (patch: KeyboardSoundsPatch) => CuquiKeyboardSettings;
  previewKeyboardSound: (code: string, phase: 'press' | 'release') => void;
  setUnlockify: (enabled: boolean) => void;
  setSpotifyAdBlock: (enabled: boolean) => void;
  setInertiaScroll?: (enabled: boolean) => void;
  setInertiaGlide?: (glide: 'slow' | 'medium' | 'long') => void;
  setBehindTheOverlay?: (enabled: boolean) => Promise<{ enabled: boolean; ok: boolean }>;
  setIdleSleepMs: (ms: number) => void;
  performanceProfile: () => Promise<CuquiPerformanceSnapshot>;
  managePerformanceTab: (id: string, action: 'sleep' | 'terminate') => Promise<{ status: CuquiTabActionStatus }>;
  switchSpace: (space: SpaceKey) => void;
  setSpaces: (spaces: CuquiSpace[]) => void;
  homePrivate: () => boolean;
  homeLinks: (kind:string, folder?:string) => Promise<{ title:string; url?:string; folder?:string; closedId?:number }[]>;
  restoreHomeTab: (id:number) => void;
  getStartOptions: () => string;
  setStartOptions: (json: string) => void;
  getQuickSearchOptions?: () => string;
  setQuickSearchOptions?: (json: string) => void;
  clearRecentSearches?: () => Promise<boolean>;
  openQuickSearch?: () => boolean;
  getQuickSearchGlassStatus?: () => string;
  preloadQuickSearchGlass?: () => Promise<{ status: string }>;
  openNewTabCustomize?: () => boolean;
  setShortcuts: (shortcuts: QuickShortcut[]) => void;
  navigate: (input: string) => void;
  bangHint: (input: string) => {
    name: string; tag: string; host: string; completion: string; target: string | null;
  } | null;
  openMigration: () => Promise<void>;
  completeOnboarding: (openSync?: boolean) => void;
  searchEngines: () => Promise<{ names: string[]; current: string }>;
  chooseSearchEngine: (name: string) => Promise<boolean>;
  onStateChange: (cb: (state: CuquiGeckoState) => void) => () => void;
}

declare global {
  interface Window {
    cuquiGecko?: CuquiGeckoBridge;
  }
}

export const DEFAULT_GECKO_STATE: CuquiGeckoState = {
  theme: 'midnight-atlas',
  firefoxTheme: {
    active: false,
    id: 'default-theme@mozilla.org',
    name: 'Firefox Default',
    dark: true,
    palette: {},
    shaderColors: ['#0B1120', '#17223B', '#303F6A', '#DA9A63'],
  },
  glass: 'crystal',
  shader: 'calm-mesh',
  layout: 'compact-top-bar',
  compactDensity: false,
  tabSnap: true,
  smoothScroll: true,
  showSpaces: true,
  frameless: false,
  startOptions: '{}',
  quickSearchOptions: '{}',
  pureGlass: false,
  pureFrost: 35,
  pureBlur: 14,
  reactiveGlass: true,
  glassComponents: true,
  pureTint: '#101116',
  liveGlass: false,
  glassRadius: 14,
  glassFollowTheme: true,
  frostColor: "#8796ab",
  frostTint: 16,
  windows: false,
  preferCuquiTheme: true,
  themeWebsites: true,
  lightweight: false,
  shaderPaused: false,
  activeSpace: 'personal',
  spaces: [...DEFAULT_SPACES],
  shortcuts: [],
  nativeRustLoaded: false,
  rustVersion: 'cuqui-core 0.1.0',
  unlockify: false,
  spotifyAdBlock: false,
  inertiaScroll: false,
  inertiaGlide: 'medium',
  behindTheOverlay: false,
  idleSleepMs: 300_000,
  onboardingCompleted: false,
};

export function getGeckoPageMode(): GeckoPageMode | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const params = new URLSearchParams(window.location.search);
  const page = params.get('page');
  if (page === 'start' || page === 'theme' || page === 'welcome' || page === 'reading' || page === 'whats-new') {
    return page;
  }
  return null;
}

export function formatSpaceLabel(space: SpaceKey | string): string {
  if (space === 'studio') return '2';
  if (space === 'roam') return '3';
  return '1';
}
