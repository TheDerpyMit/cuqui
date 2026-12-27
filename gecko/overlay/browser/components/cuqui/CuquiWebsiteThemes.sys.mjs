/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Curated website theming inspired by Catppuccin Userstyles:
// - Builds a consistent opaque multi-tier elevation ramp (crust -> mantle ->
//   base -> surface0/1/2 -> elevated) + WCAG-checked accent contrast from the
//   active Cuqui theme.
// - Strictly guards EVERY supported site by its own DOM light/dark theme marker
//   so a light Cuqui theme NEVER paints over a dark-mode page (and vice versa).
// - Only themes sites with stable semantic CSS design tokens (omitting
//   obfuscated SSR pages like Google Search and X where partial overrides break
//   AI Overviews, cards, and text contrast).

function sanitizeCssValue(value, fallback) {
  const clean = String(value || "").trim();
  if (!clean || /[;{}<>\\]/.test(clean)) return fallback;
  return clean;
}

function parseColorRgba(value) {
  const s = String(value || "").trim();
  let m = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(s);
  if (m) {
    const h = m[1];
    if (h.length === 3 || h.length === 4) {
      const r = parseInt(h[0] + h[0], 16);
      const g = parseInt(h[1] + h[1], 16);
      const b = parseInt(h[2] + h[2], 16);
      const a = h.length === 4 ? parseInt(h[3] + h[3], 16) / 255 : 1;
      return [r, g, b, a];
    }
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    const a = h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1;
    return [r, g, b, a];
  }
  m = /^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i.exec(s);
  if (m) {
    let a = 1;
    if (m[4] !== undefined) {
      a = m[4].endsWith("%") ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
    }
    return [
      Math.max(0, Math.min(255, Math.round(parseFloat(m[1])))),
      Math.max(0, Math.min(255, Math.round(parseFloat(m[2])))),
      Math.max(0, Math.min(255, Math.round(parseFloat(m[3])))),
      Math.max(0, Math.min(1, Number.isFinite(a) ? a : 1)),
    ];
  }
  return null;
}

function compositeRgb(fg, bg) {
  const a = fg[3] ?? 1;
  return [
    Math.round(fg[0] * a + bg[0] * (1 - a)),
    Math.round(fg[1] * a + bg[1] * (1 - a)),
    Math.round(fg[2] * a + bg[2] * (1 - a)),
  ];
}

function mixRgb(a, b, ratioA) {
  const t = Math.max(0, Math.min(1, ratioA));
  return [
    Math.round(a[0] * t + b[0] * (1 - t)),
    Math.round(a[1] * t + b[1] * (1 - t)),
    Math.round(a[2] * t + b[2] * (1 - t)),
  ];
}

