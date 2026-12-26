import { SIGNATURES, SIGNATURE_SHADERS, type SignatureId, type SignatureShader } from './signatureThemes.ts';

export type ThemeId = 'midnight-atlas' | 'hearth-espresso' | 'morning-cuqui' | 'meadow-collar' | 'violet-night' | 'deep-tide' | 'peach-bloom' | 'blue-mist' | SignatureId;
export type GlassDensity = 'soft' | 'crystal' | 'mist';
export type ShaderMood = 'calm-mesh' | 'tactile-grain' | 'fluid-warp' | SignatureShader | `effect-${string}`;
export type SavedEffect = { id: `effect-${string}`; label: string; source: string; thumbnail?: string };
export type ChromeLayout = 'compact-top-bar' | 'vertical-sidebar' | 'collapsed-sidebar';

export interface ThemeMeta {
  id: ThemeId;
  signature?: boolean;
  name: string;
  shortName: string;
  subtitle: string;
  mode: 'Dark' | 'Light';
  swatches: [string, string, string, string];
  previewBg: string;
  previewInk: string;
  previewMuted: string;
  previewSidebar: string;
  previewViewport: string;
  previewAccent: string;
  previewHttps: string;
  meshColors: [string, string, string, string];
  grainBack: string;
  grainColors: [string, string, string];
  warpColors: [string, string, string, string];
}

