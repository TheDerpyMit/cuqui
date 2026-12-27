export type QuickSearchSourceId =
  | 'websites'
  | 'ai'
  | 'recent'
  | 'suggestions'
  | 'tabs'
  | 'actions';

export type QuickSearchEmptyFocus = 'recent' | 'tabs' | 'websites' | 'actions';
export type QuickSearchGlassMaterial = 'clear' | 'regular' | 'frosted';
export type QuickSearchAnimation = 'spotlight' | 'pop' | 'fade' | 'none';
export type QuickSearchWidth = 'compact' | 'standard' | 'wide';
export type QuickSearchPosition = 'top' | 'upper' | 'center';
export type QuickSearchDensity = 'compact' | 'comfortable' | 'spacious';
export type QuickSearchAiProvider =
  | 'chatgpt'
  | 'claude'
  | 'perplexity'
  | 'gemini'
  | 'grok'
  | 'duckai'
  | 'custom';
export type QuickSearchAiTrigger = 'always' | 'questions' | 'priority';
export type QuickSearchOpenTarget = 'tab' | 'current';

export interface QuickSearchConfig {
  liquidGlass: boolean;
  glassMaterial: QuickSearchGlassMaterial;
  glassBlur: number;
  glassRefraction: number;
  glassInvertedReflections: boolean;
  reactiveGlass: boolean;
  animation: QuickSearchAnimation;
  loadingAnimations: boolean;
  width: QuickSearchWidth;
  position: QuickSearchPosition;
  density: QuickSearchDensity;
  backdropDim: number;
  showFilterChips: boolean;
  showFooterHints: boolean;
  showCategoryBadges: boolean;
  sourceOrder: QuickSearchSourceId[];
  enabledSources: Record<QuickSearchSourceId, boolean>;
  emptyFocus: QuickSearchEmptyFocus;
  maxResults: number;
  aiProvider: QuickSearchAiProvider;
  aiCustomUrl: string;
  aiTrigger: QuickSearchAiTrigger;
  syncRecentSearches: boolean;
  syncAutocompletes: boolean;
  inlineAutocomplete: boolean;
  enableBangs: boolean;
  liveWebResults: boolean;
  openIn: QuickSearchOpenTarget;
}

export const ALL_QUICK_SEARCH_SOURCES: readonly QuickSearchSourceId[] = [
  'websites',
  'recent',
  'suggestions',
  'ai',
  'tabs',
  'actions',
] as const;

export const QUICK_SEARCH_SOURCE_META: Record<
  QuickSearchSourceId,
  { label: string; description: string; badge: string }
> = {
  websites: {
    label: 'Websites & web results',
    description: 'Direct domains, visited sites, popular destinations, and live web matches.',
    badge: 'Web',
  },
  ai: {
    label: 'Ask AI',
    description: 'Send your query straight to your chosen AI assistant.',
    badge: 'AI',
  },
  recent: {
    label: 'Recent searches',
    description: 'Synced search history from your normal address bar and Quick Search.',
    badge: 'Recent',
  },
  suggestions: {
    label: 'Search suggestions',
    description: 'Live autocompletes from your default Firefox search engine.',
    badge: 'Suggest',
  },
  tabs: {
    label: 'Open tabs',
    description: 'Jump directly to matching tabs across your open browser windows.',
    badge: 'Tabs',
  },
  actions: {
    label: 'Cuqui actions & settings',
    description: 'Quickly open settings pages, history, downloads, and browser commands.',
    badge: 'Actions',
  },
};

export const AI_PROVIDER_META: Record<
  QuickSearchAiProvider,
  { label: string; host: string; template: string }
> = {
  chatgpt: {
    label: 'ChatGPT',
    host: 'chatgpt.com',
    template: 'https://chatgpt.com/?q={query}',
  },
  claude: {
    label: 'Claude',
    host: 'claude.ai',
    template: 'https://claude.ai/new?q={query}',
  },
  perplexity: {
    label: 'Perplexity',
    host: 'perplexity.ai',
    template: 'https://www.perplexity.ai/search?q={query}',
  },
  gemini: {
    label: 'Gemini',
    host: 'gemini.google.com',
    template: 'https://gemini.google.com/app?q={query}',
  },
  grok: {
    label: 'Grok',
    host: 'grok.com',
    template: 'https://grok.com/?q={query}',
  },
  duckai: {
    label: 'Duck.ai',
    host: 'duck.ai',
    template: 'https://duckduckgo.com/?q={query}&ia=chat',
  },
  custom: {
    label: 'Custom AI URL',
    host: 'custom',
    template: '',
  },
};

