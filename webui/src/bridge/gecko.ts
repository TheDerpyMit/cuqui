import { ChromeLayout, CustomTheme, GlassDensity, ShaderMood, ThemeId } from '../data/themes';
import { CuquiSpace, DEFAULT_SPACES, QuickShortcut } from '../data/customize';

export type SpaceKey = string;
export type GeckoPageMode = 'start' | 'theme' | 'welcome' | 'reading';

export type CuquiUpdateResult =
  | { status: 'ready'; tag: string; portable: boolean }
  | { status: 'current' | 'unsupported' | 'busy' | 'error' | 'installing' };

export interface CuquiKeyboardSettings {
  enabled: boolean;
  pack: string;
  volume: number;
  packs: Record<string, string>;
}

export type KeyboardSoundsPatch = Partial<Omit<CuquiKeyboardSettings, 'packs'>>;

export interface CuquiGeckoState {
  nativePalette?: { scheme: string; canvas: string; middle: string; ink: string; accent: string; field: string } | null;
  theme: ThemeId;
  customThemes: CustomTheme[];
  customThemeId: string;
  glass: GlassDensity;
  shader: ShaderMood;
  layout: ChromeLayout;
  showSpaces: boolean;
  frameless: boolean;
  autoHide: boolean;
  startOptions: string;
  backdrop: 'solid' | 'frost' | 'clear';
  windowTransparency: number;
  frostClarity: boolean;
  frostColor: string;
  frostTint: number;
  windows: boolean;
  shaderPaused: boolean;
  activeSpace: SpaceKey;
  spaces: CuquiSpace[];
  shortcuts: QuickShortcut[];
  isDefaultBrowser: boolean;
  nativeRustLoaded: boolean;
  rustVersion: string;
  idleSleepMs: number;
  onboardingCompleted: boolean;
}

export interface AppearancePatch {
  theme?: ThemeId;
  customThemeId?: string;
  saveCustomTheme?: CustomTheme;
  removeCustomTheme?: string;
  glass?: GlassDensity;
  shader?: ShaderMood;
  layout?: ChromeLayout;
  showSpaces?: boolean;
  frameless?: boolean;
  autoHide?: boolean;
  backdrop?: CuquiGeckoState['backdrop'];
  windowTransparency?: number;
  frostClarity?: boolean;
  frostColor?: string;
  frostTint?: number;
  shaderPaused?: boolean;
  onboardingCompleted?: boolean;
}

export interface CuquiGeckoBridge {
  resources: (patch?: { cpuLimit?: number; ramLimit?: number }) => Promise<{
    cpu: number; ram: number; cpuLimit: number; ramLimit: number; cpuStatus: string;
  }>;
  getState: () => CuquiGeckoState;
  setAppearance: (patch: AppearancePatch) => void;
  setDefaultBrowser: () => void;
  buildInfo: () => { cuqui: string; gecko: string; patch: string; date: string };
  prepareUpdate: () => Promise<CuquiUpdateResult>;
  installUpdate: () => Promise<CuquiUpdateResult>;
  getKeyboardSounds: () => CuquiKeyboardSettings;
  getBrowserSounds: () => boolean;
  setBrowserSounds: (enabled: boolean) => boolean;
  setKeyboardSounds: (patch: KeyboardSoundsPatch) => CuquiKeyboardSettings;
  previewKeyboardSound: () => void;
  setIdleSleepMs: (ms: number) => void;
  sleepBackgroundTabsNow: () => number;
  switchSpace: (space: SpaceKey) => void;
  setSpaces: (spaces: CuquiSpace[]) => void;
  getStartOptions: () => string;
  setStartOptions: (json: string) => void;
  setShortcuts: (shortcuts: QuickShortcut[]) => void;
  navigate: (input: string) => void;
  bangHint: (input: string) => {
    name: string; tag: string; host: string; completion: string; target: string | null;
  } | null;
  completeOnboarding: () => void;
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
  glass: 'crystal',
  shader: 'calm-mesh',
  layout: 'compact-top-bar',
  showSpaces: true,
  frameless: false,
  autoHide: false,
  startOptions: '{}',
  backdrop: 'solid',
  customThemes: [],
  customThemeId: '',
  windowTransparency: 0,
  frostClarity: false,
  frostColor: "#8796ab",
  frostTint: 16,
  windows: false,
  shaderPaused: false,
  activeSpace: 'personal',
  spaces: [...DEFAULT_SPACES],
  shortcuts: [],
  isDefaultBrowser: false,
  nativeRustLoaded: false,
  rustVersion: 'cuqui-core 0.1.0',
  idleSleepMs: 300_000,
  onboardingCompleted: false,
};

export function getGeckoPageMode(): GeckoPageMode | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const params = new URLSearchParams(window.location.search);
  const page = params.get('page');
  if (page === 'start' || page === 'theme' || page === 'welcome' || page === 'reading') {
    return page;
  }
  return null;
}

export function formatSpaceLabel(space: SpaceKey | string): string {
  if (space === 'studio') return 'Studio';
  if (space === 'roam') return 'Roam';
  return 'Personal';
}