export const THEMES: ThemeMeta[] = [
  {
    id: 'midnight-atlas',
    name: 'Midnight Atlas',
    shortName: 'Atlas',
    subtitle: 'Oceanic dark glass',
    mode: 'Dark',
    swatches: ['#0B1120', '#303F6A', '#DA9A63', '#889887'],
    previewBg: 'linear-gradient(135deg, rgba(20, 31, 56, 0.94) 0%, rgba(48, 63, 106, 0.82) 100%)',
    previewInk: '#F6EFE7',
    previewMuted: 'rgba(246, 239, 231, 0.68)',
    previewSidebar: 'rgba(25, 38, 68, 0.8)',
    previewViewport: 'rgba(13, 20, 38, 0.88)',
    previewAccent: '#DA9A63',
    previewHttps: '#889887',
    meshColors: ['#0B1120', '#17223B', '#303F6A', '#DA9A63'],
    grainBack: '#0B1120',
    grainColors: ['#303F6A', '#889887', '#DA9A63'],
    warpColors: ['#0B1120', '#233156', '#303F6A', '#B4754C'],
  },
  {
    id: 'hearth-espresso',
    name: 'Hearth Espresso',
    shortName: 'Espresso',
    subtitle: 'Warm roasted cocoa',
    mode: 'Dark',
    swatches: ['#140D0A', '#4E352D', '#DA9A63', '#D69B78'],
    previewBg: 'linear-gradient(135deg, rgba(28, 18, 14, 0.94) 0%, rgba(78, 53, 45, 0.84) 100%)',
    previewInk: '#FBF3EA',
    previewMuted: 'rgba(251, 243, 234, 0.68)',
    previewSidebar: 'rgba(51, 33, 27, 0.84)',
    previewViewport: 'rgba(24, 15, 12, 0.90)',
    previewAccent: '#DA9A63',
    previewHttps: '#D69B78',
    meshColors: ['#140D0A', '#281A15', '#674337', '#DA9A63'],
    grainBack: '#140D0A',
    grainColors: ['#4E352D', '#B4754C', '#D69B78'],
    warpColors: ['#140D0A', '#34241F', '#674337', '#DA9A63'],
  },
  {
    id: 'morning-cuqui',
    name: 'Morning Cuqui',
    shortName: 'Morning',
    subtitle: 'Sunlit cream parchment',
    mode: 'Light',
    swatches: ['#FAF4EC', '#E5CEB3', '#B4754C', '#5A745C'],
    previewBg: 'linear-gradient(135deg, #FAF4EC 0%, #EAD7C0 100%)',
    previewInk: '#222E4F',
    previewMuted: 'rgba(34, 46, 79, 0.72)',
    previewSidebar: 'rgba(242, 232, 219, 0.88)',
    previewViewport: 'rgba(255, 252, 248, 0.94)',
    previewAccent: '#B4754C',
    previewHttps: '#5A745C',
    meshColors: ['#FAF4EC', '#F1E3D2', '#E5CEB3', '#D8E1D7'],
    grainBack: '#FAF4EC',
    grainColors: ['#E5CEB3', '#D69B78', '#C8D6C7'],
    warpColors: ['#FAF4EC', '#F1E3D2', '#DFC6AB', '#CBD7CA'],
  },
  {
    id: 'meadow-collar',
    name: 'Meadow & Collar',
    shortName: 'Meadow',
    subtitle: 'Botanical sage & wisteria',
    mode: 'Light',
    swatches: ['#EDF3ED', '#C8D7C8', '#7D4B86', '#B4754C'],
    previewBg: 'linear-gradient(135deg, #EDF3ED 0%, #D2E0D2 100%)',
    previewInk: '#23304D',
    previewMuted: 'rgba(35, 48, 77, 0.72)',
    previewSidebar: 'rgba(226, 236, 226, 0.90)',
    previewViewport: 'rgba(252, 254, 252, 0.94)',
    previewAccent: '#7D4B86',
    previewHttps: '#527356',
    meshColors: ['#EDF3ED', '#DCE6DC', '#C8D7C8', '#E6D9EA'],
    grainBack: '#EDF3ED',
    grainColors: ['#C8D7C8', '#9C64A5', '#D69B78'],
    warpColors: ['#EDF3ED', '#DCE6DC', '#BFCFB8', '#DECFE3'],
  },
  {
    id: 'violet-night',
    name: 'Violet Night',
    shortName: 'Violet',
    subtitle: 'Deep violet and lilac',
    mode: 'Dark',
    swatches: ['#161126', '#493267', '#D3B0FF', '#F8F0FF'],
    previewBg: 'linear-gradient(135deg, #161126, #493267)',
    previewInk: '#F8F0FF',
    previewMuted: '#F8F0FFB8',
    previewSidebar: '#2E2148',
    previewViewport: '#1C152E',
    previewAccent: '#D3B0FF',
    previewHttps: '#D3B0FF',
    meshColors: ['#161126', '#251B3B', '#493267', '#2E2148'],
    grainBack: '#161126',
    grainColors: ['#251B3B', '#493267', '#2E2148'],
    warpColors: ['#161126', '#251B3B', '#493267', '#2E2148'],
  },
  {
    id: 'deep-tide',
    name: 'Deep Tide',
    shortName: 'Tide',
    subtitle: 'Deep teal and sea glass',
    mode: 'Dark',
    swatches: ['#091C20', '#24565A', '#81DFC9', '#EAFBF7'],
    previewBg: 'linear-gradient(135deg, #091C20, #24565A)',
    previewInk: '#EAFBF7',
    previewMuted: '#EAFBF7B8',
    previewSidebar: '#193C42',
    previewViewport: '#10262B',
    previewAccent: '#81DFC9',
    previewHttps: '#81DFC9',
    meshColors: ['#091C20', '#112E34', '#24565A', '#193C42'],
    grainBack: '#091C20',
    grainColors: ['#112E34', '#24565A', '#193C42'],
    warpColors: ['#091C20', '#112E34', '#24565A', '#193C42'],
  },
  {
    id: 'peach-bloom',
    name: 'Peach Bloom',
    shortName: 'Peach',
    subtitle: 'Soft peach and warm coral',
    mode: 'Light',
    swatches: ['#FFF3EC', '#F6BEAA', '#9B4237', '#40251F'],
    previewBg: 'linear-gradient(135deg, #FFF3EC, #F6BEAA)',
    previewInk: '#40251F',
    previewMuted: '#40251FB8',
    previewSidebar: '#F9D9CC',
    previewViewport: '#FFFAF6',
    previewAccent: '#9B4237',
    previewHttps: '#9B4237',
    meshColors: ['#FFF3EC', '#FADED1', '#F6BEAA', '#F9D9CC'],
    grainBack: '#FFF3EC',
    grainColors: ['#FADED1', '#F6BEAA', '#F9D9CC'],
    warpColors: ['#FFF3EC', '#FADED1', '#F6BEAA', '#F9D9CC'],
  },

  {
    id: 'blue-mist',
    name: 'Blue Mist',
    shortName: 'Mist',
    subtitle: 'Pale blue and slate',
    mode: 'Light',
    swatches: ['#EFF6FD', '#BED4EF', '#315F9B', '#182B44'],
    previewBg: 'linear-gradient(135deg, #EFF6FD, #BED4EF)',
    previewInk: '#182B44',
    previewMuted: '#182B44B8',
    previewSidebar: '#D5E5F6',
    previewViewport: '#FAFCFF',
    previewAccent: '#315F9B',
    previewHttps: '#315F9B',
    meshColors: ['#EFF6FD', '#DCE9F8', '#BED4EF', '#D5E5F6'],
    grainBack: '#EFF6FD',
    grainColors: ['#DCE9F8', '#BED4EF', '#D5E5F6'],
    warpColors: ['#EFF6FD', '#DCE9F8', '#BED4EF', '#D5E5F6'],
  },
  ...SIGNATURES.map((s): ThemeMeta => ({
    id: s.id, name: s.name, shortName: s.name, subtitle: s.subtitle,
    mode: s.mood, signature: true,
    swatches: [s.frame, s.toolbar, s.accent, s.ink],
    previewBg: s.preview, previewInk: s.ink,
    previewMuted: s.ink + 'B8', previewSidebar: s.toolbar,
    previewViewport: s.frame, previewAccent: s.accent, previewHttps: s.accent,
    meshColors: [s.colors[0], s.colors[1], s.colors[2], s.colors[3]],
    grainBack: s.colors[0], grainColors: [s.colors[1], s.colors[2], s.colors[3]],
    warpColors: [s.colors[0], s.colors[1], s.colors[2], s.colors[3]],
  })),
];

export const SHADER_MOODS: { id: ShaderMood; label: string }[] = [
  { id: 'calm-mesh', label: 'Calm Mesh' },
  { id: 'tactile-grain', label: 'Tactile Grain' },
  { id: 'fluid-warp', label: 'Fluid Warp' },
  ...SIGNATURE_SHADERS,
];

export function getThemeMeta(id: ThemeId): ThemeMeta {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

// A signature preset always selects its companion shader. Leaving the collection
// restores Calm Mesh if a signature shader was selected; custom effects survive.
export function shaderForTheme(id: ThemeId, current: ShaderMood): ShaderMood {
  return getThemeMeta(id).signature ? ('signature-' + id) as SignatureShader
    : current.startsWith('signature-') ? 'calm-mesh' : current;
}
