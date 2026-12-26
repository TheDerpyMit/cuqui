// Node 24+  node --test webui/tests/home.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import {
  bucketOf,
  cols,
  cleanLayout,
  cleanState,
  create,
  factory,
  fromLegacy,
  kinds,
  shownPositions,
  commitPositions,
  freePositions,
  moveFree,
  commitFree,
  snapFree,
  gridFromFree,
  gridMinimum,
  widgetMinimum,
} from '../src/home/model.ts';
import { quotes, randomQuoteIndex } from '../src/home/quotes.ts';

test('logo choices survive profile reload without exporting local media references', () => {
  const layout = factory();
  const logo = layout.items.find(item => item.type === 'logo');
  logo.data = { text: 'Orbit', media: 'local-logo' };
  for (const font of ['League Spartan', 'Times New Roman', 'Inter', 'Montserrat', 'Playfair Display', 'Roboto Mono']) {
    logo.look = { font };
    const saved = cleanLayout(layout).items.find(item => item.type === 'logo');
    assert.equal(saved.data.text, 'Orbit');
    assert.equal(saved.data.media, 'local-logo');
    assert.equal(saved.look.font, font);
    assert.equal(cleanLayout(layout, true).items.find(item => item.type === 'logo').data.media, undefined);
  }
});

test('fresh and legacy profile migration', () => {
  const fresh = fromLegacy({});
  assert.deepEqual(
    fresh.layouts[0].items.map((i) => i.type),
    ['logo', 'search', 'links'],
  );
  assert.equal(fresh.layouts[0].flow, true);
  const old = fromLegacy({
    compact: true,
    logo: false,
    slots: { Clock: 0, Calendar: 1, Weather: 3 },
    city: 'Delhi',
  });
  const items = cleanState(old).layouts[0].items;
  assert.deepEqual(
    items.map((i) => i.type),
    ['search', 'links', 'clock', 'calendar', 'weather'],
  );
  assert.equal(items[1].data.compact, true);
  assert.equal(items.at(-1).data.city, 'Delhi');
  assert.equal(fromLegacy({ tiles: false }).layouts[0].items.length, 2);
});

test('blank layouts round trip, unsupported versions and ambiguous identities fail closed', () => {
  const p = fromLegacy({});
  p.layouts[0].items = [];
  assert.equal(cleanState(p).layouts[0].items.length, 0);
  assert.throws(() => cleanState({ ...p, version: 2 }));
  assert.throws(() => cleanState({ ...p, layouts: [...p.layouts, ...p.layouts] }));
  for (const i of [{ id: 'constructor', type: 'logo' }, { id: 'safe', type: 'iframe' }, null]) {
    assert.throws(() => cleanLayout({ ...factory(), items: [i] }));
  }
  const i = create('clock');
  assert.throws(() => cleanLayout({ ...factory(), items: [i, i] }));
});

test('import is inert, style and geometry values are bounded', () => {
  const l = factory();
  l.bg = { ...l.bg, mode: 'photo', media: 'secret' };
  l.items = [
    {
      ...create('weather'),
      data: { city: 'name', media: 'secret', endsAt: 123 },
      look: { color: 'url(https://example.org)', family: 'evil";', radius: 1000, opacity: -1 },
      positions: { md: { x: 9999, y: -50, w: 1000, h: -1 } },
    },
  ];
  const safe = cleanLayout(l, true);
  assert.notEqual(safe.id, l.id);
  assert.equal(safe.bg.media, undefined);
  const i = safe.items[0];
  for (const k of ['city', 'media', 'endsAt']) assert.equal(i.data[k], undefined);
  assert.deepEqual(i.look, { radius: 96, opacity: 5 });
  assert.deepEqual(shownPositions([i], 'md')[i.id], { x: 0, y: 0, w: 24, h: gridMinimum(i, 'md').h });
});

