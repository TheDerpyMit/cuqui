import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registrationEntries, defaultAppsTargets, requestWindowsDefaultBrowser }
  from '../overlay/browser/components/cuqui/CuquiWindowsDefault.sys.mjs';

const directory = 'C:\\Users\\Example User\\Programs\\Cuqui Browser';
const executable = directory + '\\cuqui.exe';
const entries = registrationEntries(executable);
const installer = readFileSync(new URL('./cuqui-windows.iss', import.meta.url), 'utf8');
const registered = 'Software\\RegisteredApplications';
const capability = 'Software\\Clients\\StartMenuInternet\\Cuqui\\Capabilities';

test('installer and runtime register the same app-owned per-user capabilities', () => {
  const pattern = /^Root: HKCU; Subkey: "((?:[^"]|"")*)"; ValueType: string; ValueName: "((?:[^"]|"")*)"; ValueData: "((?:[^"]|"")*)"; Flags: (uninsdeletekey|uninsdeletevalue)$/gm;
  const decoded = [...installer.matchAll(pattern)].map(m => m.slice(1, 4)
    .map(s => s.replaceAll('""', '"').replaceAll('{app}', directory)));
  assert.deepEqual(decoded, entries);
  assert.match(installer, /^ChangesAssociations=yes$/m);
  assert.deepEqual(entries.at(-1), [registered, 'Cuqui Browser', capability]);
  assert.ok(entries.some(([key, name, value]) => key === capability + '\\URLAssociations' && name === 'https' && value === 'CuquiBrowser.URL'));
  assert.ok(entries.some(([key, name, value]) => key === capability + '\\FileAssociations' && name === '.html' && value === 'CuquiBrowser.HTML'));
  assert.ok(entries.every(([key]) => !/UserChoice|FileExts|UrlAssociations\\http/i.test(key)));
  for (const kind of ['URL', 'HTML']) {
    const key = 'Software\\Classes\\CuquiBrowser.' + kind + '\\shell\\open\\command';
    assert.deepEqual(entries.find(e => e[0] === key), [key, '', '"' + executable + '" -osint -url "%1"']);
  }
  for (const path of ['C:\\cuqui.exe', 'D:\\Browsers\\Cuqui\\cuqui.exe']) {
    assert.doesNotThrow(() => registrationEntries(path));
  }
  for (const path of ['cuqui.exe', 'C:\\Firefox\\firefox.exe', 'C:\\Bad"Path\\cuqui.exe']) {
    assert.throws(() => registrationEntries(path));
  }
});

test('Windows settings targets match the registered app and include a generic fallback', () => {
  assert.deepEqual(defaultAppsTargets(true), ['ms-settings:defaultapps?registeredAppUser=Cuqui%20Browser', 'ms-settings:defaultapps']);
  assert.deepEqual(defaultAppsTargets(false), ['ms-settings:defaultapps']);
});

test('button repairs registration, notifies the shell and falls back to generic Settings', () => {
  const written = [], launched = [];
  let closed = 0, notified = false, libraryClosed = false, allowed = true;
  globalThis.Services = {
    appinfo: { OS: 'WINNT' }, policies: { isAllowed: () => allowed },
    dirsvc: { get: () => ({ path: executable, isFile: () => true }) },
    sysinfo: { isWindows10BuildOrLater: () => true },
  };
  globalThis.Ci = { nsIFile: {}, nsIWindowsRegKey: { ROOT_KEY_CURRENT_USER: 1, ACCESS_WRITE: 2 } };
  globalThis.Cc = { '@mozilla.org/windows-registry-key;1': { createInstance: () => {
    let key;
    return {
      create(root, next, mode) { assert.equal(root, 1); assert.equal(mode, 2); key = next; },
      writeStringValue(name, value) { written.push([key, name, value]); },
      close() { closed++; },
    };
  } } };
  const shell = {
    declare(name) {
      if (name === 'SHChangeNotify') return (event, flags) => {
        assert.equal(event, 0x08000000); assert.equal(flags, 0);
        assert.deepEqual(written, entries);
        notified = true;
      };
      assert.equal(name, 'ShellExecuteW');
      return (_hwnd, verb, target) => {
        assert.equal(verb, 'open'); assert.ok(notified);
        launched.push(target);
        return { value: launched.length === 1 ? 31 : 42 };
      };
    },
    close() { libraryClosed = true; },
  };
  globalThis.ChromeUtils = { importESModule: () => ({ ctypes: { open: () => shell, jschar: {} } }) };
  try {
    requestWindowsDefaultBrowser();
    assert.deepEqual(written, entries);
    assert.equal(closed, entries.length);
    assert.deepEqual(launched, defaultAppsTargets(true));
    assert.ok(libraryClosed);
    allowed = false;
    assert.throws(() => requestWindowsDefaultBrowser(), /unavailable/);
    assert.equal(written.length, entries.length);
  } finally {
    for (const key of ['Services', 'Ci', 'Cc', 'ChromeUtils']) delete globalThis[key];
  }
});
