import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

globalThis.JSWindowActorParent = class {};
globalThis.JSWindowActorChild = class {};
const registrations = [];
globalThis.ChromeUtils = { registerWindowActor(name, options) { registrations.push({ name, options }); } };
const path = new URL('../overlay/browser/components/cuqui/', import.meta.url);
async function load(file) {
  const source = (await readFile(new URL(file, path), 'utf8'))
    .replace('import { setTimeout, clearTimeout } from "resource://gre/modules/Timer.sys.mjs";', '');
  return import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
}
const { hasProtectedMedia, canSafelyDiscard, sleepTab, initMediaProtection, CuquiMediaParent } = await load('CuquiMedia.sys.mjs');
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
    tabbrowser: {
      prepareDiscardBrowser: async () => {},
      discardBrowser: () => { ++discards; return true; },
    },
    get discards() { return discards; },
  };
}
test('read-only media actor is registered for isolated web processes and every frame', () => {
  initMediaProtection();
  initMediaProtection();
  assert.equal(registrations.length, 1);
  assert.equal(registrations[0].name, 'CuquiMedia');
  assert.equal(registrations[0].options.safeForUntrustedWebProcess, true);
  assert.equal(registrations[0].options.allFrames, true);
  assert.equal(typeof CuquiMediaParent.prototype.receiveMessage, 'undefined');
});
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
  assert.equal(await sleepTab(playing, playing.tabbrowser), false);
  assert.equal(playing.discards, 0);
  const idle = tab();
  assert.equal(await sleepTab(idle, idle.tabbrowser), true);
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

test('actor and session errors preserve the tab and report the rejection', async () => {
  const t = tab();
  const reasons = [];
  const report = (reason, detail) => reasons.push({ reason, detail });
  t.linkedBrowser.browsingContext.currentWindowGlobal.getActor = () => ({
    sendQuery: async () => { throw Error('actor unavailable'); },
  });
  assert.equal(await sleepTab(t, t.tabbrowser, 0, report), false);
  assert.equal(t.discards, 0);
  assert.match(reasons.at(-1).detail, /actor unavailable/);
  assert.equal(reasons.at(-1).reason, "media-probe-error");
  t.tabbrowser.prepareDiscardBrowser = async () => { throw Error('flush failed'); };
  assert.equal(await sleepTab(t, t.tabbrowser, 0, report), false);
  assert.equal(reasons.at(-1).reason, "session-flush-error");
  assert.equal(t.discards, 0);
});
test('missing, stale, or invalid frame responses fail closed', async () => {
  const t = tab();
  const context = t.linkedBrowser.browsingContext;
  const global = context.currentWindowGlobal;
  context.currentWindowGlobal = null;
  assert.equal(await sleepTab(t, t.tabbrowser), false);
  context.currentWindowGlobal = global;
  global.isCurrentGlobal = false;
  assert.equal(await sleepTab(t, t.tabbrowser), false);
  global.isCurrentGlobal = true;
  global.getActor = () => ({ sendQuery: async () => undefined });
  assert.equal(await sleepTab(t, t.tabbrowser), false);
  assert.equal(t.discards, 0);
});
test('Gecko may refuse unload; no force-discard is used', async () => {
  const t = tab();
  const reasons = [];
  t.tabbrowser.discardBrowser = (_tab, options) => {
    assert.notEqual(options.forceDiscard, true);
    return false;
  };
  assert.equal(await sleepTab(t, t.tabbrowser, 0, reason => reasons.push(reason)), false);
  assert.equal(reasons.at(-1), "gecko-refused-discard");
  assert.equal(t.dataset.cuquiSleeping, undefined);
});

test('explicit tabbrowser works without ownerGlobal and rejects missing or non-remote browsers', async () => {
  const t = tab();
  const reasons = [];
  const report = reason => reasons.push(reason);
  assert.equal(t.ownerGlobal, undefined);
  assert.equal(await sleepTab(t, null, 0, report), false);
  assert.equal(reasons.at(-1), 'missing-tabbrowser');
  t.linkedBrowser.isRemoteBrowser = false;
  assert.equal(await sleepTab(t, t.tabbrowser, 0, report), false);
  assert.equal(reasons.at(-1), 'non-remote-browser');
  t.linkedBrowser.isRemoteBrowser = true;
  assert.equal(await sleepTab(t, t.tabbrowser, 0, report), true);
  assert.equal(t.discards, 1);
});