test('all widgets fit at all breakpoints, even when imported into the same cell', () => {
  const items = kinds.map((type) => ({ ...create(type), positions: { md: { x: 20, y: 1, w: 6, h: 4 } } }));
  for (const width of [320, 699, 700, 1366, 1400, 2560]) {
    const b = bucketOf(width),
      boxes = Object.values(shownPositions(items, b));
    for (const [i, a] of boxes.entries()) {
      assert.ok(a.x >= 0 && a.x + a.w <= cols(b));
      for (const r of boxes.slice(i + 1))
        assert.ok(a.x + a.w <= r.x || r.x + r.w <= a.x || a.y + a.h <= r.y || r.y + r.h <= a.y);
    }
  }
});

test('quotes are available in imported and persisted layouts, with non-repeating shuffle', () => {
  assert.ok(kinds.includes('quote'));
  const item = create('quote');
  item.data = { hideAuthor: true, offlineQuotes: true };
  const layout = { ...factory(), items: [item], flow: false };
  assert.equal(cleanLayout(layout, true).items[0].type, 'quote');
  assert.equal(cleanLayout(layout, true).items[0].data.hideAuthor, true);
  assert.equal(cleanLayout(layout, false).items[0].data.offlineQuotes, true);
  assert.ok(quotes.length >= 16);
  for (let previous = -1; previous < quotes.length; previous++) {
    for (const r of [0, 0.5, 0.99999]) {
      const next = randomQuoteIndex(previous, () => r);
      assert.ok(quotes[next]);
      assert.notEqual(next, previous);
    }
  }
});

test('widget minimums repair old sizes and prevent tiny grid and free resizes', () => {
  for (const width of [280, 699, 700, 1200, 1920]) {
    const b = bucketOf(width);
    for (const kind of kinds) {
      for (const compact of [false, true]) {
        const item = create(kind);
        item.data.compact = compact;
        item.positions[b] = { x: 7, y: 0, w: 2, h: 2 };
        item.free = { [b]: { x: .95, y: 0, w: .05, h: 62, layer: 0 } };
        const min = widgetMinimum(item, width, 16);
        const grid = shownPositions([item], b, width, 16)[item.id];
        const gm = gridMinimum(item, b, width, 16);
        assert.ok(grid.w >= gm.w && grid.h >= gm.h);
        assert.ok(grid.x + grid.w <= cols(b));
        const box = freePositions([item], b, width, 16)[item.id];
        assert.ok(box.w * width >= min.w - 1e-6 && box.h >= min.h);
        assert.ok(box.x + box.w <= 1 + 1e-6);
        const resized = moveFree(box, width, -2000, -2000, true, min);
        assert.ok(resized.w * width >= min.w - 1e-6 && resized.h >= min.h);
        const snapped = snapFree(resized, [], width, resized.h - 3, true, 7, min).box;
        assert.ok(snapped.w * width >= min.w - 1e-6 && snapped.h >= min.h);
      }
    }
  }
  const links = create('links');
  assert.ok(widgetMinimum(links, 1200, 5).h > 72);
  assert.ok(widgetMinimum(links, 320, 16).h > widgetMinimum(links, 1200, 16).h);
  links.data.compact = true;
  assert.ok(widgetMinimum(links, 1200, 5).h < widgetMinimum(create('links'), 1200, 5).h);
});

test('small-screen edits do not overwrite desktop geometry or shared Space selection', () => {
  const p = fromLegacy({});
  const l = p.layouts[0];
  const md = shownPositions(l.items, 'md');
  const edited = commitPositions(l, 'sm', { logo: { x: 0, y: 8, w: 6, h: 5 } });
  assert.deepEqual(shownPositions(edited.items, 'md'), md);
  p.layouts.push(factory('custom'));
  p.spaces = { personal: 'custom', stale: 'missing' };
  assert.deepEqual(cleanState(p).spaces, { personal: 'custom' });
});

