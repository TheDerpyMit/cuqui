import { THEMES, SHADER_MOODS, type ThemeId, type ShaderMood } from './themes.ts';
import type { ThemeDraft } from '../bridge/gecko';

export type CursorIcon = { url: string; x: number; y: number };
export type CursorPack = { name: string; icons: CursorIcon[] };
export type ThemeFile = { kind: 'theme'; data: { preset: ThemeId } | ThemeDraft };
export type ShaderFile = { kind: 'shader'; data: { preset: ShaderMood } | { label: string; source: string } };
export type CursorFile = { kind: 'cursors'; data: CursorPack };
export type Customization = ThemeFile | ShaderFile | CursorFile;
export const MAX_FILE_SIZE = 64 * 1024;

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Invalid customization data.');
  return value as Record<string, unknown>;
}

function name(value: unknown) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 32 || /[\x00-\x1f]/.test(value)) {
    throw Error('The customization must have a name of up to 32 characters.');
  }
  return value.trim();
}

export function validateShaderSource(source: string) {
  const clean = source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, ' ');
  if (!clean.trim() || source.length > 8192) throw Error('Enter up to 8,192 characters of GLSL.');
  if (/[#\\]|\b(for|while|do|discard|uniform|layout|main)\b/.test(clean))
    throw Error('Use a loop-free effect function without directives or extra uniforms.');
}

function pngBytes(url: unknown): Uint8Array {
  if (typeof url !== 'string' || url.length > 12000 || !/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(url))
    throw Error('Cursor images must be embedded PNGs.');
  const bytes = Uint8Array.from(atob(url.slice(22)), c => c.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  if (bytes.length < 45 || view.getUint32(0) !== 0x89504e47 || view.getUint32(4) !== 0x0d0a1a0a ||
      view.getUint32(8) !== 13 || view.getUint32(12) !== 0x49484452 ||
      view.getUint32(16) !== 32 || view.getUint32(20) !== 32)
    throw Error('Cursor images must be 32 × 32 PNGs.');
  return bytes;
}

function parseIcon(value: unknown): CursorIcon {
  const { url, x, y } = record(value);
  pngBytes(url);
  if (typeof x !== 'number' || typeof y !== 'number' || !Number.isInteger(x) || !Number.isInteger(y) ||
      x < 0 || y < 0 || x > 31 || y > 31) throw Error('Invalid cursor hotspot.');
  return { url: url as string, x, y };
}

export function parseCustomization(raw: string, expected?: Customization['kind']): Customization {
  if (new TextEncoder().encode(raw).length > MAX_FILE_SIZE) throw Error('Customization files must be under 64 KB.');
  const envelope = record(JSON.parse(raw));
  if (envelope.format !== 'cuqui-customization' || envelope.version !== 1)
    throw Error('Unsupported Cuqui customization file.');
  if (expected && envelope.kind !== expected) throw Error('Choose a file for this customization type.');
  const data = record(envelope.data);
  switch (envelope.kind) {
    case 'theme': {
      const preset = THEMES.find(t => t.id === data.preset);
      if (preset) return { kind: 'theme', data: { preset: preset.id } };
      const color = (key: string) => {
        const value = data[key];
        if (typeof value !== 'string' || !/^#[a-f0-9]{6}$/i.test(value)) throw Error('Invalid theme color.');
        return value;
      };
      return { kind: 'theme', data: { name: name(data.name), frame: color('frame'),
        toolbar: color('toolbar'), ink: color('ink'), accent: color('accent') } };
    }
    case 'shader': {
      const preset = SHADER_MOODS.find(s => s.id === data.preset);
      if (preset) return { kind: 'shader', data: { preset: preset.id } };
      if (typeof data.source !== 'string') throw Error('Missing shader code.');
      validateShaderSource(data.source);
      return { kind: 'shader', data: { label: name(data.label), source: data.source } };
    }
    case 'cursors':
      if (!Array.isArray(data.icons) || data.icons.length !== 3) throw Error('A cursor pack needs three cursors.');
      return { kind: 'cursors', data: { name: name(data.name), icons: data.icons.map(parseIcon) } };
    default: throw Error('Unknown customization type.');
  }
}

export function serializeCustomization(payload: Customization) {
  const raw = JSON.stringify({ format: 'cuqui-customization', version: 1, ...payload });
  return JSON.stringify({ format: 'cuqui-customization', version: 1, ...parseCustomization(raw) }, null, 2);
}

export async function readCustomization(file: File, expected: Customization['kind']) {
  if (file.size > MAX_FILE_SIZE) throw Error('Customization files must be under 64 KB.');
  return parseCustomization(await file.text(), expected);
}

// Standard Windows CUR container, embedding the same 32px PNG and its hotspot.
export function encodeCursor(icon: CursorIcon): string {
  const { url, x, y } = parseIcon(icon);
  const png = pngBytes(url);
  const bytes = new Uint8Array(22 + png.length);
  bytes.set([0, 0, 2, 0, 1, 0, 32, 32, 0, 0]);
  const view = new DataView(bytes.buffer);
  view.setUint16(10, x, true);
  view.setUint16(12, y, true);
  view.setUint32(14, png.length, true);
  view.setUint32(18, 22, true);
  bytes.set(png, 22);
  return btoa(String.fromCharCode(...bytes));
}

// Two-tone tint for raster cursors. Keep their alpha mask unchanged.
export function recolorPixels(pixels: Uint8ClampedArray, fill: string, outline: string) {
  const channels = (color: string) => [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
  const bright = channels(fill), dark = channels(outline);
  for (let i = 0; i < pixels.length; i += 4) {
    const l = (0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]) / 255;
    for (let c = 0; c < 3; c++) pixels[i + c] = Math.round(dark[c] + (bright[c] - dark[c]) * l);
  }
}