function rgbToHex([r, g, b]) {
  return (
    "#" +
    [r, g, b]
      .map(n => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0"))
      .join("")
  );
}

function rgbToHslTriplet([r, g, b]) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  return `${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
}

function relativeLuminance([r, g, b]) {
  const chan = [r, g, b].map(v => {
    const n = v / 255;
    return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * chan[0] + 0.7152 * chan[1] + 0.0722 * chan[2];
}

function contrastRatio(a, b) {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function toOpaqueRgb(value, fallbackRgb, backdropRgb) {
  const parsed = parseColorRgba(value);
  if (!parsed) return fallbackRgb;
  return parsed[3] < 1 ? compositeRgb(parsed, backdropRgb) : [parsed[0], parsed[1], parsed[2]];
}

export function buildWebsiteThemeCSS(tokens, isLight) {
  const defaultBaseHex = isLight ? "#faf4ec" : "#0b1120";
  const defaultSurfaceHex = isLight ? "#f1e3d2" : "#17223b";
  const defaultInkHex = isLight ? "#222e4f" : "#f6efe7";
  const defaultAccentHex = "#da9a63";

  const baseRaw = sanitizeCssValue(tokens.canvas, defaultBaseHex);
  const surface0Raw = sanitizeCssValue(tokens.canvasMid, defaultSurfaceHex);
  const elevatedRaw = sanitizeCssValue(tokens.elevated, surface0Raw);
  const hoverRaw = sanitizeCssValue(tokens.hover, surface0Raw);
  const inkRaw = sanitizeCssValue(tokens.ink, defaultInkHex);
  const mutedRaw = sanitizeCssValue(tokens.inkSecondary, inkRaw);
  const subtleRaw = sanitizeCssValue(tokens.inkMuted, mutedRaw);
  const accentRaw = sanitizeCssValue(tokens.accent, defaultAccentHex);
  const border = sanitizeCssValue(
    tokens.border,
    isLight ? "rgba(0, 0, 0, 0.12)" : "rgba(255, 255, 255, 0.14)"
  );
  const borderSubtle = sanitizeCssValue(
    tokens.borderSubtle,
    isLight ? "rgba(0, 0, 0, 0.07)" : "rgba(255, 255, 255, 0.08)"
  );

  // Resolve to concrete opaque RGB so menus, overlays, popovers, and HSL-triplet
  // design systems (Claude) never render semi-transparent or mismatched.
  const fallbackBaseRgb = parseColorRgba(defaultBaseHex).slice(0, 3);
  const fallbackSurfaceRgb = parseColorRgba(defaultSurfaceHex).slice(0, 3);
  const fallbackInkRgb = parseColorRgba(defaultInkHex).slice(0, 3);
  const fallbackAccentRgb = parseColorRgba(defaultAccentHex).slice(0, 3);

  const baseRgb = toOpaqueRgb(baseRaw, fallbackBaseRgb, fallbackBaseRgb);
  const surface0Rgb = toOpaqueRgb(surface0Raw, fallbackSurfaceRgb, baseRgb);
  const elevatedRgb = toOpaqueRgb(elevatedRaw, surface0Rgb, baseRgb);
  const hoverRgb = toOpaqueRgb(hoverRaw, surface0Rgb, baseRgb);
  const inkRgb = toOpaqueRgb(inkRaw, fallbackInkRgb, baseRgb);
  const mutedRgb = toOpaqueRgb(mutedRaw, mixRgb(inkRgb, baseRgb, 0.76), baseRgb);
  const subtleRgb = toOpaqueRgb(subtleRaw, mixRgb(inkRgb, baseRgb, 0.56), baseRgb);
  const accentRgb = toOpaqueRgb(accentRaw, fallbackAccentRgb, baseRgb);

  const crustRgb = isLight
    ? mixRgb(surface0Rgb, inkRgb, 0.90)
    : mixRgb(baseRgb, [0, 0, 0], 0.80);
  const mantleRgb = isLight
    ? mixRgb(baseRgb, surface0Rgb, 0.58)
    : mixRgb(baseRgb, surface0Rgb, 0.86);
  const surface1Rgb = isLight
    ? mixRgb(surface0Rgb, inkRgb, 0.93)
    : mixRgb(surface0Rgb, inkRgb, 0.86);
  const surface2Rgb = isLight
    ? mixRgb(surface0Rgb, inkRgb, 0.85)
    : mixRgb(surface0Rgb, inkRgb, 0.76);
  const borderSolidRgb = mixRgb(inkRgb, baseRgb, isLight ? 0.16 : 0.18);
  const borderSubtleSolidRgb = mixRgb(inkRgb, baseRgb, isLight ? 0.09 : 0.11);
  const accentSoftRgb = mixRgb(accentRgb, baseRgb, isLight ? 0.15 : 0.22);
  const accentHoverRgb = mixRgb(accentRgb, inkRgb, 0.86);
  const visitedRgb = mixRgb(accentRgb, inkRgb, 0.68);

  const base = rgbToHex(baseRgb);
  const crust = rgbToHex(crustRgb);
  const mantle = rgbToHex(mantleRgb);
  const surface0 = rgbToHex(surface0Rgb);
  const surface1 = rgbToHex(surface1Rgb);
  const surface2 = rgbToHex(surface2Rgb);
  const elevated = rgbToHex(elevatedRgb);
  const hover = rgbToHex(hoverRgb);
  const ink = rgbToHex(inkRgb);
  const muted = rgbToHex(mutedRgb);
  const subtle = rgbToHex(subtleRgb);
  const accent = rgbToHex(accentRgb);
  const accentSoft = rgbToHex(accentSoftRgb);
  const accentHover = rgbToHex(accentHoverRgb);
  const visited = rgbToHex(visitedRgb);

  // Pick whichever on-accent foreground gives higher WCAG contrast.
  const darkCandidate = isLight ? [18, 20, 28] : baseRgb;
  const lightCandidate = [255, 255, 255];
  const accentInkRgb =
    contrastRatio(accentRgb, lightCandidate) >= contrastRatio(accentRgb, darkCandidate)
      ? lightCandidate
      : darkCandidate;
  const accentInk = rgbToHex(accentInkRgb);

  const scheme = isLight ? "light" : "dark";
  const polarityMedia = isLight
    ? "@media (prefers-color-scheme: light)"
    : "@media (prefers-color-scheme: dark)";

  // Site-specific strict DOM polarity selectors (adapted from Catppuccin Userstyles).
  const ytRoot = isLight ? "html:not([dark])" : "html[dark]";

  const ghStatic = isLight
    ? 'html[data-color-mode="light"][data-light-theme^="light"], html[data-color-mode="dark"][data-dark-theme^="light"]'
    : 'html[data-color-mode="dark"][data-dark-theme^="dark"], html[data-color-mode="light"][data-light-theme^="dark"]';
  const ghAuto = isLight
    ? 'html[data-color-mode="auto"][data-light-theme^="light"]'
    : 'html[data-color-mode="auto"][data-dark-theme^="dark"]';

  const redditStatic = isLight
    ? ":root.theme-light, html.theme-light, :root:not(.theme-dark).theme-rpl, :root:not(.theme-dark).theme-beta"
    : ":root.theme-dark, html.theme-dark";
  const redditAuto = ":root:not(.theme-dark, .theme-light)";

  const wikiStatic = isLight
    ? ":root.skin-theme-clientpref-day, :root:not(.skin-theme-clientpref-night, .skin-theme-clientpref-day, .skin-theme-clientpref-os)"
    : ":root.skin-theme-clientpref-night";
  const wikiAuto = ":root.skin-theme-clientpref-os";

  const chatgptRoot = isLight
    ? 'html.light, :root[data-theme="light"]'
    : 'html.dark, :root[data-theme="dark"]';

  const claudeRoot = isLight
    ? ':root[data-mode="light"]'
    : ':root[data-mode="dark"]';

  const discordRoot = isLight ? ".theme-light" : ".theme-dark";
  const twitchRoot = isLight ? ".tw-root--theme-light" : ".tw-root--theme-dark";

  const ddgStatic = isLight ? ":root:not(.dark-bg, .no-theme)" : ":root.dark-bg";
  const ddgAuto = ":root.no-theme";

  // Precomputed HSL channel triplets for Claude v2 (`hsl(var(--bg-100))`).
  const hsl = {
    base: rgbToHslTriplet(baseRgb),
    mantle: rgbToHslTriplet(mantleRgb),
    crust: rgbToHslTriplet(crustRgb),
    surface0: rgbToHslTriplet(surface0Rgb),
    surface1: rgbToHslTriplet(surface1Rgb),
    surface2: rgbToHslTriplet(surface2Rgb),
    borderSubtle: rgbToHslTriplet(borderSubtleSolidRgb),
    border: rgbToHslTriplet(borderSolidRgb),
    ink: rgbToHslTriplet(inkRgb),
    muted: rgbToHslTriplet(mutedRgb),
    subtle: rgbToHslTriplet(subtleRgb),
    accent: rgbToHslTriplet(accentRgb),
    accentHover: rgbToHslTriplet(accentHoverRgb),
    accentInk: rgbToHslTriplet(accentInkRgb),
  };

  const ghTokens = `
      color-scheme: ${scheme} !important;
      --bgColor-default: ${base} !important;
      --bgColor-muted: ${mantle} !important;
      --bgColor-inset: ${crust} !important;
      --bgColor-emphasis: ${surface2} !important;
      --bgColor-neutral-muted: ${surface0} !important;
      --bgColor-neutral-emphasis: ${surface2} !important;
      --bgColor-accent-muted: ${accentSoft} !important;
      --bgColor-accent-emphasis: ${accent} !important;
      --borderColor-default: ${border} !important;
      --borderColor-muted: ${borderSubtle} !important;
      --borderColor-accent-emphasis: ${accent} !important;
      --fgColor-default: ${ink} !important;
      --fgColor-muted: ${muted} !important;
      --fgColor-accent: ${accent} !important;
      --fgColor-onEmphasis: ${accentInk} !important;
      --control-bgColor-rest: ${surface0} !important;
      --control-bgColor-hover: ${surface1} !important;
      --control-bgColor-active: ${surface2} !important;
      --button-default-bgColor-rest: ${surface0} !important;
      --button-default-bgColor-hover: ${surface1} !important;
      --button-primary-bgColor-rest: ${accent} !important;
      --button-primary-bgColor-hover: ${accentHover} !important;
      --button-primary-fgColor-rest: ${accentInk} !important;
      --overlay-bgColor: ${elevated} !important;
      --header-bgColor: ${mantle} !important;
      --color-canvas-default: ${base} !important;
      --color-canvas-subtle: ${mantle} !important;
      --color-canvas-inset: ${crust} !important;
      --color-canvas-overlay: ${elevated} !important;
      --color-header-bg: ${mantle} !important;
      --color-page-header-bg: ${mantle} !important;
      --color-border-default: ${border} !important;
      --color-border-muted: ${borderSubtle} !important;
      --color-fg-default: ${ink} !important;
      --color-fg-muted: ${muted} !important;
      --color-fg-subtle: ${subtle} !important;
      --color-accent-fg: ${accent} !important;
      --color-accent-emphasis: ${accent} !important;
      --color-accent-subtle: ${accentSoft} !important;
      --color-btn-bg: ${surface0} !important;
      --color-btn-hover-bg: ${surface1} !important;
      --color-btn-border: ${border} !important;
      --focus-outlineColor: ${accent} !important;
      scrollbar-color: ${surface2} transparent !important;`;

  const redditTokens = `
      color-scheme: ${scheme} !important;
      --color-neutral-background: ${base} !important;
      --color-neutral-background-weak: ${mantle} !important;
      --color-neutral-background-medium: ${surface0} !important;
      --color-neutral-background-strong: ${elevated} !important;
      --color-neutral-background-hover: ${surface1} !important;
      --color-neutral-background-selected: ${accentSoft} !important;
      --color-neutral-background-container: ${surface0} !important;
      --color-secondary-background: ${surface0} !important;
      --color-secondary-background-hover: ${surface1} !important;
      --color-secondary-background-selected: ${accentSoft} !important;
      --color-neutral-border: ${border} !important;
      --color-neutral-border-weak: ${borderSubtle} !important;
      --color-neutral-border-medium: ${border} !important;
      --color-neutral-content: ${ink} !important;
      --color-neutral-content-strong: ${ink} !important;
      --color-neutral-content-weak: ${muted} !important;
      --color-tone-1: ${ink} !important;
      --color-tone-2: ${muted} !important;
      --color-tone-3: ${subtle} !important;
      --color-tone-4: ${surface0} !important;
      --color-tone-5: ${surface1} !important;
      --color-tone-6: ${surface2} !important;
      --color-tone-7: ${base} !important;
      --color-a-default: ${accent} !important;
      --color-a-visited: ${visited} !important;
      --color-primary: ${accent} !important;
      --color-primary-background: ${accent} !important;
      --color-primary-onBackground: ${accentInk} !important;
      --color-brand-background: ${accent} !important;
      --color-brand-onBackground: ${accentInk} !important;
      --shreddit-color-wordmark: ${accent} !important;
      scrollbar-color: ${surface2} transparent !important;`;

  const wikiTokens = `
      color-scheme: ${scheme} !important;
      --background-color-base: ${base} !important;
      --background-color-neutral: ${surface0} !important;
      --background-color-neutral-subtle: ${mantle} !important;
      --background-color-interactive: ${surface0} !important;
      --background-color-interactive-subtle: ${mantle} !important;
      --background-color-disabled-subtle: ${surface0} !important;
      --background-color-progressive-subtle: ${accentSoft} !important;
      --border-color-base: ${border} !important;
      --border-color-subtle: ${borderSubtle} !important;
      --border-color-muted: ${borderSubtle} !important;
      --color-base: ${ink} !important;
      --color-emphasized: ${ink} !important;
      --color-subtle: ${muted} !important;
      --color-progressive: ${accent} !important;
      --color-progressive--hover: ${accentHover} !important;
      --color-visited: ${visited} !important;
      scrollbar-color: ${surface2} transparent !important;`;

  const ddgTokens = `
      color-scheme: ${scheme} !important;
      --theme-col-bg-page: ${base} !important;
      --theme-bg-home: ${base} !important;
      --theme-bg-legacy-home: ${base} !important;
      --theme-bg-home-bottom: ${base} !important;
      --theme-bg-results: ${base} !important;
      --theme-bg-header: ${mantle} !important;
      --theme-bg-card: ${surface0} !important;
      --theme-col-bg-card: ${surface0} !important;
      --theme-col-bg-expandcollapse: ${surface0} !important;
      --theme-bg-cta-cards: ${surface0} !important;
      --theme-searchbox-bg: ${surface0} !important;
      --theme-searchbox-bg--hover: ${surface1} !important;
      --theme-searchbox-bg--active: ${surface1} !important;
      --theme-col-border-ui: ${border} !important;
      --theme-col-txt-title: ${accent} !important;
      --theme-col-txt-title-visited: ${visited} !important;
      --theme-col-txt-snippet: ${muted} !important;
      --theme-col-txt-card: ${ink} !important;
      --theme-col-txt-card-title: ${ink} !important;
      --theme-col-txt-card-body: ${ink} !important;
      --theme-col-txt-url-domain: ${muted} !important;
      --theme-col-txt-url-path: ${subtle} !important;
      --sds-color-text-01: ${ink} !important;
      --sds-color-text-03: ${subtle} !important;
      --sds-color-text-04: ${muted} !important;
      --sds-color-text-accent-01: ${accent} !important;
      scrollbar-color: ${surface2} transparent !important;`;

  // Spotify Web is dark-only (.encore-dark-theme); only theme it on dark Cuqui themes.
  const spotifyBlock = isLight
    ? ""
    : `
/* ========================================================================
   Spotify Web (dark-only UI — matched on dark Cuqui themes)
   ======================================================================== */
@-moz-document domain("open.spotify.com") {
  @media (forced-colors: none) {
    :root, body, .encore-dark-theme {
      color-scheme: dark !important;
      --background-base: ${base} !important;
      --background-highlight: ${surface0} !important;
      --background-press: ${surface1} !important;
      --background-elevated-base: ${mantle} !important;
      --background-elevated-highlight: ${surface0} !important;
      --background-elevated-press: ${surface1} !important;
      --background-tinted-base: ${surface0} !important;
      --background-tinted-highlight: ${surface1} !important;
      --text-base: ${ink} !important;
      --text-subdued: ${muted} !important;
      --text-bright-accent: ${accent} !important;
      --essential-bright-accent: ${accent} !important;
      background-color: ${crust} !important;
      scrollbar-color: ${surface2} transparent !important;
    }
    footer[data-testid="now-playing-bar"] {
      background-color: ${mantle} !important;
    }
  }
}`;

  return `
/* Cuqui Curated Website Themes — polarity-locked Catppuccin-style token ricing */

/* ========================================================================
   YouTube
   ======================================================================== */
@-moz-document domain("youtube.com") {
  @media (forced-colors: none) {
    ${ytRoot} {
      color-scheme: ${scheme} !important;
      --yt-spec-base-background: ${base} !important;
      --yt-spec-raised-background: ${surface0} !important;
      --yt-spec-menu-background: ${elevated} !important;
      --yt-spec-frosted-glass-desktop: color-mix(in srgb, ${mantle} 88%, transparent) !important;
      --yt-spec-inverted-background: ${ink} !important;
      --yt-spec-text-primary-inverse: ${base} !important;
      --yt-spec-general-background-a: ${base} !important;
      --yt-spec-general-background-b: ${mantle} !important;
      --yt-spec-general-background-c: ${crust} !important;
      --yt-spec-brand-background-solid: ${mantle} !important;
      --yt-spec-brand-background-primary: ${mantle} !important;
      --yt-spec-brand-background-secondary: ${surface0} !important;
      --yt-spec-additive-background: ${surface1} !important;
      --yt-spec-badge-chip-background: ${surface0} !important;
      --yt-spec-button-chip-background-hover: ${surface1} !important;
      --yt-spec-10-percent-layer: ${border} !important;
      --yt-spec-outline: ${border} !important;
      --yt-spec-text-primary: ${ink} !important;
      --yt-spec-text-secondary: ${muted} !important;
      --yt-spec-text-disabled: ${subtle} !important;
      --yt-sys-color-baseline--text-primary: ${ink} !important;
      --yt-sys-color-baseline--text-secondary: ${muted} !important;
      --yt-spec-call-to-action: ${accent} !important;
      --yt-spec-call-to-action-inverse: ${accentInk} !important;
      --yt-spec-themed-blue: ${accent} !important;
      --yt-spec-icon-active-other: ${ink} !important;
      --yt-spec-icon-inactive: ${muted} !important;
      --yt-spec-brand-icon-active: ${accent} !important;
      scrollbar-color: ${surface2} transparent !important;
    }
    ${ytRoot} body,
    ${ytRoot} ytd-app,
    ${ytRoot} ytd-watch-flexy,
    ${ytRoot} ytd-browse,
    ${ytRoot} ytd-search,
    ${ytRoot} #page-manager {
      background-color: ${base} !important;
      color: ${ink} !important;
    }
    ${ytRoot} ytd-masthead,
    ${ytRoot} ytd-masthead #background,
    ${ytRoot} #masthead-container,
    ${ytRoot} #chips-wrapper,
    ${ytRoot} ytd-feed-filter-chip-bar-renderer {
      background-color: ${mantle} !important;
      border-bottom: 1px solid ${borderSubtle} !important;
    }
    ${ytRoot} #guide-content,
    ${ytRoot} ytd-guide-renderer,
    ${ytRoot} ytd-mini-guide-renderer,
    ${ytRoot} ytd-mini-guide-entry-renderer {
      background-color: ${mantle} !important;
    }
    ${ytRoot} ytd-guide-entry-renderer[active] a,
    ${ytRoot} ytd-guide-entry-renderer[active] tp-yt-paper-item {
      background-color: ${accentSoft} !important;
      color: ${ink} !important;
    }
    ${ytRoot} ytd-guide-entry-renderer[active] yt-icon {
      color: ${accent} !important;
    }
    ${ytRoot} #search-form #container,
    ${ytRoot} .ytSearchboxComponentInputBox {
      background-color: ${surface0} !important;
      border-color: ${border} !important;
      color: ${ink} !important;
    }
    ${ytRoot} .ytSearchboxComponentInputBoxHasFocus {
      border-color: ${accent} !important;
    }
    ${ytRoot} #search-icon-legacy,
    ${ytRoot} .ytSearchboxComponentSearchButton {
      background-color: ${surface1} !important;
      border-color: ${border} !important;
      color: ${ink} !important;
    }
    ${ytRoot} .ytSearchboxComponentSuggestionsContainer,
    ${ytRoot} .sbsb_a,
    ${ytRoot} tp-yt-paper-listbox,
    ${ytRoot} ytd-multi-page-menu-renderer {
      background-color: ${elevated} !important;
      border: 1px solid ${border} !important;
    }
    ${ytRoot} yt-chip-cloud-chip-renderer[selected] #chip-container,
    ${ytRoot} yt-chip-cloud-chip-renderer[selected] .ytChipShapeChip {
      background-color: ${accent} !important;
      color: ${accentInk} !important;
    }
    ${ytRoot} #description.ytd-watch-metadata,
    ${ytRoot} ytd-watch-metadata #description-inner {
      background-color: ${surface0} !important;
    }
    ${ytRoot} .ytp-play-progress,
    ${ytRoot} .ytp-scrubber-button,
    ${ytRoot} #progress.ytd-thumbnail-overlay-resume-playback-renderer {
      background-color: ${accent} !important;
    }
    ${ytRoot} ::selection {
      background: ${accentSoft} !important;
      color: ${ink} !important;
    }
  }
}

