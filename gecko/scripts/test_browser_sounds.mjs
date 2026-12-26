import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../overlay/browser/components/cuqui/CuquiBrowserEffects.sys.mjs", import.meta.url), "utf8")
  .replace(/^import .*$/m, "").replace("export const CuquiBrowserEffects", "const CuquiBrowserEffects");

function setup() {
  const prefs = new Map(), files = new Map(), played = [], revoked = [];
  const events = { addEventListener() {}, removeEventListener() {} };
  const win = {
    ...events, gBrowser: { tabContainer: events }, Blob, clearTimeout,
    URL: { createObjectURL: blob => blob.type, revokeObjectURL: url => revoked.push(url) },
    Audio: class {
      constructor(url) { this.url = url; }
      play() { played.push(this.url); return Promise.resolve(); }
      pause() {}
    },
  };
  const api = vm.runInNewContext(source + "\nCuquiBrowserEffects", {
    Services: { wm: { getEnumerator: () => [win] }, prefs: {
      getStringPref: (key, fallback) => prefs.get(key) ?? fallback,
      setStringPref: (key, value) => prefs.set(key, value),
      clearUserPref: key => prefs.delete(key),
    } },
    PathUtils: { profileDir: "profile", join: (...args) => args.join("/") },
    IOUtils: {
      write: async (path, data) => files.set(path, data),
      read: async path => files.get(path),
      remove: async path => files.delete(path),
    },
    PrivateBrowsingUtils: { isWindowPrivate: w => w.private },
  });
  api.init(win);
  return { api, win, files, played, revoked };
}

test("custom browser clips replace cached audio and restore the original by event", async () => {
  const { api, win, files, played, revoked } = setup();
  for (const [ext, type] of [["mp3", "audio/mpeg"], ["ogg", "audio/ogg"]]) {
    assert.ok(await api.save("open", new File(["fixture"], "clip." + ext)));
    assert.equal(api.names().open, "clip." + ext);
    assert.ok(await api.preview(win, "open"));
    assert.equal(played.at(-1), type);
  }
  assert.equal(files.size, 1);
  await api.preview(win, "close");
  assert.match(played.at(-1), /card-slide-1.mp3$/);
  await api.save("open", null);
  assert.equal(files.size, 0);
  assert.deepEqual(revoked, ["audio/mpeg", "audio/ogg"]);
  await api.preview(win, "open");
  assert.match(played.at(-1), /card-slide-4.mp3$/);
});

test("private windows stay silent and invalid sound requests do not write files", async () => {
  const { api, win, files, played } = setup();
  win.private = true;
  assert.equal(await api.preview(win, "open"), false);
  assert.equal(await api.save("../open", new File(["x"], "x.mp3")), false);
  assert.equal(await api.save("open", new File(["x"], "x.wav")), false);
  assert.equal(await api.save("open", { name: "big.ogg", size: 6000000 }), false);
  assert.equal(files.size + played.length, 0);
});

test("typing preview plays one phase at a time across five keyboard positions", async () => {
  const read = name => readFileSync(new URL("../overlay/browser/components/cuqui/Cuqui" + name + ".sys.mjs", import.meta.url), "utf8").replaceAll("\r", "");
  const typing = read("TypingEvent").replaceAll("export ", "");
  const keyboard = read("Keyboard");
  const preview = keyboard.slice(keyboard.indexOf("  async preview("), keyboard.indexOf("\n};\n\nexport class CuquiKeyboardParent"));
  const calls = [];
  const api = vm.runInNewContext(typing + "\n({" + preview + "})", {
    play: (_, phase, isPreview, zone) => calls.push([phase, isPreview, zone]),
  });
  for (const code of ["KeyA", "KeyD", "KeyG", "KeyJ", "KeyL"]) await api.preview({}, code, "press");
  assert.deepEqual(calls, [-2,-1,0,1,2].map(zone => ["press", true, zone]));
  await api.preview({}, "KeyL", "release");
  await api.preview({}, "KeyL", "invalid");
  assert.equal(calls.length, 6);
  assert.deepEqual(calls[5], ["release", true, 2]);
});

test("rapid split changes coalesce and teardown cancels animations", () => {
  const { api, win } = setup();
  const queue = new Map();
  let id = 0;
  win.requestAnimationFrame = fn => { queue.set(++id, fn); return id; };
  win.cancelAnimationFrame = n => queue.delete(n);
  api.split(win);
  const stale = queue.get(1);
  api.split(win);
  assert.deepEqual([...queue.keys()], [2]);
  api.uninit(win);
  assert.equal(queue.size, 0);
  assert.doesNotThrow(stale);
});
