import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../overlay/browser/components/cuqui/CuquiUpdates.sys.mjs", import.meta.url), "utf8");
const findUpdate = vm.runInNewContext(
  source.slice(source.indexOf("const REPOSITORY"), source.indexOf("async function fetchReleases")) + "\nfindUpdate",
  { Services: { vc: { compare(a, b) {
    const x = a.split(".").map(Number), y = b.split(".").map(Number);
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      const difference = (x[i] ?? 0) - (y[i] ?? 0);
      if (difference) return difference;
    }
    return 0;
  } } } },
);
const tag = "v0.1.0-alpha";
const release = (version, run, attempt, patch = {}) => {
  const name = `Cuqui-Setup-win64-${version}-${run}.${attempt}.exe`;
  return { tag_name: tag, prerelease: true, draft: false, assets: [{
    name, digest: "sha256:" + "a".repeat(64), state: "uploaded", size: 90 * 1024 * 1024,
    browser_download_url: `https://github.com/TheDerpyMit/cuqui/releases/download/${tag}/${name}`,
    ...patch,
  }] };
};
const installed = {version:"162.0.1",run:10,attempt:1};

test("Windows alpha updater orders by Gecko version, build run and attempt", () => {
  const result = findUpdate([
    release("161.9.0", 1000, 1), release("162.0.1", 11, 1),
    release("162.0.1", 11, 2), release("162.0.2", 1, 1),
  ], installed);
  assert.equal(result.version, "162.0.2");
  assert.equal(findUpdate([release("162.0.1", 11, 1), release("162.0.1", 11, 2)], installed).attempt, 2);
});

test("Windows alpha updater rejects equal or older builds", () => {
  assert.equal(findUpdate([release("162.0.1", 10, 1), release("162.0", 999, 1)], installed), null);
});

test("Windows alpha updater rejects invalid, incomplete or foreign installer metadata", () => {
  for (const patch of [
    {digest:null}, {digest:"sha256:bad"}, {state:"new"}, {size:0},
    {size:513*1024*1024}, {name:"other.exe"},
    {browser_download_url:"https://example.invalid/setup.exe"},
  ]) {
    assert.equal(findUpdate([release("162.0.2", 12, 1, patch)], installed), null);
  }
  assert.equal(findUpdate([{...release("162.0.2",12,1),draft:true}],installed),null);
});