/* ========================================================================
   GitHub
   ======================================================================== */
@-moz-document domain("github.com") {
  @media (forced-colors: none) {
    ${ghStatic} {${ghTokens}
    }
    ${ghStatic} .AppHeader {
      background-color: ${mantle} !important;
      border-bottom: 1px solid ${borderSubtle} !important;
    }
    ${ghStatic} ::selection {
      background: ${accentSoft} !important;
      color: ${ink} !important;
    }
    ${polarityMedia} {
      ${ghAuto} {${ghTokens}
      }
      ${ghAuto} .AppHeader {
        background-color: ${mantle} !important;
        border-bottom: 1px solid ${borderSubtle} !important;
      }
      ${ghAuto} ::selection {
        background: ${accentSoft} !important;
        color: ${ink} !important;
      }
    }
  }
}

/* ========================================================================
   Reddit
   ======================================================================== */
@-moz-document domain("reddit.com") {
  @media (forced-colors: none) {
    ${redditStatic} {${redditTokens}
    }
    ${redditStatic} body,
    ${redditStatic} shreddit-app {
      background-color: ${base} !important;
      color: ${ink} !important;
    }
    ${redditStatic} reddit-header-large,
    ${redditStatic} header.v2,
    ${redditStatic} #left-sidebar-container {
      background-color: ${mantle} !important;
      border-color: ${borderSubtle} !important;
    }
    ${redditStatic} ::selection {
      background: ${accentSoft} !important;
      color: ${ink} !important;
    }
    ${polarityMedia} {
      ${redditAuto} {${redditTokens}
      }
      ${redditAuto} body,
      ${redditAuto} shreddit-app {
        background-color: ${base} !important;
        color: ${ink} !important;
      }
      ${redditAuto} reddit-header-large,
      ${redditAuto} header.v2,
      ${redditAuto} #left-sidebar-container {
        background-color: ${mantle} !important;
        border-color: ${borderSubtle} !important;
      }
    }
  }
}