const src = readFileSync(
  new URL('../../gecko/overlay/browser/components/cuqui/CuquiChrome.sys.mjs', import.meta.url),
  'utf8',
).replace(/\r\n/g, '\n');
function bridge(isPrivate) {
  const doc = { documentURI: 'chrome://cuqui/content/webui/index.html?page=start' };
  const contentWin = { document: doc, browsingContext: { usePrivateBrowsing: isPrivate, top: {} } };
  let imports = 0,
    restored;
  const SessionStore = {
    getClosedTabDataForWindow: () =>
      ['https://example.org', 'file:///secret', 'javascript:bad'].map((url, closedId) => ({
        closedId,
        title: 'Tab',
        state: { entries: [{ url }], index: 1 },
      })),
    undoCloseById: (id) => {
      restored = id;
    },
  };
  const PlacesUtils = {
    promiseDBConnection: async () => ({
      execute: async () =>
        ['https://site.test', 'about:config', 'file:///secret'].map((url) => ({
          getResultByName: (k) => (k === 'url' ? url : null),
        })),
    }),
  };
  const api = vm.runInNewContext(
    src.slice(
      src.indexOf('  const homePrivate ='),
      src.indexOf('  const listeners =', src.indexOf('  const homePrivate =')),
    ) +
      '({' +
      src.slice(src.indexOf('    homePrivate,'), src.indexOf('    getStartOptions()')) +
      '})',
    {
      doc,
      contentWin,
      CUQUI_WEBUI_BASE: 'chrome://cuqui/content/webui/index.html',
      pageUrl: page => `chrome://cuqui/content/webui/index.html?page=${page}`,
      getChromeWin: () => ({}),
      Cu: { cloneInto: (v) => structuredClone(v) },
      ChromeUtils: {
        importESModule() {
          imports++;
          return { SessionStore, PlacesUtils };
        },
      },
    },
  );
  return { api, imports: () => imports, restored: () => restored };
}
test('private windows cannot query Places or session data or restore tabs', async () => {
  const { api, imports } = bridge(true);
  for (const k of ['recent', 'bookmarks', 'topsites']) assert.deepEqual(await api.homeLinks(k), []);
  api.restoreHomeTab(0);
  assert.equal(imports(), 0);
});
test('filter privileged URLs, reject unknown actions and recheck session identity', async () => {
  const { api, restored } = bridge(false);
  assert.deepEqual(await api.homeLinks('recent'), [{ closedId: 0, title: 'Tab' }]);
  for (const kind of ['bookmarks', 'topsites'])
    assert.deepEqual(await api.homeLinks(kind), [{ title: 'https://site.test', url: 'https://site.test' }]);
  assert.deepEqual(await api.homeLinks('unknown'), []);
  assert.deepEqual(await api.homeLinks('bookmarks', 'bad input'), []);
  api.restoreHomeTab(1);
  assert.equal(restored(), undefined);
  api.restoreHomeTab(0);
  assert.equal(restored(), 0);
});

test('free edits keep subcell precision, overlap, stacking and separate grid positions', () => {
  const layout = { ...factory(), freePlacement: true };
  const original = shownPositions(layout.items, 'md');
  const free = freePositions(layout.items, 'md');
  const moved = moveFree(free.logo, 1234, 17, 125, false);
  const resized = moveFree(moved, 1234, 13, 7, true);
  assert.ok(Math.abs((resized.x - free.logo.x) * 1234 - 17) < 1e-8);
  assert.ok(Math.abs((resized.w - free.logo.w) * 1234 - 13) < 1e-8);
  assert.equal(resized.y, 125);
  assert.equal(resized.h, free.logo.h + 7);
  const saved = cleanLayout(JSON.parse(JSON.stringify(commitFree(layout, 'md', 'logo', resized))), true);
  assert.equal(saved.freePlacement, true);
  const next = freePositions(saved.items, 'md');
  assert.equal(next.logo.y, 125);
  assert.ok(next.logo.layer > next.search.layer);
  assert.equal(next.search.y, free.search.y);
  assert.deepEqual(shownPositions(saved.items, 'md'), original);
  assert.deepEqual(freePositions(saved.items, 'sm'), freePositions(layout.items, 'sm'));
  assert.equal(cleanLayout({ ...saved, freePlacement: false }).items[0].free.md.y, 125);
});
test('free geometry is bounded and malformed imports cannot turn on the switch', () => {
  const l = factory();
  l.freePlacement = 'true';
  l.items[0].free = { md: { x: 5, y: -9, w: 4, h: -1, layer: 999 } };
  const safe = cleanLayout(l, true);
  assert.equal(safe.freePlacement, false);
  const box = freePositions(safe.items, 'md').logo;
  assert.deepEqual(box, { x: 0, y: 0, w: 1, h: widgetMinimum(safe.items[0], 1200).h, layer: 47 });
  assert.equal(moveFree(box, 800, 100, 0, false).x, 0);
  assert.equal(moveFree(box, 800, -2000, 0, true).w, 84 / 800);
});

