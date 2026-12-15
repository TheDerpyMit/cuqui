/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Cuqui Browser — De-Mozilla'd Performance, Privacy & Theme Defaults

// Telemetry, Pocket, Normandy, and Sponsored Content Removal
pref("toolkit.telemetry.enabled", false);
pref("toolkit.telemetry.unified", false);
pref("toolkit.telemetry.archive.enabled", false);
pref("toolkit.telemetry.newProfilePing.enabled", false);
pref("toolkit.telemetry.shutdownPingSender.enabled", false);
pref("toolkit.telemetry.updatePing.enabled", false);
pref("toolkit.telemetry.bhrPing.enabled", false);
pref("toolkit.telemetry.firstShutdownPing.enabled", false);
pref("datareporting.healthreport.uploadEnabled", false);
pref("datareporting.policy.dataSubmissionEnabled", false);
pref("browser.ping-centre.telemetry", false);
pref("app.normandy.enabled", false);
pref("app.shield.optoutstudies.enabled", false);
pref("extensions.pocket.enabled", false);
pref("browser.newtabpage.activity-stream.feeds.telemetry", false);
pref("browser.newtabpage.activity-stream.telemetry", false);
pref("browser.newtabpage.activity-stream.showSponsored", false);
pref("browser.newtabpage.activity-stream.showSponsoredTopSites", false);

// GPU WebRender, Glassmorphism, HTTP/3, Tab Groups & Split View
// Leave graphics acceleration selection to Gecko and its driver checks.
pref("layout.css.backdrop-filter.enabled", true);
pref("svg.context-properties.content.enabled", true);
pref("network.http.http3.enable", true);
pref("browser.tabs.groups.enabled", true);
pref("browser.tabs.groups.hoverPreview.enabled", true);
pref("browser.tabs.splitView.enabled", true);
pref("browser.tabs.unloadOnLowMemory", true);
pref("widget.windows.mica", true);
pref("widget.macos.native-context-menus", true);
pref("privacy.trackingprotection.enabled", true);
pref("privacy.trackingprotection.socialtracking.enabled", true);
pref("sidebar.revamp", true);
pref("sidebar.visibility", "hide-launcher");
pref("sidebar.verticalTabs", false);
pref("sidebar.verticalTabs.dragToPinPromo.dismissed", true);
pref("browser.toolbars.bookmarks.visibility", "never");
pref("browser.ml.chat.enabled", false);

// Calm Distraction-Free Reader Defaults
pref("reader.font_type", "serif");
pref("reader.content_width", 4);
pref("reader.line_height", 5);

// Cuqui Appearance, Spaces & Rust Adblock Defaults
pref("cuqui.theme", "midnight-atlas");
pref("cuqui.glass", "crystal");
pref("cuqui.shader", "calm-mesh");
pref("cuqui.layout", "compact-top-bar");
pref("cuqui.shaderPaused", false);
pref("cuqui.onboardingCompleted", false);
pref("cuqui.idleSleepMs", 300000);
pref("cuqui.spaces", "[]");
pref("cuqui.shortcuts", "[]");

// Cuqui prunes Mozilla promo, support, lab and newsletter settings
pref("browser.preferences.moreFromMozilla", false);
pref("browser.preferences.experimental.hidden", true);
pref("browser.preferences.moreFromMozilla.enabled", false);

// Cuqui Internal Start & Welcome Routes
pref("browser.startup.page", 1);
pref("browser.startup.firstrunSkipsHomepage", false);
pref("browser.startup.homepage", "chrome://cuqui/content/webui/index.html?page=start");
pref("browser.newtabpage.enabled", true);
pref("cuqui.showSpaces", true);
pref("browser.startup.homepage_override.mstone", "ignore");
pref("browser.shell.checkDefaultBrowser", false);
pref("trailhead.firstrun.didSeeAboutWelcome", true);

pref("general.smoothScroll", true);