/* ========================================================================
   Wikipedia
   ======================================================================== */
@-moz-document domain("wikipedia.org") {
  @media (forced-colors: none) {
    ${wikiStatic} {${wikiTokens}
    }
    ${wikiStatic} body,
    ${wikiStatic} .mw-page-container,
    ${wikiStatic} .vector-header-container,
    ${wikiStatic} .vector-sticky-header,
    ${wikiStatic} #mw-panel {
      background-color: ${base} !important;
      color: ${ink} !important;
    }
    ${wikiStatic} .infobox:not(.notheme),
    ${wikiStatic} .wikitable:not(.notheme),
    ${wikiStatic} .toc,
    ${wikiStatic} .catlinks,
    ${wikiStatic} .mw-body-content pre {
      background-color: ${surface0} !important;
      border-color: ${border} !important;
    }
    ${wikiStatic} ::selection {
      background: ${accentSoft} !important;
      color: ${ink} !important;
    }
    ${polarityMedia} {
      ${wikiAuto} {${wikiTokens}
      }
      ${wikiAuto} body,
      ${wikiAuto} .mw-page-container,
      ${wikiAuto} .vector-header-container,
      ${wikiAuto} .vector-sticky-header,
      ${wikiAuto} #mw-panel {
        background-color: ${base} !important;
        color: ${ink} !important;
      }
      ${wikiAuto} .infobox:not(.notheme),
      ${wikiAuto} .wikitable:not(.notheme),
      ${wikiAuto} .toc,
      ${wikiAuto} .catlinks,
      ${wikiAuto} .mw-body-content pre {
        background-color: ${surface0} !important;
        border-color: ${border} !important;
      }
      ${wikiAuto} ::selection {
        background: ${accentSoft} !important;
        color: ${ink} !important;
      }
    }
  }
}