export const DEFAULT_QUICK_SEARCH_CONFIG: QuickSearchConfig = {
  liquidGlass: true,
  glassMaterial: 'regular',
  glassBlur: 55,
  glassRefraction: 68,
  glassInvertedReflections: true,
  reactiveGlass: true,
  animation: 'spotlight',
  loadingAnimations: true,
  width: 'standard',
  position: 'upper',
  density: 'comfortable',
  backdropDim: 34,
  showFilterChips: true,
  showFooterHints: true,
  showCategoryBadges: true,
  sourceOrder: ['websites', 'recent', 'suggestions', 'ai', 'tabs', 'actions'],
  enabledSources: {
    websites: true,
    ai: true,
    recent: true,
    suggestions: true,
    tabs: true,
    actions: true,
  },
  emptyFocus: 'recent',
  maxResults: 10,
  aiProvider: 'chatgpt',
  aiCustomUrl: '',
  aiTrigger: 'always',
  syncRecentSearches: true,
  syncAutocompletes: true,
  inlineAutocomplete: true,
  enableBangs: true,
  liveWebResults: true,
  openIn: 'tab',
};

const VALID_MATERIALS = new Set<QuickSearchGlassMaterial>(['clear', 'regular', 'frosted']);
const VALID_ANIMATIONS = new Set<QuickSearchAnimation>(['spotlight', 'pop', 'fade', 'none']);
const VALID_WIDTHS = new Set<QuickSearchWidth>(['compact', 'standard', 'wide']);
const VALID_POSITIONS = new Set<QuickSearchPosition>(['top', 'upper', 'center']);
const VALID_DENSITIES = new Set<QuickSearchDensity>(['compact', 'comfortable', 'spacious']);
const VALID_EMPTY = new Set<QuickSearchEmptyFocus>(['recent', 'tabs', 'websites', 'actions']);
const VALID_PROVIDERS = new Set<QuickSearchAiProvider>([
  'chatgpt',
  'claude',
  'perplexity',
  'gemini',
  'grok',
  'duckai',
  'custom',
]);
const VALID_TRIGGERS = new Set<QuickSearchAiTrigger>(['always', 'questions', 'priority']);
const VALID_OPEN = new Set<QuickSearchOpenTarget>(['tab', 'current']);
const VALID_SOURCES = new Set<QuickSearchSourceId>(ALL_QUICK_SEARCH_SOURCES);

function clamp(n: unknown, min: number, max: number, fallback: number): number {
  const value = typeof n === 'number' && Number.isFinite(n) ? Math.round(n) : fallback;
  return Math.max(min, Math.min(max, value));
}

