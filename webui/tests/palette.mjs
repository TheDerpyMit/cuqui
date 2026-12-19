import test from 'node:test';
import assert from 'node:assert/strict';
import Color from 'colorjs.io';
import { generatePalette, minimumContrast } from '../src/data/themePalette.ts';

test('generated palettes fit sRGB, preserve appearance mode and have readable text and accent', () => {
  let state = 123456789;
  const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const unique = new Set();
  const detected = new Set();
  for (const mode of ['light', 'dark', 'any']) {
    for (let i = 0; i < 160; i++) {
      const p = generatePalette(mode, random);
      for (const value of Object.values(p)) assert.match(value, /^#[0-9a-f]{6}$/);
      assert.notEqual(p.frame, p.toolbar);
      const frameLightness = new Color(p.frame).to('oklch').coords[0];
      const paletteMode = frameLightness < .5 ? 'dark' : 'light';
      if (mode === 'any') detected.add(paletteMode);
      else assert.equal(paletteMode, mode);
      assert.ok(minimumContrast(p.ink, [p.frame, p.toolbar]) >= 7);
      assert.ok(minimumContrast(p.accent, [p.frame, p.toolbar]) >= 4.5);
      unique.add(JSON.stringify(p));
    }
  }
  assert.equal(detected.size, 2);
  assert.ok(unique.size >= 475);
});

test('contrast measurement detects unreadable manually selected colors', () => {
  assert.equal(minimumContrast('#ffffff', ['#ffffff']), 1);
  assert.ok(minimumContrast('#ffffff', ['#000000', '#171717']) > 4.5);
});
