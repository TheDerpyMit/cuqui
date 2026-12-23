import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../overlay/browser/components/cuqui/CuquiChrome.sys.mjs", import.meta.url), "utf8");
const defaults = readFileSync(new URL("../overlay/browser/components/cuqui/cuqui-prefs.js", import.meta.url), "utf8");

test("Unlockify toggles only the Snapchat WebCompat preference from authorized Settings", () => {
  const key = "extensions.webcompat.disabled_interventions.1892073";
  assert.ok(defaults.includes('pref("' + key + '", true);'));
  const values = new Map([[key, true]]);
  let authorized = false, broadcasts = 0;
  const context = {
    Services: { prefs: {
      getBoolPref: (name, fallback) => values.get(name) ?? fallback,
      setBoolPref: (name, value) => values.set(name, value),
    } },
    settingsOwner: () => authorized,
    broadcastState: () => broadcasts++,
  };
  const api = vm.runInNewContext(
    source.match(/const SNAPCHAT_DISABLED = .*;/)[0] +
    "({read(){return " + source.match(/unlockify: (.*),/)[1] + "}," +
    source.match(/setUnlockify\(enabled\) \{[^}]*\}/)[0] + "})", context);
  assert.equal(api.read(), false);
  api.setUnlockify(true);
  assert.equal(api.read(), false);
  authorized = true;
  api.setUnlockify("true");
  assert.equal(api.read(), false);
  for (const enabled of [true, false]) {
    api.setUnlockify(enabled);
    assert.equal(api.read(), enabled);
    assert.equal(values.get(key), !enabled);
  }
  assert.deepEqual([...values.keys()], [key]);
  assert.equal(broadcasts, 2);
});
