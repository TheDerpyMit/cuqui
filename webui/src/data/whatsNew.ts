export type ChangeCategory = 'added' | 'changed' | 'fixed' | 'removed';

export interface ReleaseChange {
  category: ChangeCategory;
  title: string;
  detail: string;
}

export interface ReleaseSection {
  id: 'quick-search' | 'tab-snap' | 'polish';
  eyebrow: string;
  title: string;
  paragraphs: string[];
}

export interface ReleaseNote {
  id: string;
  version: string;
  title: string;
  date: string;
  lead: string;
  sections: ReleaseSection[];
  changes: ReleaseChange[];
}

export const WHATS_NEW_RELEASES: readonly ReleaseNote[] = [
  {
    id: '2026-12-liquid-spotlight',
    version: 'Signature & Liquid Glass Update',
    title: 'Quick Search, Split Snap & Calm Settings',
    date: 'December 2026',
    lead:
      'This release focuses on making Cuqui faster to move around and cleaner to look at. Quick Search has been rebuilt from the ground up with optical glass and full customization, native Firefox tabs now snap directly into split view, and several cluttered settings screens have been pared back.',
    sections: [
      {
        id: 'quick-search',
        eyebrow: 'Quick Search · Ctrl + K',
        title: 'A rebuilt Spotlight bar you can actually customize',
        paragraphs: [
          'Quick Search now runs a dedicated optical Liquid Glass renderer ported from rust-glass, with an on-demand loading indicator the first time you open it so browser startup stays untouched. If you prefer a solid panel, you can turn Liquid Glass off for Quick Search anytime.',
          'Your recent searches and autocompletes now sync two-way with Firefox’s normal address bar, complete with inline ghost autocomplete and !bang shortcuts. Under the new Quick search settings tab, you can choose what searches first—Ask AI (ChatGPT, Claude, Perplexity, Gemini, Grok, Duck.ai, or a custom URL), Websites, Recent searches, or Open tabs—and tune layout, width, density, and animations.',
        ],
      },
      {
        id: 'tab-snap',
        eyebrow: 'Tabs & Split View',
        title: 'Drag any tab to the edge to split your window',
        paragraphs: [
          'Instead of replacing Firefox’s native tab strip, Cuqui reskins it to match your active theme and layers drag-to-snap split view directly on top. Drag a tab toward the left, right, top, or bottom of the viewport to preview and snap a dual-pane split, drop in the center to cancel, or drag outside the window to detach normally.',
          'Native tab groups, Spaces, tab sleeping, pinning, and reordering continue working without compromise, and closing a tab in a stacked top/bottom split now cleanly restores the full window.',
        ],
      },
      {
        id: 'polish',
        eyebrow: 'Windows Glass & Settings',
        title: 'Real desktop blur and less visual clutter',
        paragraphs: [
          'On Windows, Pure Glass now uses a native Windows Composition backdrop with a real 0–45px GPU blur radius and frost density control, instead of relying on Windows’ default opaque acrylic wash. Liquid Glass elements stay scoped strictly to Pure Glass mode so normal themes keep crisp solid buttons.',
          'Across Settings, the Performance profiler and Spaces editor have been redesigned to be easier to scan. You also get a Classic vs. Compact top bar density picker, an interactive 3D Keyboard Sound visual under Sounds, a Behind The Overlay toggle under Tweaks, and an Attribution section under General & privacy.',
        ],
      },
    ],
    changes: [
      {
        category: 'added',
        title: 'Liquid Glass Quick Search & Quick search settings tab',
        detail:
          'Optical rust-glass renderer with on-demand first-open loader, toggle to disable glass, source priority ordering, Ask AI provider support, two-way recent search & autocomplete sync, inline ghost completion, !bangs, and Spotlight animations.',
      },
      {
        category: 'added',
        title: 'Snap-to-split native Firefox tabs',
        detail:
          'Drag tabs to left, right, top, or bottom edges to split with animated previews and a resizable divider.',
      },
      {
        category: 'added',
        title: 'Native Windows Composition desktop blur',
        detail:
          'True GPU blur radius (0–45px), frost density, and button-only reactive Liquid Glass in Pure Glass mode.',
      },
      {
        category: 'added',
        title: 'Classic & Compact top bar density picker',
        detail:
          'Visual layout cards under Layout & window to switch toolbar density.',
      },
      {
        category: 'added',
        title: 'New Tab widget launcher & bottom-right button toggles',
        detail:
          'Open the Start Page widget editor from Settings → New tab and separately show or hide the Customize and Settings buttons.',
      },
      {
        category: 'added',
        title: 'Behind The Overlay toggle in Tweaks',
        detail:
          'Install and toggle the Mozilla-signed Behind The Overlay Firefox add-on directly from Settings → Tweaks.',
      },
      {
        category: 'added',
        title: 'Interactive 3D Keyboard Sound visual',
        detail:
          'Live 5-zone stereo preview under Sounds that responds to clicks and typing.',
      },
      {
        category: 'added',
        title: 'Consistent theming for well-known websites',
        detail:
          'Opt-in setting under Appearance that gently adapts YouTube, GitHub, Reddit, Wikipedia, ChatGPT, Claude, Discord, Twitch, Spotify Web, DuckDuckGo, X, and Google Search to follow your active Cuqui theme.',
      },
      {
        category: 'added',
        title: 'Attribution & What’s New release notes',
        detail:
          'Open-source credits & licenses and a link to reopen What’s New anytime under General & privacy.',
      },
      {
        category: 'changed',
        title: 'Redesigned Performance and Spaces settings',
        detail:
          'Simplified process/tab tables and cleaner Spaces management cards.',
      },
      {
        category: 'changed',
        title: 'Translucent Start Page Customize menu',
        detail:
          'Lightly transparent panel lets your Start Page wallpaper show through while editing widgets.',
      },
      {
        category: 'changed',
        title: 'Text-only split-screen snap hint',
        detail:
          'Removed the pill background behind the split preview label.',
      },
      {
        category: 'changed',
        title: 'Liquid Glass chrome scoped to Pure Glass mode',
        detail:
          'Standard themes keep solid buttons and clean surfaces when Pure Glass is off.',
      },
      {
        category: 'fixed',
        title: 'Stacked split-screen close blank half',
        detail:
          'Closing a tab in a top/bottom split now restores the remaining tab cleanly.',
      },
      {
        category: 'fixed',
        title: 'Quick Search typing flicker, reopen visibility, and light theme contrast',
        detail:
          'Removed per-keystroke row fade replays, cancelled close animations on reopen, and brightened light-theme glass over dark pages.',
      },
      {
        category: 'fixed',
        title: 'URL bar dropdown purple shadow and top seam cut-off',
        detail:
          'Replaced Firefox 162 Nova’s purple shadow token with a clean neutral drop shadow across both halves of the address bar popover.',
      },
      {
        category: 'fixed',
        title: 'Windows 11 context menu corner slivers',
        detail:
          'Matched menupopup corner radius to Windows 11’s native 8px popup frame.',
      },
      {
        category: 'removed',
        title: 'Character-based preset themes',
        detail:
          'Removed earlier character-inspired themes due to possible copyright and trademark concerns with their respective owners, replaced by Cuqui’s original Signature Themes.',
      },
      {
        category: 'removed',
        title: 'Settings sidebar engine badge',
        detail:
          'Removed the bottom-left "Cuqui Browser / Native engine loaded" footer box.',
      },
      {
        category: 'removed',
        title: 'Full-window hover glow and chalky glass outlines',
        detail:
          'Restricted cursor glow strictly to interactive buttons and removed bright side borders in Pure Glass.',
      },
    ],
  },
];

export function resolveReleaseForVersion(version?: string): ReleaseNote {
  if (version) {
    const normalized = version.trim().toLowerCase();
    const match = WHATS_NEW_RELEASES.find(
      rel => rel.id.toLowerCase() === normalized || rel.version.toLowerCase() === normalized,
    );
    if (match) return match;
  }
  return WHATS_NEW_RELEASES[0];
}