test('opening the default preset can preserve exact measured rects, and first grid move uses those coordinates', () => {
  const width = 1200,
    measured = {
      logo: { x: 0.25, y: 270, w: 0.5, h: 72, layer: 0 },
      search: { x: 0.25, y: 368, w: 0.5, h: 56, layer: 1 },
    };
  const grid = gridFromFree(measured, width, 'md', 'search', factory().items);
  // The search is prioritized, so the undersized logo cannot overlap it.
  assert.deepEqual(grid.logo, { x: 6, y: 12, w: 12, h: 3 });
  assert.deepEqual(grid.search, { x: 6, y: 10, w: 12, h: 2 });
  assert.deepEqual(measured.logo, { x: 0.25, y: 270, w: 0.5, h: 72, layer: 0 });
});
test('smart alignment snaps each axis independently to nearby canvas or widget edges and centers', () => {
  const other = { x: 0.2, y: 200, w: 0.3, h: 100, layer: 0 };
  const box = { x: 0.504, y: 196, w: 0.1, h: 50, layer: 1 };
  const snapped = snapFree(box, [other], 1000, 800, false);
  assert.equal(snapped.box.x, 0.5);
  assert.equal(snapped.box.y, 200);
  assert.deepEqual(snapped.guides, { x: 500, y: 200 });
  assert.deepEqual(snapFree({ ...box, x: 0.6, y: 88 }, [other], 1000, 800, false).guides, {});
  const center = snapFree({ x: 0.397, y: 350, w: 0.2, h: 104, layer: 0 }, [], 1000, 800, false);
  assert.equal(center.box.x, 0.4);
  assert.equal(center.box.y, 348);
});
test('smart resize snaps the moving corner without moving the top-left, and avoids out-of-bounds geometry', () => {
  const box = { x: 0.1, y: 50, w: 0.397, h: 147, layer: 0 };
  const result = snapFree(box, [{ x: 0.5, y: 200, w: 0.2, h: 80, layer: 1 }], 1000, 600, true);
  assert.equal(result.box.x, 0.1);
  assert.equal(result.box.y, 50);
  assert.equal(result.box.w, 0.4);
  assert.equal(result.box.h, 150);
  assert.deepEqual(result.guides, { x: 500, y: 200 });
});

