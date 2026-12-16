import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

globalThis.JSWindowActorParent = class {};
globalThis.JSWindowActorChild = class {};
globalThis.ChromeUtils = { registerWindowActor() {} };
const path = new URL('../overlay/browser/components/cuqui/', import.meta.url);
async function load(file) {
  const source = (await readFile(new URL(file, path), 'utf8'))
    .replace('import { setTimeout, clearTimeout } from "resource://gre/modules/Timer.sys.mjs";', '');
  return import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
}
const { hasProtectedMedia, canSafelyDiscard, sleepTab } = await load('CuquiMedia.sys.mjs');
const { CuquiMediaChild } = await load('CuquiMediaChild.sys.mjs');
function tab(playing = false) {
  const attrs = new Set();
  const context = {
    children: [],
    mediaController: {},
    currentWindowGlobal: {
      hasActivePeerConnections: () => false,
      getActor: () => ({ sendQuery: async () => playing }),
    },
  };
  let discards = 0;
  return {
    linkedPanel: 'panel', lastAccessed: 0, dataset: {},
    linkedBrowser: { isRemoteBrowser: true, browsingContext: context },
    hasAttribute: name => attrs.has(name), attrs,
    ownerGlobal: { gBrowser: {
      prepareDiscardBrowser: async () => {},
      discardBrowser: () => { ++discards; return true; },
    }},
    get discards() { return discards; },
  };
}
test('audible, PiP, sharing, and media controller tabs are protected', () => {
  const t = tab();
  for (const attr of ['soundplaying', 'pictureinpicture', 'sharing', 'activemedia-blocked']) {
    t.attrs.add(attr);
    assert.equal(hasProtectedMedia(t), true, attr);
    t.attrs.delete(attr);
  }
  t.linkedBrowser.browsingContext.mediaController.isPlaying = true;
  assert.equal(hasProtectedMedia(t), true);
});
test('playing frame (even if muted) prevents sleeping; idle tab sleeps', async () => {
  const playing = tab(true);
  assert.equal(await sleepTab(playing), false);
  assert.equal(playing.discards, 0);
  const idle = tab();
  assert.equal(await sleepTab(idle), true);
  assert.equal(idle.discards, 1);
});
test('playing subframe, failed probe, and frame navigation prevent discard', async () => {
  const t = tab();
  const context = t.linkedBrowser.browsingContext;
  context.children = [tab(true).linkedBrowser.browsingContext];
  assert.equal(await canSafelyDiscard(t), false);
  context.children = [];
  context.currentWindowGlobal.getActor = () => ({ sendQuery: async () => { throw Error('navigation'); } });
  assert.equal(await canSafelyDiscard(t), false);
  context.currentWindowGlobal.getActor = () => ({ sendQuery: async () => {
    context.children.push(tab().linkedBrowser.browsingContext);
    return false;
  } });
  assert.equal(await canSafelyDiscard(t), false);
});
test('media running in a closed shadow root is detected', () => {
  const media = { paused: false, ended: false, muted: true };
  const shadow = { querySelectorAll: q => q === 'audio, video' ? [media] : [] };
  const child = new CuquiMediaChild();
  child.document = { querySelectorAll: q => q === '*' ? [{ openOrClosedShadowRoot: shadow }] : [] };
  assert.equal(child.receiveMessage({ name: 'CuquiMedia:IsPlaying' }), true);
  media.paused = true;
  assert.equal(child.receiveMessage({ name: 'CuquiMedia:IsPlaying' }), false);
});
