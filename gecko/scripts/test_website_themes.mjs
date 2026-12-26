import test from "node:test";
import assert from "node:assert/strict";
import { buildWebsiteThemeCSS } from "../overlay/browser/components/cuqui/CuquiWebsiteThemes.sys.mjs";

test("buildWebsiteThemeCSS generates Catppuccin-style multi-tier tokens and rejects CSS injection", () => {
  const darkCss = buildWebsiteThemeCSS({
    canvas: "#140d0a",
    canvasMid: "#281a15",
    elevated: "#32201a",
    hover: "#4e352d",
    border: "rgba(255, 240, 224, 0.14)",
    borderSubtle: "rgba(255, 240, 224, 0.08)",
    ink: "#fbf3ea",
    inkSecondary: "rgba(251, 243, 234, 0.78)",
    inkMuted: "rgba(251, 243, 234, 0.54)",
    accent: "#da9a63",
  }, false);

  assert.ok(darkCss.includes('domain("youtube.com")'));
  assert.ok(darkCss.includes('domain("github.com")'));
  assert.ok(darkCss.includes('domain("reddit.com")'));
  assert.ok(darkCss.includes('domain("chatgpt.com")'));
  assert.ok(darkCss.includes('domain("discord.com")'));
  assert.ok(darkCss.includes('domain("open.spotify.com")'));
  assert.ok(darkCss.includes("html[dark]"));
  assert.ok(darkCss.includes(".ytp-play-progress"));
  assert.ok(darkCss.includes("#da9a63"));
  assert.ok(darkCss.includes("@media (prefers-color-scheme: dark)"));

  const lightCss = buildWebsiteThemeCSS({
    canvas: "#faf4ec",
    canvasMid: "#f1e3d2",
    accent: "red; } body { display: none; }",
  }, true);

  assert.ok(lightCss.includes("html:not([dark])"));
  assert.ok(lightCss.includes("@media (prefers-color-scheme: light)"));
  // Injection attempt must fall back safely
  assert.ok(!lightCss.includes("display: none"));
  assert.ok(lightCss.includes("#da9a63"));
});