/* ========================================================================
   ChatGPT
   ======================================================================== */
@-moz-document domain("chatgpt.com") {
  @media (forced-colors: none) {
    ${chatgptRoot} {
      color-scheme: ${scheme} !important;
      --main-page-background: ${base} !important;
      --main-surface-primary: ${base} !important;
      --main-surface-secondary: ${surface0} !important;
      --main-surface-tertiary: ${surface1} !important;
      --sidebar-surface-primary: ${mantle} !important;
      --sidebar-surface-secondary: ${surface0} !important;
      --sidebar-surface-tertiary: ${surface1} !important;
      --composer-surface: ${surface0} !important;
      --message-surface: ${surface0} !important;
      --bg-primary: ${base} !important;
      --bg-secondary: ${mantle} !important;
      --bg-tertiary: ${surface0} !important;
      --app-color-background-surface: ${base} !important;
      --app-color-background-surface-under: ${mantle} !important;
      --app-color-background-editor-opaque: ${mantle} !important;
      --app-color-background-application-menu: ${elevated} !important;
      --app-color-background-control: ${surface0} !important;
      --app-color-background-elevated-primary: ${elevated} !important;
      --app-color-background-elevated-primary-opaque: ${elevated} !important;
      --app-color-background-elevated-secondary: ${surface0} !important;
      --app-color-background-elevated-secondary-opaque: ${surface0} !important;
      --app-color-background-card: ${surface0} !important;
      --color-background-panel: ${base} !important;
      --color-background-composer-action-bar: ${surface1} !important;
      --color-background-user-message: ${accentSoft} !important;
      --color-text-user-message: ${ink} !important;
      --app-color-text-foreground: ${ink} !important;
      --app-color-text-foreground-secondary: ${muted} !important;
      --app-color-text-foreground-tertiary: ${subtle} !important;
      --app-color-icon-primary: ${ink} !important;
      --app-color-icon-secondary: ${muted} !important;
      --app-color-icon-tertiary: ${subtle} !important;
      --app-color-icon-accent: ${accent} !important;
      --app-color-border: ${border} !important;
      --app-color-border-light: ${borderSubtle} !important;
      --border-light: ${borderSubtle} !important;
      --border-medium: ${border} !important;
      --border-heavy: ${border} !important;
      --text-primary: ${ink} !important;
      --text-secondary: ${muted} !important;
      --text-tertiary: ${subtle} !important;
      --color-accent: ${accent} !important;
      --color-text-accent: ${accent} !important;
      --link: ${accent} !important;
      scrollbar-color: ${surface2} transparent !important;
    }
    ${chatgptRoot} ::selection {
      background: ${accentSoft} !important;
      color: ${ink} !important;
    }
  }
}

