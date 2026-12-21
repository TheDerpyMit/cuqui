import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {
  resolveMappingBrowserKey,
  listChromiumExtensions,
  importBrowserExtensions,
} from '../overlay/browser/components/cuqui/CuquiAddons.sys.mjs';

test('resolveMappingBrowserKey maps Chromium browser keys to chrome for AMO lookup', () => {
  for (const key of [
    'chrome',
    'chrome-beta',
    'chrome-dev',
    'canary',
    'chromium',
    'chromium-edge',
    'chromium-edge-beta',
    'brave',
    'opera',
    'opera-gx',
    'vivaldi',
    'arc',
    'chromium-360se',
  ]) {
    assert.equal(resolveMappingBrowserKey(key), 'chrome');
  }
  assert.equal(resolveMappingBrowserKey('safari'), 'safari');
});

test('listChromiumExtensions reads latest version manifest from any profile folder and skips apps and themes', async () => {
  const tree = {
    '/brave/Default/Extensions': ['cjpalhdlnbpafiamejdnhcphjbkeiagm', 'app123', 'theme456'],
    '/brave/Default/Extensions/cjpalhdlnbpafiamejdnhcphjbkeiagm': ['1.2.0_0', '1.10.0_0'],
    '/brave/Default/Extensions/app123': ['1.0.0_0'],
    '/brave/Default/Extensions/theme456': ['2.0.0_0'],
  };
  const manifests = {
    '/brave/Default/Extensions/cjpalhdlnbpafiamejdnhcphjbkeiagm/1.2.0_0/manifest.json': {
      name: 'Old uBlock',
    },
    '/brave/Default/Extensions/cjpalhdlnbpafiamejdnhcphjbkeiagm/1.10.0_0/manifest.json': {
      name: 'uBlock Origin',
      description: 'Efficient blocker',
    },
    '/brave/Default/Extensions/app123/1.0.0_0/manifest.json': {
      name: 'Chrome App',
      app: { launch: {} },
    },
    '/brave/Default/Extensions/theme456/2.0.0_0/manifest.json': {
      name: 'Dark Theme',
      theme: { colors: {} },
    },
  };
  const io = {
    exists: async p => Boolean(tree[p] || manifests[p]),
    getChildren: async p => (tree[p] || []).map(name => path.posix.join(p, name)),
    stat: async p => ({ type: p.endsWith('.json') ? 'file' : 'directory' }),
    readJSON: async p => manifests[p],
  };
  const pathApi = {
    join: (...parts) => path.posix.join(...parts),
    filename: p => path.posix.basename(p),
  };

  const found = await listChromiumExtensions('/brave/Default', { io, path: pathApi });
  assert.deepEqual(found, [
    {
      id: 'cjpalhdlnbpafiamejdnhcphjbkeiagm',
      name: 'uBlock Origin',
      description: 'Efficient blocker',
    },
  ]);

  assert.deepEqual(await listChromiumExtensions('/missing/Default', { io, path: pathApi }), []);
});

test('importBrowserExtensions maps browser keys, completes staged installs, clears stale pending installs, and counts already-installed add-ons', async () => {
  const calls = [];
  const AMBrowserExtensionsImport = {
    canCompleteOrCancelInstalls: true,
    async stageInstalls(browserId, ids) {
      assert.equal(this.canCompleteOrCancelInstalls, false);
      calls.push(['stage', browserId, ids]);
      this.canCompleteOrCancelInstalls = true;
      return { importedAddonIDs: ['darkreader@addon.mozilla.org'] };
    },
    async completeInstalls() {
      calls.push(['complete']);
      this.canCompleteOrCancelInstalls = false;
    },
    async cancelInstalls() {
      calls.push(['cancel']);
      this.canCompleteOrCancelInstalls = false;
    },
  };
  const AddonRepository = {
    async getMappedAddons(browserId, ids) {
      calls.push(['mapped', browserId, ids]);
      return {
        addons: [
          { id: 'darkreader@addon.mozilla.org' },
          { id: 'uBlock0@raymondhill.net' },
        ],
      };
    },
  };
  const AddonManager = {
    async getAllAddons() {
      return [
        { id: 'uBlock0@raymondhill.net' },
        { id: 'darkreader@addon.mozilla.org' },
      ];
    },
  };

  const imported = await importBrowserExtensions(
    'brave',
    ['eimadpbcbfnmbkopoojfekhnkhdbieeh', 'cjpalhdlnbpafiamejdnhcphjbkeiagm'],
    { AddonManager, AMBrowserExtensionsImport, AddonRepository }
  );

  assert.deepEqual(imported, ['darkreader@addon.mozilla.org', 'uBlock0@raymondhill.net']);
  assert.deepEqual(calls, [
    ['complete'],
    ['stage', 'chrome', ['eimadpbcbfnmbkopoojfekhnkhdbieeh', 'cjpalhdlnbpafiamejdnhcphjbkeiagm']],
    ['complete'],
    ['mapped', 'chrome', ['eimadpbcbfnmbkopoojfekhnkhdbieeh', 'cjpalhdlnbpafiamejdnhcphjbkeiagm']],
  ]);
  assert.equal(AMBrowserExtensionsImport.canCompleteOrCancelInstalls, false);
});
