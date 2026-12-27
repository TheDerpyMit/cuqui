import test from "node:test";
import assert from "node:assert/strict";
import { buildWebsiteThemeCSS } from "../overlay/browser/components/cuqui/CuquiWebsiteThemes.sys.mjs";

test("buildWebsiteThemeCSS enforces strict DOM polarity guards, opaque surfaces, and HSL tokens", () => {
  const darkCss = buildWebsiteThemeCSS({
    canvas: "#140d0a",
    canvasMid: "#281a15",
    elevated: "rgba(50, 32, 26, 0.90)",
    hover: "rgba(78, 53, 45, 0.72)",
    border: "rgba(255, 240, 224, 0.14)",
    borderSubtle: "rgba(255, 240, 224, 0.08)",
    ink: "#fbf3ea",
    inkSecondary: "rgba(251, 243, 234, 0.78)",
    inkMuted: "rgba(251, 243, 234, 0.54)",
    accent: "#da9a63",
  }, false);

  // Core supported semantic-token sites
  for (const domain of [
    "youtube.com",
    "github.com",
    "reddit.com",
    "wikipedia.org",
    "chatgpt.com",
    "claude.ai",
    "discord.com",
    "open.spotify.com",
    "twitch.tv",
    "duckduckgo.com",
  ]) {
    assert.ok(darkCss.includes(`domain("${domain}")`), `dark CSS should cover ${domain}`);
  }

  // Never brute-force obfuscated Google Search / X pages
  assert.ok(!darkCss.includes("google.com/search"));
  assert.ok(!darkCss.includes('domain("x.com")'));

  // Strict dark DOM polarity guards (never paint dark onto light DOM modes)
  assert.ok(darkCss.includes("html[dark]"));
  assert.ok(darkCss.includes(':root.skin-theme-clientpref-night'));
  assert.ok(!darkCss.includes(':root.skin-theme-clientpref-day'));
  assert.ok(darkCss.includes('html.dark, :root[data-theme="dark"]'));
  assert.ok(!darkCss.includes('html.light'));
  assert.ok(darkCss.includes(':root[data-mode="dark"]'));
  assert.ok(darkCss.includes(".theme-dark {"));
  assert.ok(!darkCss.includes(".theme-light {"));
  assert.ok(darkCss.includes(":root:not(.theme-dark, .theme-light)"));
  assert.ok(darkCss.includes(".tw-root--theme-dark"));
  assert.ok(!darkCss.includes(".tw-root--theme-light"));
  assert.ok(darkCss.includes("@media (prefers-color-scheme: dark)"));
  // Opaque menu background derived from semi-transparent elevated token
  assert.match(darkCss, /--yt-spec-menu-background:\s*#[0-9a-f]{6}\s*!important/);
  // Claude v2 uses HSL channel triplets (not hex)
  assert.match(darkCss, /--bg-100:\s*\d+\s+\d+%\s+\d+%\s*!important/);
  assert.ok(darkCss.includes("#da9a63"));

  const lightCss = buildWebsiteThemeCSS({
    canvas: "#faf4ec",
    canvasMid: "#f1e3d2",
    elevated: "rgba(255, 252, 248, 0.94)",
    ink: "#222e4f",
    accent: "red; } body { display: none; }",
  }, true);

  // Strict light DOM polarity guards (never paint light onto dark DOM modes)
  assert.ok(lightCss.includes("html:not([dark])"));
  assert.ok(lightCss.includes(":root.skin-theme-clientpref-day"));
  assert.ok(lightCss.includes('html.light, :root[data-theme="light"]'));
  assert.ok(!lightCss.includes('html.dark,'));
  assert.ok(lightCss.includes(':root[data-mode="light"]'));
  assert.ok(lightCss.includes(".theme-light"));
  assert.ok(!lightCss.includes('domain("open.spotify.com")'), "dark-only Spotify must not be light-themed");
  assert.ok(lightCss.includes(".tw-root--theme-light"));
  assert.ok(lightCss.includes("@media (prefers-color-scheme: light)"));
  // Injection attempt must fall back safely
  assert.ok(!lightCss.includes("display: none"));
  assert.ok(lightCss.includes("#da9a63"));
});