/* ========================================================================
   Claude (uses HSL channel triplets for v2 design tokens)
   ======================================================================== */
@-moz-document domain("claude.ai") {
  @media (forced-colors: none) {
    ${claudeRoot} {
      color-scheme: ${scheme} !important;
      --bg-000: ${hsl.surface0} !important;
      --bg-100: ${hsl.base} !important;
      --bg-200: ${hsl.mantle} !important;
      --bg-300: ${hsl.surface0} !important;
      --bg-400: ${hsl.surface1} !important;
      --bg-500: ${hsl.surface2} !important;
      --border-000: ${hsl.base} !important;
      --border-100: ${hsl.borderSubtle} !important;
      --border-200: ${hsl.borderSubtle} !important;
      --border-300: ${hsl.border} !important;
      --border-400: ${hsl.border} !important;
      --border-500: ${hsl.surface2} !important;
      --text-000: ${hsl.ink} !important;
      --text-100: ${hsl.ink} !important;
      --text-200: ${hsl.ink} !important;
      --text-300: ${hsl.muted} !important;
      --text-400: ${hsl.subtle} !important;
      --text-500: ${hsl.subtle} !important;
      --accent-brand: ${hsl.accent} !important;
      --accent-000: ${hsl.accent} !important;
      --accent-100: ${hsl.accent} !important;
      --accent-200: ${hsl.accentHover} !important;
      --accent-main-000: ${hsl.accent} !important;
      --accent-main-100: ${hsl.accent} !important;
      --accent-main-200: ${hsl.accentHover} !important;
      --brand-000: ${hsl.accent} !important;
      --brand-100: ${hsl.accentHover} !important;
      --oncolor-000: ${hsl.accentInk} !important;
      --oncolor-100: ${hsl.accentInk} !important;
      scrollbar-color: ${surface2} transparent !important;
    }
    ${claudeRoot} ::selection {
      background: ${accentSoft} !important;
      color: ${ink} !important;
    }
  }
}