test('saved effects migrate retired choices and can be reselected after a preset', () => {
  const between = (from, to) => src.slice(src.indexOf(from), src.indexOf(to, src.indexOf(from)));
  const values = new Map();
  const read = (key, fallback) => values.get(key) ?? fallback;
  const contentWin = {}, doc = { documentURI: 'effects' };
  const api = vm.runInNewContext(
    between('const SIGNATURE_THEMES', 'const windowTimers') +
    between('const CUSTOM_THEMES_PREF', 'function normalizeShortcuts') +
    between('const editorIds =', 'function attachWebUIBridge(') +
    ';({getAppearanceFromPrefs,editorIds,' + between('    deleteCustom(', '    getState()') +
    between('    saveEffect(label', '    openDesigner(') +
    between('    setAppearance(patch)', '    async setDefaultBrowser()') + '})',
    {
      Services: {
        prefs: {
          getStringPref: read, setStringPref: (key, value) => values.set(key, value),
          clearUserPref: key => values.delete(key),
          getBoolPref: read, setBoolPref: (key, value) => values.set(key, value),
          getIntPref: read, prefHasUserValue: () => false,
        },
        appinfo: { OS: 'WINNT' }, uuid: { generateUUID: () => 1 },
      },
      isHexColor: () => false, lightweightDefault: false, readFrostColor: () => '',
      broadcastState: () => {}, pageUrl: page => page, doc, contentWin,
    },
  );
  assert.equal(api.getAppearanceFromPrefs().tabSnap, true);
  api.setAppearance({ tabSnap: false });
  assert.equal(api.getAppearanceFromPrefs().tabSnap, false);
  api.setAppearance({ tabSnap: 'yes' });
  assert.equal(api.getAppearanceFromPrefs().tabSnap, false);
  for (const old of ['aurora-drift', 'liquid-silk']) {
    values.set('cuqui.shader', old);
    assert.equal(api.getAppearanceFromPrefs().shader, 'fluid-warp');
  }
  const code = 'vec3 effect(vec2 uv, float time) { return base; }';
  const image = 'data:image/webp;base64,AAAA';
  assert.ok(api.saveEffect('Tidal', code, image));
  assert.equal(api.saveEffect('tidal', code), false);
  assert.equal(api.saveEffect('Big', 'a'.repeat(8193)), false);
  const state = api.getAppearanceFromPrefs();
  assert.equal(state.shader, 'effect-1');
  assert.equal(state.effects[0].source, code);
  assert.equal(state.effects[0].thumbnail, image);
  api.setAppearance({ shader: 'fluid-warp' });
  assert.equal(api.getAppearanceFromPrefs().shader, 'fluid-warp');
  api.setAppearance({ shader: 'effect-1' });
  assert.equal(api.getAppearanceFromPrefs().shader, 'effect-1');
  // Editing replaces the existing effect without creating a duplicate or changing its ID.
  api.editorIds.set(contentWin, 'effect-1');
  assert.ok(api.saveEffect('Tidal', 'vec3 effect(vec2 uv, float time) { return mid; }', image));
  assert.equal(api.getAppearanceFromPrefs().effects.length, 1);
  assert.equal(api.getAppearanceFromPrefs().effects[0].id, 'effect-1');
  assert.ok(api.getAppearanceFromPrefs().effects[0].source.includes('return mid;'));
  // Deletion is restricted to the theme selector and clears the active custom selection.
  assert.equal(api.deleteCustom('effects', 'effect-1'), false);
  doc.documentURI = 'theme';
  assert.ok(api.deleteCustom('effects', 'effect-1'));
  assert.equal(api.getAppearanceFromPrefs().effects.length, 0);
  assert.equal(api.getAppearanceFromPrefs().shader, 'calm-mesh');
});

test('private home redirects only the built-in landing pages', () => {
  const route = vm.runInNewContext(
    '(' +
      src.slice(
        src.indexOf('function routeHome('),
        src.indexOf('\n}', src.indexOf('function routeHome(')) + 2,
      ) +
      ')',
    {
      Services: { io: { newURI: (url) => url }, scriptSecurityManager: { getSystemPrincipal: () => ({}) } },
      Ci: { nsIWebNavigation: { LOAD_FLAGS_REPLACE_HISTORY: 1 } },
      pageUrl: (name) => 'cuqui/' + name,
    },
  );
  for (const [uri, priv, expected] of [
    ['about:privatebrowsing', true, true],
    ['about:home', true, true],
    ['about:newtab', true, true],
    ['about:privatebrowsing', false, false],
    ['about:home', false, true],
    ['https://example.org', true, false],
    ['cuqui/start', true, false],
  ]) {
    let target;
    route({
      currentURI: { specIgnoringRef: uri },
      browsingContext: { usePrivateBrowsing: priv },
      loadURI: (url, opts) => {
        assert.equal(opts.loadFlags, 1);
        target = url;
      },
    });
    assert.equal(target, expected ? 'cuqui/start' : undefined);
  }
});