export function isValidCustomAiUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  try {
    const sample = trimmed.includes('{query}')
      ? trimmed.replaceAll('{query}', 'test')
      : trimmed + 'test';
    const url = new URL(sample);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function normalizeQuickSearchConfig(raw: unknown): QuickSearchConfig {
  let obj: Record<string, unknown> = {};
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') obj = parsed as Record<string, unknown>;
    } catch {
      obj = {};
    }
  } else if (raw && typeof raw === 'object') {
    obj = raw as Record<string, unknown>;
  }

  const d = DEFAULT_QUICK_SEARCH_CONFIG;
  const order: QuickSearchSourceId[] = [];
  if (Array.isArray(obj.sourceOrder)) {
    for (const item of obj.sourceOrder) {
      if (typeof item === 'string' && VALID_SOURCES.has(item as QuickSearchSourceId)) {
        const id = item as QuickSearchSourceId;
        if (!order.includes(id)) order.push(id);
      }
    }
  }
  for (const id of ALL_QUICK_SEARCH_SOURCES) {
    if (!order.includes(id)) order.push(id);
  }

  const enabled: Record<QuickSearchSourceId, boolean> = { ...d.enabledSources };
  if (obj.enabledSources && typeof obj.enabledSources === 'object') {
    const src = obj.enabledSources as Record<string, unknown>;
    for (const id of ALL_QUICK_SEARCH_SOURCES) {
      if (typeof src[id] === 'boolean') enabled[id] = src[id] as boolean;
    }
  }

  const rawCustomUrl = typeof obj.aiCustomUrl === 'string' ? obj.aiCustomUrl.trim().slice(0, 400) : d.aiCustomUrl;

  return {
    liquidGlass: typeof obj.liquidGlass === 'boolean' ? obj.liquidGlass : d.liquidGlass,
    glassMaterial: VALID_MATERIALS.has(obj.glassMaterial as QuickSearchGlassMaterial)
      ? (obj.glassMaterial as QuickSearchGlassMaterial)
      : d.glassMaterial,
    glassBlur: clamp(obj.glassBlur, 0, 100, d.glassBlur),
    glassRefraction: clamp(obj.glassRefraction, 0, 100, d.glassRefraction),
    glassInvertedReflections:
      typeof obj.glassInvertedReflections === 'boolean'
        ? obj.glassInvertedReflections
        : d.glassInvertedReflections,
    reactiveGlass: typeof obj.reactiveGlass === 'boolean' ? obj.reactiveGlass : d.reactiveGlass,
    animation: VALID_ANIMATIONS.has(obj.animation as QuickSearchAnimation)
      ? (obj.animation as QuickSearchAnimation)
      : d.animation,
    loadingAnimations:
      typeof obj.loadingAnimations === 'boolean' ? obj.loadingAnimations : d.loadingAnimations,
    width: VALID_WIDTHS.has(obj.width as QuickSearchWidth)
      ? (obj.width as QuickSearchWidth)
      : d.width,
    position: VALID_POSITIONS.has(obj.position as QuickSearchPosition)
      ? (obj.position as QuickSearchPosition)
      : d.position,
    density: VALID_DENSITIES.has(obj.density as QuickSearchDensity)
      ? (obj.density as QuickSearchDensity)
      : d.density,
    backdropDim: clamp(obj.backdropDim, 0, 70, d.backdropDim),
    showFilterChips:
      typeof obj.showFilterChips === 'boolean' ? obj.showFilterChips : d.showFilterChips,
    showFooterHints:
      typeof obj.showFooterHints === 'boolean' ? obj.showFooterHints : d.showFooterHints,
    showCategoryBadges:
      typeof obj.showCategoryBadges === 'boolean' ? obj.showCategoryBadges : d.showCategoryBadges,
    sourceOrder: order,
    enabledSources: enabled,
    emptyFocus: VALID_EMPTY.has(obj.emptyFocus as QuickSearchEmptyFocus)
      ? (obj.emptyFocus as QuickSearchEmptyFocus)
      : d.emptyFocus,
    maxResults: clamp(obj.maxResults, 5, 16, d.maxResults),
    aiProvider: VALID_PROVIDERS.has(obj.aiProvider as QuickSearchAiProvider)
      ? (obj.aiProvider as QuickSearchAiProvider)
      : d.aiProvider,
    aiCustomUrl: isValidCustomAiUrl(rawCustomUrl) ? rawCustomUrl : '',
    aiTrigger: VALID_TRIGGERS.has(obj.aiTrigger as QuickSearchAiTrigger)
      ? (obj.aiTrigger as QuickSearchAiTrigger)
      : d.aiTrigger,
    syncRecentSearches:
      typeof obj.syncRecentSearches === 'boolean' ? obj.syncRecentSearches : d.syncRecentSearches,
    syncAutocompletes:
      typeof obj.syncAutocompletes === 'boolean' ? obj.syncAutocompletes : d.syncAutocompletes,
    inlineAutocomplete:
      typeof obj.inlineAutocomplete === 'boolean' ? obj.inlineAutocomplete : d.inlineAutocomplete,
    enableBangs: typeof obj.enableBangs === 'boolean' ? obj.enableBangs : d.enableBangs,
    liveWebResults:
      typeof obj.liveWebResults === 'boolean' ? obj.liveWebResults : d.liveWebResults,
    openIn: VALID_OPEN.has(obj.openIn as QuickSearchOpenTarget)
      ? (obj.openIn as QuickSearchOpenTarget)
      : d.openIn,
  };
}