/* ========================================================================
   Discord
   ======================================================================== */
@-moz-document domain("discord.com") {
  @media (forced-colors: none) {
    ${discordRoot} {
      color-scheme: ${scheme} !important;
      --background-primary: ${base} !important;
      --background-secondary: ${mantle} !important;
      --background-secondary-alt: ${crust} !important;
      --background-tertiary: ${crust} !important;
      --background-floating: ${elevated} !important;
      --background-accent: ${accent} !important;
      --bg-base-primary: ${base} !important;
      --bg-base-secondary: ${mantle} !important;
      --bg-base-tertiary: ${crust} !important;
      --background-surface-high: ${surface0} !important;
      --background-surface-higher: ${surface1} !important;
      --background-surface-highest: ${surface2} !important;
      --chat-background-default: ${base} !important;
      --channeltextarea-background: ${surface0} !important;
      --background-modifier-hover: ${hover} !important;
      --background-modifier-selected: ${accentSoft} !important;
      --background-modifier-accent: ${borderSubtle} !important;
      --text-normal: ${ink} !important;
      --text-muted: ${muted} !important;
      --text-link: ${accent} !important;
      --brand-500: ${accent} !important;
      --brand-560: ${accentHover} !important;
      --scrollbar-auto-thumb: ${surface2} !important;
      --scrollbar-auto-track: transparent !important;
      --scrollbar-thin-thumb: ${surface2} !important;
    }
  }
}
${spotifyBlock}