test('private start exposes only private search and web navigation in its originating tab', async () => {
  const doc = { documentURI: 'cuqui/start' },
    loads = [],
    queries = [];
  const browser = {
    browsingContext: { usePrivateBrowsing: true, originAttributes: { privateBrowsingId: 1 } },
    isConnected: true,
    contentDocument: doc,
    loadURI: (uri, opts) => loads.push([uri, opts]),
  };
  const contentWin = { browsingContext: { top: { embedderElement: browser } } };
  const newURI = (url) => ({ url, schemeIs: (s) => url.startsWith(s + '://') });
  const engine = {
    getSubmission(query) {
      queries.push(query);
      return { uri: newURI('https://search.example/'), postData: 'post' };
    },
  };
  const section = src.slice(
    src.indexOf('  if (doc.documentURI.split("#")[0] === pageUrl("start")'),
    src.indexOf('  contentWin.dispatchEvent(new contentWin.CustomEvent("cuqui-gecko-ready"'),
  );
  vm.runInNewContext(section, {
    doc,
    contentWin,
    homePrivate: () => true,
    pageUrl: (name) => 'cuqui/' + name,
    matchBang: () => null,
    resolveInputToUrl: (q) => (q.includes(':') ? q : null),
    Services: { io: { newURI }, scriptSecurityManager: { createNullPrincipal: (attrs) => attrs } },
    ChromeUtils: { importESModule: () => ({ SearchService: { getDefaultPrivate: async () => engine } }) },
  });
  const bridge = contentWin.cuquiGecko;
  assert.deepEqual(Object.keys(bridge).sort(), ['homePrivate', 'navigate']);
  await bridge.navigate('  ');
  await bridge.navigate('hello');
  await bridge.navigate('https://example.org');
  await bridge.navigate('chrome://settings');
  assert.deepEqual(queries, ['hello']);
  assert.equal(loads[0][1].postData, 'post');
  assert.equal(loads[0][1].triggeringPrincipal.privateBrowsingId, 1);
  assert.equal(loads[1][0].url, 'https://example.org');
  browser.browsingContext.usePrivateBrowsing = false;
  await bridge.navigate('outside');
  assert.equal(loads.length, 2);
});

test('internal navigation is limited to known pages and validated web destinations', () => {
  const base = 'chrome://cuqui/content/webui/index.html';
  const api = vm.runInNewContext(
    src.slice(src.indexOf('function pageUrl('), src.indexOf('function detectLightweightMode(')) +
      ';({resolveInputToUrl, isCuquiWebUIRoute, isTrustedNavigationTarget, webNavigationURL})',
    { URL, CUQUI_WEBUI_BASE: base },
  );
  assert.equal(api.resolveInputToUrl('example.org'), 'https://example.org/');
  assert.equal(api.resolveInputToUrl('localhost:3000'), 'http://localhost:3000/');
  assert.equal(api.resolveInputToUrl('cuqui://theme'), base + '?page=theme');
  assert.equal(api.resolveInputToUrl('about:addons'), 'about:addons');
  for (const category of ['about:preferences#privacy', 'about:preferences#search']) {
    assert.equal(api.resolveInputToUrl(category), category);
    assert.ok(api.isTrustedNavigationTarget(category));
  }
  assert.equal(api.resolveInputToUrl('about:preferences#unknown'), null);
  for (const input of ['file:///sample.txt', 'data:text/plain,example', 'about:config',
    base + '?page=theme', 'https://user:pass@example.org', 'https://']) {
    assert.equal(api.resolveInputToUrl(input), null, input);
  }
  assert.ok(api.isCuquiWebUIRoute(base + '?page=theme#updates'));
  assert.ok(!api.isCuquiWebUIRoute(base + '?page=unknown'));
  assert.ok(!api.isCuquiWebUIRoute(base + '.other?page=start'));
  assert.ok(!api.isTrustedNavigationTarget('https://example.org/'));
  const normalize = vm.runInNewContext(
    src.slice(src.indexOf('function webNavigationURL('), src.indexOf('function isTrustedNavigationTarget(')) +
    src.slice(src.indexOf('function normalizeShortcuts('), src.indexOf('function getShortcuts(')) +
    ';normalizeShortcuts', { URL },
  );
  const shortcuts = normalize([{url:'https://'}, {url:'example.org'}, {url:'file:///sample.txt'}]);
  assert.deepEqual(Array.from(shortcuts, item => item.url), ['https://', 'https://example.org']);
});

