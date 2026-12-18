import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

// Stub the Gecko globals CuquiAdblock.sys.mjs touches, then load the module
// from source so the Necko observer logic runs on plain Node.
const observers = new Map();
const prefObservers = [];
const prefs = new Map([['cuqui.adblock.enabled', true]]);
globalThis.Services = {
  obs: {
    addObserver(observer, topic) {
      assert.equal(observers.has(topic), false, `duplicate observer for ${topic}`);
      observers.set(topic, observer);
    },
    removeObserver(observer, topic) {
      if (observers.get(topic) === observer) observers.delete(topic);
    },
  },
  prefs: {
    getBoolPref(name, fallback) { return prefs.has(name) ? prefs.get(name) : fallback; },
    addObserver(name, observer) { prefObservers.push({ name, observer }); },
    removeObserver(name, observer) {
      const index = prefObservers.findIndex(e => e.name === name && e.observer === observer);
      if (index >= 0) prefObservers.splice(index, 1);
    },
  },
};
globalThis.Ci = {
  nsIHttpChannel: Symbol('nsIHttpChannel'),
  nsIContentPolicy: { TYPE_DOCUMENT: 6, TYPE_SCRIPT: 2 },
};
globalThis.Cr = { NS_ERROR_ABORT: 0x80004004 };

const requests = [];
const enabled = [];
let blockResult = () => false;
globalThis.CuquiNative = {
  shouldBlockRequest(url, host) {
    requests.push([url, host]);
    return blockResult(url, host);
  },
  setAdblockEnabled(value) { enabled.push(value); },
};

const path = new URL('../overlay/browser/components/cuqui/', import.meta.url);
const source = (await readFile(new URL('CuquiAdblock.sys.mjs', path), 'utf8'))
  .replace('import { CuquiNative } from "moz-src:///browser/components/cuqui/CuquiNative.sys.mjs";', '');
const { CuquiAdblock } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));

function channel(url, { document = false, host = 'news.example.com', browsingContext = true } = {}) {
  const ch = {
    URI: { spec: url },
    loadInfo: {
      externalContentPolicyType: document ? 6 : 2,
      browsingContext: browsingContext ? { top: { currentURI: { host } } } : null,
      loadingPrincipal: browsingContext ? null : { URI: { host } },
    },
    cancelled: 0,
    cancel(code) { ch.cancelled = code; },
  };
  ch.QueryInterface = iface => {
    if (iface !== globalThis.Ci.nsIHttpChannel) throw new Error('unexpected interface');
    return ch;
  };
  return ch;
}

const observer = () => observers.get('http-on-modify-request');
const firstWindow = {};

test('blocking subresource requests cancels the channel with first-party context', () => {
  CuquiAdblock.init(firstWindow);
  assert.equal(typeof observer()?.observe, 'function');
  assert.deepEqual(enabled, [true], 'enabled preference is applied on init');

  blockResult = url => url.includes('/gtag/js');
  const ch = channel('http://127.0.0.1:8888/gtag/js?id=G-TEST');
  observer().observe(ch, 'http-on-modify-request');
  assert.equal(ch.cancelled, 0x80004004);
  assert.deepEqual(requests.at(-1), ['http://127.0.0.1:8888/gtag/js?id=G-TEST', 'news.example.com']);

  const ok = channel('https://cdn.example.com/app.js');
  observer().observe(ok, 'http-on-modify-request');
  assert.equal(ok.cancelled, 0, 'non-matching request passes through');
});

test('top-level documents and non-network schemes are never blocked', () => {
  blockResult = () => true;
  const before = requests.length;

  const document = channel('https://tracker.example/ad', { document: true });
  observer().observe(document, 'http-on-modify-request');
  assert.equal(document.cancelled, 0);

  const internal = channel('chrome://cuqui/content/webui/index.html?page=start');
  observer().observe(internal, 'http-on-modify-request');
  assert.equal(internal.cancelled, 0);

  assert.equal(requests.length, before, 'native matcher is not consulted for skipped requests');
});

test('first-party host falls back to the loading principal', () => {
  blockResult = () => false;
  const ch = channel('https://cdn.example.com/x.js', { browsingContext: false });
  observer().observe(ch, 'http-on-modify-request');
  assert.deepEqual(requests.at(-1), ['https://cdn.example.com/x.js', 'news.example.com']);
});

test('preference changes toggle the native engine', () => {
  prefs.set('cuqui.adblock.enabled', false);
  prefObservers[0].observer.observe();
  assert.deepEqual(enabled.at(-1), false);
  prefs.set('cuqui.adblock.enabled', true);
  prefObservers[0].observer.observe();
  assert.deepEqual(enabled.at(-1), true);
});

test('observer stays installed until the last window uninitializes', () => {
  const second = {};
  CuquiAdblock.init(second);
  assert.equal(observers.has('http-on-modify-request'), true);

  CuquiAdblock.uninit(firstWindow);
  assert.equal(observers.has('http-on-modify-request'), true, 'still needed by the second window');

  CuquiAdblock.uninit(second);
  assert.equal(observers.has('http-on-modify-request'), false);
  assert.equal(prefObservers.length, 0);
});
