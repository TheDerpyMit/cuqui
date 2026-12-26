/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Curated website ricing stylesheet generator inspired by Catppuccin Userstyles:
// builds a 7-tier semantic elevation ramp (crust -> mantle -> base -> surface0/1/2
// + accent/accentSoft/accentInk) from the active Cuqui theme and maps it onto
// each supported site's native CSS design tokens.

function sanitizeCssValue(value, fallback) {
  const clean = String(value || "").trim();
  if (!clean || /[;{}<>\\]/.test(clean)) return fallback;
  return clean;
}

export function buildWebsiteThemeCSS(tokens, isLight) {
  const base = sanitizeCssValue(tokens.canvas, isLight ? "#faf4ec" : "#0b1120");
  const surface0 = sanitizeCssValue(tokens.canvasMid, isLight ? "#f1e3d2" : "#17223b");
  const elevated = sanitizeCssValue(tokens.elevated, surface0);
  const hover = sanitizeCssValue(tokens.hover, surface0);
  const border = sanitizeCssValue(tokens.border, isLight ? "rgba(0, 0, 0, 0.12)" : "rgba(255, 255, 255, 0.14)");
  const borderSubtle = sanitizeCssValue(tokens.borderSubtle, isLight ? "rgba(0, 0, 0, 0.07)" : "rgba(255, 255, 255, 0.08)");
  const ink = sanitizeCssValue(tokens.ink, isLight ? "#222e4f" : "#f6efe7");
  const muted = sanitizeCssValue(tokens.inkSecondary, ink);
  const subtle = sanitizeCssValue(tokens.inkMuted, muted);
  const accent = sanitizeCssValue(tokens.accent, "#da9a63");

  // Catppuccin-style multi-tier elevation ramp derived from the active Cuqui palette
  const crust = isLight
    ? `color-mix(in srgb, ${surface0} 92%, ${ink})`
    : `color-mix(in srgb, ${base} 82%, #000000)`;
  const mantle = isLight
    ? `color-mix(in srgb, ${base} 62%, ${surface0})`
    : `color-mix(in srgb, ${base} 92%, ${surface0})`;
  const surface1 = isLight
    ? `color-mix(in srgb, ${surface0} 94%, ${ink})`
    : `color-mix(in srgb, ${surface0} 84%, ${ink})`;
  const surface2 = isLight
    ? `color-mix(in srgb, ${surface0} 86%, ${ink})`
    : `color-mix(in srgb, ${surface0} 74%, ${ink})`;
  const accentSoft = `color-mix(in srgb, ${accent} ${isLight ? "14%" : "20%"}, ${base})`;
  const accentHover = `color-mix(in srgb, ${accent} 86%, ${ink})`;
  const accentInk = isLight ? "#ffffff" : base;
  const visited = `color-mix(in srgb, ${accent} 68%, ${ink})`;
  const scheme = isLight ? "light" : "dark";

  const ytRoot = isLight ? "html:not([dark])" : "html[dark]";
  const ghRoot = isLight
    ? 'html[data-color-mode="light"], html[data-color-mode="auto"]'
    : 'html[data-color-mode="dark"], html[data-color-mode="auto"]';
  const polarityMedia = isLight
    ? "@media (prefers-color-scheme: light)"
    : "@media (prefers-color-scheme: dark)";
  const twRoot = isLight ? ":root" : ":root.tw-root--theme-dark, html.tw-root--theme-dark, :root";

  return `
/* Cuqui Curated Website Themes — Catppuccin-style multi-tier token ricing */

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
      --yt-spec-inverted-background: ${accent} !important;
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
      --yt-spec-text-primary-inverse: ${accentInk} !important;
      --yt-spec-text-secondary: ${muted} !important;
      --yt-spec-text-disabled: ${subtle} !important;
      --yt-spec-call-to-action: ${accent} !important;
      --yt-spec-call-to-action-inverse: ${accentInk} !important;
      --yt-spec-themed-blue: ${accent} !important;
      --yt-spec-icon-active-other: ${ink} !important;
      --yt-spec-icon-inactive: ${muted} !important;
      --yt-spec-brand-icon-active: ${accent} !important;
      --yt-spec-static-brand-red: ${accent} !important;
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
    ${ghRoot} {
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
      scrollbar-color: ${surface2} transparent !important;
    }
    ${ghRoot} .AppHeader {
      background-color: ${mantle} !important;
      border-bottom: 1px solid ${borderSubtle} !important;
    }
    ${ghRoot} ::selection {
      background: ${accentSoft} !important;
      color: ${ink} !important;
    }
  }
}

/* ========================================================================
   Reddit
   ======================================================================== */
@-moz-document domain("reddit.com") {
  @media (forced-colors: none) {
    ${polarityMedia} {
      :root, html, body, shreddit-app {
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
        --color-a-default: ${accent} !important;
        --color-a-visited: ${visited} !important;
        --color-brand-background: ${accent} !important;
        --color-primary-background: ${accent} !important;
        background-color: ${base} !important;
        color: ${ink} !important;
        scrollbar-color: ${surface2} transparent !important;
      }
      reddit-header-large, header.v2, #left-sidebar-container {
        background-color: ${mantle} !important;
        border-color: ${borderSubtle} !important;
      }
      ::selection {
        background: ${accentSoft} !important;
        color: ${ink} !important;
      }
    }
  }
}

/* ========================================================================
   Wikipedia
   ======================================================================== */
@-moz-document domain("wikipedia.org") {
  @media (forced-colors: none) {
    ${polarityMedia} {
      :root, html, body {
        color-scheme: ${scheme} !important;
        --background-color-base: ${base} !important;
        --background-color-neutral: ${surface0} !important;
        --background-color-neutral-subtle: ${mantle} !important;
        --background-color-interactive: ${surface0} !important;
        --background-color-interactive-subtle: ${mantle} !important;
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
        background-color: ${base} !important;
        color: ${ink} !important;
        scrollbar-color: ${surface2} transparent !important;
      }
      .mw-page-container, .vector-header-container, .vector-sticky-header, #mw-panel {
        background-color: ${base} !important;
      }
      .infobox, .wikitable, .toc, .catlinks, .mw-body-content pre {
        background-color: ${surface0} !important;
        border-color: ${border} !important;
      }
      ::selection {
        background: ${accentSoft} !important;
        color: ${ink} !important;
      }
    }
  }
}

/* ========================================================================
   Google Search
   ======================================================================== */
@-moz-document url-prefix("https://www.google.com/search"), url-prefix("https://www.google.co."), url-prefix("https://www.google.de/search"), url-prefix("https://www.google.fr/search"), url-prefix("https://www.google.ca/search") {
  @media (forced-colors: none) {
    ${polarityMedia} {
      html, body, #searchform, .sfbg, #appbar, #top_nav, .appbar, #rcnt, #center_col {
        background-color: ${base} !important;
        color: ${ink} !important;
        scrollbar-color: ${surface2} transparent !important;
      }
      #fbar, footer, .fbar {
        background-color: ${mantle} !important;
        border-color: ${borderSubtle} !important;
      }
      .RNNXgb, .aajZCb {
        background-color: ${surface0} !important;
        border: 1px solid ${border} !important;
      }
      .kp-wholepage, .osrp-blk, .g-blk {
        background-color: ${mantle} !important;
        border-color: ${borderSubtle} !important;
      }
      a h3, a:link {
        color: ${accent} !important;
      }
      a:visited, a:visited h3 {
        color: ${visited} !important;
      }
      ::selection {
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
    ${polarityMedia} {
      :root, html, body {
        color-scheme: ${scheme} !important;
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
        --border-light: ${borderSubtle} !important;
        --border-medium: ${border} !important;
        --border-heavy: ${border} !important;
        --text-primary: ${ink} !important;
        --text-secondary: ${muted} !important;
        --text-tertiary: ${subtle} !important;
        --link: ${accent} !important;
        scrollbar-color: ${surface2} transparent !important;
      }
      ::selection {
        background: ${accentSoft} !important;
        color: ${ink} !important;
      }
    }
  }
}

/* ========================================================================
   Claude
   ======================================================================== */
@-moz-document domain("claude.ai") {
  @media (forced-colors: none) {
    ${polarityMedia} {
      :root, html, body {
        background-color: ${base} !important;
        color: ${ink} !important;
        scrollbar-color: ${surface2} transparent !important;
      }
      nav, aside {
        background-color: ${mantle} !important;
      }
      ::selection {
        background: ${accentSoft} !important;
        color: ${ink} !important;
      }
    }
  }
}

/* ========================================================================
   Perplexity
   ======================================================================== */
@-moz-document domain("perplexity.ai") {
  @media (forced-colors: none) {
    ${polarityMedia} {
      :root, html, body {
        background-color: ${base} !important;
        color: ${ink} !important;
        scrollbar-color: ${surface2} transparent !important;
      }
      ::selection {
        background: ${accentSoft} !important;
        color: ${ink} !important;
      }
    }
  }
}

/* ========================================================================
   Discord
   ======================================================================== */
@-moz-document domain("discord.com") {
  @media (forced-colors: none) {
    ${polarityMedia} {
      :root, .theme-dark, .theme-light {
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
}

/* ========================================================================
   Spotify Web
   ======================================================================== */
@-moz-document domain("open.spotify.com") {
  @media (forced-colors: none) {
    ${polarityMedia} {
      :root, body, .encore-dark-theme {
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
  }
}

/* ========================================================================
   Twitch
   ======================================================================== */
@-moz-document domain("twitch.tv") {
  @media (forced-colors: none) {
    ${polarityMedia} {
      ${twRoot} {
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
}

/* ========================================================================
   DuckDuckGo
   ======================================================================== */
@-moz-document domain("duckduckgo.com") {
  @media (forced-colors: none) {
    ${polarityMedia} {
      :root, html, body {
        --theme-bg-home: ${base} !important;
        --theme-bg-results: ${base} !important;
        --theme-bg-header: ${mantle} !important;
        --theme-bg-card: ${surface0} !important;
        --theme-col-txt-title: ${accent} !important;
        --theme-col-txt-title-visited: ${visited} !important;
        --theme-col-txt-snippet: ${muted} !important;
        background-color: ${base} !important;
        color: ${ink} !important;
        scrollbar-color: ${surface2} transparent !important;
      }
    }
  }
}

/* ========================================================================
   X / Twitter
   ======================================================================== */
@-moz-document domain("x.com"), domain("twitter.com") {
  @media (forced-colors: none) {
    ${polarityMedia} {
      html, body {
        background-color: ${base} !important;
        color: ${ink} !important;
        scrollbar-color: ${surface2} transparent !important;
      }
      ::selection {
        background: ${accentSoft} !important;
        color: ${ink} !important;
      }
    }
  }
}
`;
}
