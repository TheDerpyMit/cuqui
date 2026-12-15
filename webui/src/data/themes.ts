export type ThemeId = 'midnight-atlas' | 'hearth-espresso' | 'morning-cuqui' | 'meadow-collar';
export type GlassDensity = 'soft' | 'crystal' | 'mist';
export type ShaderMood = 'calm-mesh' | 'tactile-grain' | 'fluid-warp';
export type ChromeLayout = 'compact-top-bar' | 'vertical-sidebar' | 'collapsed-sidebar';

export interface CustomTheme {
  id: string;
  name: string;
  base: ThemeId;
  accent: string;
  colors: [string, string, string, string];
}

export interface ThemeMeta {
  id: ThemeId;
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
];

export const SHADER_MOODS: { id: ShaderMood; label: string }[] = [
  { id: 'calm-mesh', label: 'Calm Mesh' },
  { id: 'tactile-grain', label: 'Tactile Grain' },
  { id: 'fluid-warp', label: 'Fluid Warp' },
];

export const GLASS_DENSITIES: { id: GlassDensity; label: string }[] = [
  { id: 'soft', label: 'Soft' },
  { id: 'crystal', label: 'Crystal' },
  { id: 'mist', label: 'Mist' },
];

export function getThemeMeta(id: ThemeId): ThemeMeta {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}
