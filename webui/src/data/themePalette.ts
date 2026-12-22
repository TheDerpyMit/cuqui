import Color from 'colorjs.io';

export type PaletteMode = 'any' | 'dark' | 'light';
type Palette = { frame: string; toolbar: string; ink: string; accent: string };

// Color.js converts perceptually uniform OKLCH colors into displayable sRGB.
// Serialize to full six-digit hex for the native theme bridge and color inputs.
function tone(lightness: number, chroma: number, hue: number): string {
  const color = new Color('oklch', [lightness, chroma, hue]).to('srgb').toGamut();
  return '#' + color.coords
    .map(channel => Math.round(Math.max(0, Math.min(1, channel)) * 255).toString(16).padStart(2, '0'))
    .join('');
}

export function minimumContrast(ink: string, backgrounds: readonly string[]) {
  return Math.min(...backgrounds.map(bg => Color.contrastWCAG21(ink, bg)));
}

function readable(lightness: number, chroma: number, hue: number, dark: boolean,
  backgrounds: readonly string[], target: number) {
  // Move toward the opposite luminance extreme while retaining the palette hue.
  for (let i = 0; i <= 16; i++) {
    const progress = i / 16;
    const color = tone(lightness + ((dark ? 1 : 0) - lightness) * progress, chroma * (1 - progress), hue);
    if (minimumContrast(color, backgrounds) >= target) return color;
  }
  return dark ? '#ffffff' : '#000000';
}

export function generatePalette(mode: PaletteMode = 'any', random = Math.random, locked: Partial<Palette> = {}): Palette {
  const range = (min: number, max: number) => min + random() * (max - min);
  const pick = <T>(choices: readonly T[]) => choices[Math.floor(random() * choices.length)];
  const surface = locked.frame ?? locked.toolbar;
  const foreground = locked.ink ?? locked.accent;
  const prefersWhite = (hex: string) => minimumContrast('#ffffff', [hex]) > minimumContrast('#000000', [hex]);
  const dark = surface ? prefersWhite(surface) : foreground ? !prefersWhite(foreground)
    : mode === 'dark' || (mode === 'any' && random() < .5);
  const anchor = Object.values(locked).map(hex => new Color(hex).to('oklch').coords)
    .filter(c => Number.isFinite(c[2])).sort((a, b) => b[1] - a[1])[0];
  const hue = anchor ? anchor[2] + range(-12, 12) : range(0, 360);
  // Explore monochromatic, analogous and split-complementary relationships.
  const harmony = pick([0, -22, 22, -48, 48, -150, 150]);
  const surfaceHue = (hue + harmony + 360) % 360;
  const accentHue = (hue + pick([0, 28, -28, 60, -60, 150, 210, 180]) + 360) % 360;
  const chroma = range(.018, .095);
  const frameL = dark ? range(.18, .29) : range(.82, .91);
  const toolbarL = dark ? frameL + range(.085, .135) : range(.955, .99);
  function surfaceColor(l: number, c: number, h: number) {
    return foreground ? readable(l, c, h, !dark, [foreground], 4.5) : tone(l, c, h);
  }
  const frame = locked.frame ?? surfaceColor(frameL, chroma, hue);
  const toolbar = locked.toolbar ?? surfaceColor(toolbarL, dark ? chroma * range(.55, 1) : chroma * range(.12, .52), surfaceHue);
  const surfaces = [frame, toolbar];
  const ink = locked.ink ?? readable(dark ? range(.92, .98) : range(.20, .32),
    chroma * .28, hue, dark, surfaces, 7);
  const accent = locked.accent ?? readable(dark ? range(.72, .84) : range(.36, .49),
    range(.07, .17), accentHue, dark, surfaces, 4.5);
  return { frame, toolbar, ink, accent };
}
