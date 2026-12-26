import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
import { SIGNATURES, SIGNATURE_SHADERS, signatureForShader, signatureSource } from '../src/data/signatureThemes.ts';
import { THEMES, SHADER_MOODS, shaderForTheme } from '../src/data/themes.ts';
import { parseCustomization, serializeCustomization, validateShaderSource } from '../src/data/customizationFiles.ts';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const chrome = read('../../gecko/overlay/browser/components/cuqui/CuquiChrome.sys.mjs');
const nativeCSS = read('../../gecko/overlay/browser/components/cuqui/content/cuqui-chrome.css');
const webCSS = read('../src/styles/tokens.css');

test('ten unique Signature Themes own independent shaders and previews', () => {
  assert.equal(SIGNATURES.length, 10);
  assert.equal(THEMES.filter(t => t.signature).length, 10);
  for (const key of ['id','name','geometry','preview']) {
    assert.equal(new Set(SIGNATURES.map(s => s[key])).size, 10, key);
  }
  assert.equal(new Set(SIGNATURES.map(signatureSource)).size, 10);
  for (const s of SIGNATURES) {
    const shader = 'signature-' + s.id;
    assert.equal(signatureForShader(shader), s);
    assert.ok(SHADER_MOODS.some(m => m.id === shader));
    assert.doesNotThrow(() => validateShaderSource(signatureSource(s)));
    for (const current of ['calm-mesh','fluid-warp','effect-custom']) {
      assert.equal(shaderForTheme(s.id, current), shader);
    }
    assert.equal(shaderForTheme('midnight-atlas', shader), 'calm-mesh');
    assert.ok(nativeCSS.includes('[data-cuqui-theme="' + s.id + '"]'));
    assert.ok(webCSS.includes('[data-theme="' + s.id + '"]'));
    for (const payload of [{ kind: 'theme', data: { preset: s.id } },
      { kind: 'shader', data: { preset: shader } }]) {
      assert.deepEqual(parseCustomization(serializeCustomization(payload)), payload);
    }
  }
  assert.equal(shaderForTheme('midnight-atlas', 'effect-custom'), 'effect-custom');
});

test('native and WebUI theme registries, shader selection and retired-theme migration agree', () => {
  const prefs = new Map();
  const prefix = chrome.slice(chrome.indexOf('const SIGNATURE_THEMES'), chrome.indexOf('const VALID_LAYOUTS'));
  const context = vm.createContext({ Services: { prefs: {
    getStringPref: (key, fallback) => prefs.get(key) ?? fallback,
    setStringPref: (key, value) => prefs.set(key, value),
  } } });
  const native = vm.runInContext(prefix + '\n({ SIGNATURE_THEMES, VALID_THEMES, LIGHT_THEMES, VALID_SHADERS, RETIRED_THEMES, selectPresetShader })', context);
  assert.deepEqual([...native.SIGNATURE_THEMES].sort(), SIGNATURES.map(s => s.id).sort());
  assert.deepEqual([...native.VALID_THEMES].sort(), THEMES.map(t => t.id).sort());
  assert.deepEqual([...native.VALID_SHADERS].sort(), SHADER_MOODS.map(s => s.id).sort());
  assert.deepEqual([...native.LIGHT_THEMES].sort(), THEMES.filter(t => t.mode === 'Light').map(t => t.id).sort());
  for (const s of SIGNATURES) {
    native.selectPresetShader(s.id);
    assert.equal(prefs.get('cuqui.shader'), 'signature-' + s.id);
    native.selectPresetShader('midnight-atlas');
    assert.equal(prefs.get('cuqui.shader'), 'calm-mesh');
  }
  assert.equal(native.RETIRED_THEMES.size, 4);
  for (const [old, replacement] of native.RETIRED_THEMES) {
    assert.ok(!native.VALID_THEMES.has(old));
    assert.ok(native.VALID_THEMES.has(replacement));
    assert.ok(!native.SIGNATURE_THEMES.has(replacement));
  }
  for (const file of ['alya.webp','astolfo-white-wallpaper.webp','astolfo.webp','cuqui-astolfo.png','subaru.webp']) {
    assert.equal(existsSync(new URL('../public/' + file, import.meta.url)), false);
  }
});

function luminance(hex) {
  const rgb = hex.slice(1).match(/../g).map(v => parseInt(v, 16) / 255)
    .map(v => v <= .04045 ? v / 12.92 : ((v+.055)/1.055)**2.4);
  return .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2];
}
function contrast(a, b) {
  const [lo, hi] = [luminance(a), luminance(b)].sort((a,b) => a-b);
  return (hi+.05)/(lo+.05);
}
test('Signature Themes maintain readable chrome text and accent buttons', () => {
  for (const s of SIGNATURES) {
    assert.ok(contrast(s.ink, s.frame) >= 4.5, s.id + ' frame');
    assert.ok(contrast(s.ink, s.toolbar) >= 4.5, s.id + ' toolbar');
    assert.ok(contrast(s.frame, s.accent) >= 4.5, s.id + ' accent');
  }
});