test('normal navigation uses the originating tab and grants privileges only to explicit internal actions', async () => {
  const base = 'chrome://cuqui/content/webui/index.html';
  const doc = {}, loads = [];
  const browser = {isConnected:true, contentDocument:doc, browsingContext:{originAttributes:{userContextId:2}},
    loadURI:(uri, opts)=>loads.push([uri,opts])};
  const contentWin = {browsingContext:{top:{embedderElement:browser}},windowUtils:{isHandlingUserInput:false}};
  const uri = value => ({value, schemeIs: scheme=>value.startsWith(scheme + ':')});
  let resolveEngine;
  const api = vm.runInNewContext(
    src.slice(src.indexOf('function pageUrl('), src.indexOf('function detectLightweightMode(')) +
    ';({' + src.slice(src.indexOf('    async navigate(input) {'), src.indexOf('    async openMigration()')) + '})',
    {URL, CUQUI_WEBUI_BASE:base, doc, contentWin, homePrivate:()=>false, matchBang:()=>null,
      Services:{io:{newURI:uri},scriptSecurityManager:{getSystemPrincipal:()=> 'system',createNullPrincipal:attrs=>attrs}},
      ChromeUtils:{importESModule:()=>({SearchService:{getDefault:()=>new Promise(resolve=>{resolveEngine=resolve})}})}},
  );
  await api.navigate('https://example.org');
  assert.equal(loads[0][0].value,'https://example.org/');
  assert.deepEqual(loads[0][1].triggeringPrincipal,{userContextId:2});
  await api.navigate('cuqui://theme');
  assert.equal(loads.length,1);
  contentWin.windowUtils.isHandlingUserInput=true;
  await api.navigate('cuqui://theme');
  assert.equal(loads[1][1].triggeringPrincipal,'system');
  await api.navigate('file:///sample.txt');
  assert.equal(loads.length,2);
  const pending=api.navigate('test search');
  browser.contentDocument={};
  resolveEngine({getSubmission:()=>({uri:uri('https://search.example/')})});
  await pending;
  assert.equal(loads.length,2);
});

test('state broadcasts never send the normal profile snapshot to private new tabs', () => {
  const base = 'chrome://cuqui/content/webui/index.html';
  const events = [];
  const browser = (priv, page) => ({
    browsingContext:{usePrivateBrowsing:priv},
    currentURI:{spec:base+'?page='+page},
    contentWindow:{CustomEvent:class {constructor(type, init){this.detail=init.detail;}},
      dispatchEvent:event=>events.push([priv,event.detail])},
  });
  const win = {gBrowser:{tabs:[browser(true,'start'),browser(false,'start'),browser(false,'unknown')].map(linkedBrowser=>({linkedBrowser}))}};
  const broadcast = vm.runInNewContext(
    src.slice(src.indexOf('function pageUrl('),src.indexOf('function resolveInputToUrl(')) +
    src.slice(src.indexOf('function broadcastState('),src.indexOf('function attachWebUIBridge(')) +
    ';broadcastState',
    {CUQUI_WEBUI_BASE:base,isInContentPage:()=>false,buildStateSnapshot:()=>({fixture:'profile state'}),Cu:{cloneInto:value=>value}},
  );
  broadcast(win);
  assert.deepEqual(events, [[false,{fixture:'profile state'}]]);
});

test('untrusted documents and subframes are rejected before bridge attachment', () => {
  const base = 'chrome://cuqui/content/webui/index.html';
  const guard = src.slice(src.indexOf('function attachWebUIBridge('),src.indexOf('  const getChromeWin ='));
  const attach = vm.runInNewContext(
    src.slice(src.indexOf('function pageUrl('),src.indexOf('function resolveInputToUrl(')) +
    guard + 'return true; };attachWebUIBridge', {CUQUI_WEBUI_BASE:base},
  );
  for(const [uri, system, parent, expected] of [
    [base+'?page=start',true,null,true],
    [base+'?page=start',false,null,undefined],
    [base+'?page=start',true,{},undefined],
    [base+'?page=unknown',true,null,undefined],
    ['https://example.org',false,null,undefined],
  ]) {
    const doc = {documentURI:uri, nodePrincipal:{isSystemPrincipal:system}};
    doc.defaultView={document:doc,browsingContext:{parent}};
    assert.equal(attach(doc),expected);
  }
  const manifest = readFileSync(new URL('../../gecko/overlay/browser/components/cuqui/jar.mn',import.meta.url),'utf8');
  assert.ok(!manifest.includes('contentaccessible=yes'));
});


