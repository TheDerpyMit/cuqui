import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";

const source = readFileSync(
  new URL("../overlay/browser/components/cuqui/CuquiSmoothScrollChild.sys.mjs", import.meta.url),
  "utf8"
);

const helpers = source
  .slice(source.indexOf("const GLIDE_PRESETS ="), source.indexOf("function isScrollableOverflow"))
  .replaceAll("export function ", "function ");

const { resolveGlidePreset, normalizeWheelDelta, stepInertia } = vm.runInNewContext(
  helpers + "\n({ resolveGlidePreset, normalizeWheelDelta, stepInertia })",
  { Number, Math, Set }
);

function framesToSettle(damping) {
  let pos = 0;
  const target = 500;
  let steps = 0;
  let done = false;
  while (!done && steps < 360) {
    const res = stepInertia(pos, target, 1 / 60, damping);
    assert.ok(res.value >= pos, "must advance monotonically");
    assert.ok(res.value <= target, "must never overshoot target");
    pos = res.value;
    done = res.done;
    steps++;
  }
  assert.equal(done, true);
  assert.equal(pos, target);
  return steps;
}

test("normalizeWheelDelta handles pixel, line, and page wheel modes", () => {
  assert.equal(normalizeWheelDelta(0, 0), 0);
  assert.equal(normalizeWheelDelta(NaN, 0), 0);
  assert.ok(normalizeWheelDelta(100, 0) > 100);
  assert.ok(normalizeWheelDelta(3, 1, 40, 800) > 120);
  assert.equal(normalizeWheelDelta(1, 2, 40, 1000), 900);
  assert.equal(normalizeWheelDelta(-1, 2, 40, 1000), -900);
});

test("glide presets slow, medium, and long settle smoothly in increasing duration", () => {
  const slow = framesToSettle(resolveGlidePreset("slow").damping);
  const medium = framesToSettle(resolveGlidePreset("medium").damping);
  const long = framesToSettle(resolveGlidePreset("long").damping);
  assert.ok(slow < medium, `expected slow (${slow}) < medium (${medium})`);
  assert.ok(medium < long, `expected medium (${medium}) < long (${long})`);
  assert.equal(resolveGlidePreset("unknown").damping, resolveGlidePreset("medium").damping);
});