/* ========================================================================
   Twitch
   ======================================================================== */
@-moz-document domain("twitch.tv") {
  @media (forced-colors: none) {
    ${twitchRoot} {
      color-scheme: ${scheme} !important;
      --color-background-body: ${base} !important;
      --color-background-base: ${mantle} !important;
      --color-background-alt: ${surface0} !important;
      --color-background-alt-2: ${surface1} !important;
      --color-background-float: ${elevated} !important;
      --color-background-top-nav-default: ${mantle} !important;
      --color-background-input: ${surface0} !important;
      --color-background-input-focus: ${surface1} !important;
      --color-background-button-primary-default: ${accent} !important;
      --color-background-button-primary-hover: ${accentHover} !important;
      --color-text-button-primary: ${accentInk} !important;
      --color-text-base: ${ink} !important;
      --color-text-alt: ${muted} !important;
      --color-text-alt-2: ${subtle} !important;
      --color-text-link: ${accent} !important;
      --color-border-base: ${borderSubtle} !important;
      scrollbar-color: ${surface2} transparent !important;
    }
  }
}

/* ========================================================================
   DuckDuckGo
   ======================================================================== */
@-moz-document domain("duckduckgo.com"), domain("duck.ai") {
  @media (forced-colors: none) {
    ${ddgStatic} {${ddgTokens}
    }
    ${ddgStatic} body {
      background-color: ${base} !important;
      color: ${ink} !important;
    }
    ${polarityMedia} {
      ${ddgAuto} {${ddgTokens}
      }
      ${ddgAuto} body {
        background-color: ${base} !important;
        color: ${ink} !important;
      }
    }
  }
}
`;
}