test('concurrent dashboard reads share one connection, close after completion and retry failures', async () => {
  const { wallpaperRequest } = await import('../src/data/startWallpaper.ts');
  let opens = 0, closes = 0;
  const transactions = [];
  const previous = globalThis.indexedDB;
  globalThis.indexedDB = { open() {
    opens++;
    const request = { result: {
      close() { closes++; },
      transaction() {
        const tx = { objectStore: () => ({}) };
        transactions.push(tx);
        return tx;
      },
    }};
    queueMicrotask(() => opens === 2 ? request.onerror() : request.onsuccess());
    return request;
  }};
  const read = value => wallpaperRequest('readonly', () => ({result: value}));
  try {
    const first = read('profile'), second = read('wallpaper');
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(opens, 1);
    assert.equal(transactions.length, 2);
    transactions[0].oncomplete();
    assert.equal(await first, 'profile');
    assert.equal(closes, 0);
    transactions[1].oncomplete();
    assert.equal(await second, 'wallpaper');
    assert.equal(closes, 1);
    await assert.rejects(read('unavailable'));
    const retry = read('retry');
    await new Promise(resolve => setImmediate(resolve));
    transactions[2].oncomplete();
    assert.equal(await retry, 'retry');
    assert.equal(opens, 3);
    assert.equal(closes, 2);
  } finally {
    if (previous === undefined) delete globalThis.indexedDB;
    else globalThis.indexedDB = previous;
  }
});

test('native Updates opener uses a trusted route, reuses a settings tab and selects its category', () => {
  const base = 'chrome://cuqui/content/webui/index.html?page=theme';
  const tabs = [];
  const loads = [];
  const principal = {};
  const makeTab = spec => ({
    linkedBrowser: {
      currentURI: { spec, specIgnoringRef: spec.split('#')[0] },
      loadURI(uri, options) {
        assert.equal(options.triggeringPrincipal, principal);
        loads.push(uri);
        this.currentURI = { spec: uri, specIgnoringRef: uri.split('#')[0] };
      },
    },
  });
  const gBrowser = {
    tabs,
    addTrustedTab(url) { const tab = makeTab(url); tabs.push(tab); return tab; },
    showTab(tab) { assert.ok(tabs.includes(tab)); },
  };
  const opener = vm.runInNewContext(
    src.slice(src.indexOf('function pageUrl('), src.indexOf('function isCuquiWebUIRoute(')) +
    src.slice(src.indexOf('function openOrFocusWebUIPage('), src.indexOf('function toggleWebUIPage(')) +
    '\nopenOrFocusWebUIPage',
    { CUQUI_WEBUI_BASE: base.split('?')[0], Services: {
      io: { newURI: value => value },
      scriptSecurityManager: { getSystemPrincipal: () => principal },
    } },
  );
  const win = { gBrowser };
  const tab = opener(win, 'theme', '#updates');
  assert.equal(tab.linkedBrowser.currentURI.spec, base + '#updates');
  assert.equal(gBrowser.selectedTab, tab);
  assert.equal(tabs.length, 1);
  tab.linkedBrowser.currentURI.spec = base + '#appearance';
  assert.equal(opener(win, 'theme', '#updates'), tab);
  assert.deepEqual(loads, [base + '#updates']);
  assert.equal(opener(win, 'theme'), tab);
  assert.equal(opener(win, 'theme', '#updates'), tab);
  assert.equal(loads.length, 1);
  assert.equal(tabs.length, 1);
});

test('online quotes omit credentials and reject malformed responses', async t => {
  const { onlineQuote } = await import('../src/home/quotes.ts');
  let value = { quote: ' Test ', author: ' Author ' };
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.equal(url, 'https://dummyjson.com/quotes/random');
    assert.equal(opts.credentials, 'omit');
    assert.equal(opts.referrerPolicy, 'no-referrer');
    return Response.json(value);
  });
  const signal = new AbortController().signal;
  assert.deepEqual(await onlineQuote(signal), { text: 'Test', author: 'Author', work: '' });
  value = { quote: 'a'.repeat(151), author: 'Author' };
  await assert.rejects(onlineQuote(signal));
});
