import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { parseCustomization, serializeCustomization, encodeCursor, validateShaderSource, recolorPixels } from '../src/data/customizationFiles.ts';

// A valid 32 × 32 RGBA PNG (including CRCs) without a browser or fixture file.
function chunk(type, data) {
  const header = Buffer.alloc(8);
  header.writeUInt32BE(data.length);
  header.write(type, 4);
  let crc = 0xffffffff;
  for (const byte of Buffer.concat([Buffer.from(type), data])) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
  return Buffer.concat([header, data, tail]);
}
function png(width = 32) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(32, 4);
  header.set([8, 6], 8);
  return 'data:image/png;base64,' + Buffer.concat([
    Buffer.from([137,80,78,71,13,10,26,10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.alloc((width * 4 + 1) * 32, 0))),
    chunk('IEND', Buffer.alloc(0)),
  ]).toString('base64');
}
const icon = { url: png(), x: 3, y: 9 };
const theme = { kind: 'theme', data: { name: 'Test', frame: '#112233', toolbar: '#334455', ink: '#ffffff', accent: '#ff9933' } };
const shader = { kind: 'shader', data: { label: 'Ripples', source: 'vec3 effect(vec2 uv, float time) { return vec3(uv, 0.0); }' } };
const cursors = { kind: 'cursors', data: { name: 'Pack', icons: [icon, icon, icon] } };

test('presets, theme palettes, GLSL and cursors round-trip', () => {
  for (const payload of [theme, shader, cursors, { kind: 'theme', data: { preset: 'hearth-espresso' } },
    { kind: 'shader', data: { preset: 'fluid-warp' } }]) {
    assert.deepEqual(parseCustomization(serializeCustomization(payload), payload.kind), payload);
  }
});
test('reject incompatible files and sanitize unrelated settings', () => {
  const raw = serializeCustomization(theme);
  assert.throws(() => parseCustomization(raw, 'shader'));
  assert.throws(() => parseCustomization(raw.replace('"version": 1', '"version": 2')));
  assert.throws(() => parseCustomization(' '.repeat(65537)));
  assert.throws(() => parseCustomization('[]'));
  assert.throws(() => serializeCustomization({ ...theme, data: { ...theme.data, ink: 'url(https://example.org)' } }));
  assert.deepEqual(parseCustomization(serializeCustomization({ ...theme, data: { ...theme.data, id: 'ignored', prefs: { arbitrary: true } } })), theme);
});
test('cursor files reject remote URLs, invalid dimensions and hotspots', () => {
  for (const invalid of [{ ...icon, url: 'https://example.org/icon.png' }, { ...icon, url: png(64) },
    { ...icon, x: -1 }, { ...icon, y: 32 }, { ...icon, x: 1.5 }]) {
    assert.throws(() => serializeCustomization({ ...cursors, data: { name: 'Pack', icons: [invalid, icon, icon] } }));
  }
  assert.throws(() => serializeCustomization({ ...cursors, data: { name: 'Pack', icons: [icon] } }));
});
test('exported .cur embeds the original PNG and exact hotspot', () => {
  const bytes = Buffer.from(encodeCursor(icon), 'base64');
  assert.deepEqual([...bytes.subarray(0, 10)], [0,0,2,0,1,0,32,32,0,0]);
  assert.equal(bytes.readUInt16LE(10), 3);
  assert.equal(bytes.readUInt16LE(12), 9);
  assert.equal(bytes.readUInt32LE(14), bytes.length - 22);
  assert.equal(bytes.readUInt32LE(18), 22);
  assert.deepEqual(bytes.subarray(22), Buffer.from(icon.url.slice(22), 'base64'));
});
test('shader imports use the same loop and directive restrictions as previews', () => {
  assert.doesNotThrow(() => validateShaderSource(shader.data.source));
  for (const unsafe of ['while(true) {}', '#define X 1', 'uniform float test;', 'void main() {}', ' '.repeat(8193)]) {
    assert.throws(() => serializeCustomization({ ...shader, data: { label: 'Invalid', source: unsafe } }));
  }
});
test('recoloring preserves the transparency mask of imported cursor artwork', () => {
  const pixels = new Uint8ClampedArray([0,0,0,255, 255,255,255,124, 128,128,128,0]);
  recolorPixels(pixels, '#ff8800', '#110022');
  assert.deepEqual([...pixels], [17,0,34,255, 255,136,0,124, 136,68,17,0]);
});
