/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Cuqui Browser — De-Mozilla'd Performance, Privacy & Theme Defaults

// Disable Mozilla telemetry and experiments at the preference layer, including
// existing profiles. Keep security, extension, and Cuqui updater services intact.
pref("toolkit.telemetry.enabled", false, locked);
pref("toolkit.telemetry.unified", false, locked);
pref("toolkit.telemetry.archive.enabled", false, locked);
pref("toolkit.telemetry.newProfilePing.enabled", false, locked);
pref("toolkit.telemetry.shutdownPingSender.enabled", false, locked);
pref("toolkit.telemetry.updatePing.enabled", false, locked);
pref("toolkit.telemetry.bhrPing.enabled", false, locked);
pref("toolkit.telemetry.firstShutdownPing.enabled", false, locked);
pref("datareporting.healthreport.uploadEnabled", false, locked);
pref("datareporting.policy.dataSubmissionEnabled", false, locked);
pref("browser.ping-centre.telemetry", false, locked);
pref("app.normandy.enabled", false, locked);
pref("app.shield.optoutstudies.enabled", false, locked);
pref("extensions.pocket.enabled", false);
pref("browser.newtabpage.activity-stream.feeds.telemetry", false, locked);
pref("browser.newtabpage.activity-stream.telemetry", false, locked);
pref("browser.newtabpage.activity-stream.showSponsored", false);
pref("browser.newtabpage.activity-stream.showSponsoredTopSites", false);

pref("datareporting.usage.uploadEnabled", false, locked);
pref("browser.discovery.enabled", false, locked);
pref("nimbus.rollouts.enabled", false, locked);
pref("browser.crashReports.unsubmittedCheck.enabled", false, locked);
pref("browser.crashReports.unsubmittedCheck.autoSubmit2", false, locked);
pref("browser.tabs.crashReporting.sendReport", false);
pref("default-browser-agent.enabled", false, locked);

// Cuqui ships its own icon. Gecko's icon manager reverts previous custom icons
// when the feature is disabled.
pref("browser.shell.customIcon.enabled", false, locked);

// GPU WebRender, Glassmorphism, HTTP/3, Tab Groups & Split View
// Leave graphics acceleration selection to Gecko and its driver checks.
pref("layout.css.backdrop-filter.enabled", true);
pref("svg.context-properties.content.enabled", true);
pref("network.http.http3.enable", true);
pref("browser.tabs.groups.enabled", true);
pref("browser.tabs.groups.hoverPreview.enabled", true);
pref("browser.tabs.splitView.enabled", true);
pref("browser.tabs.unloadOnLowMemory", true);
// Do not suspend background video decoders or pause playback due to audio focus.
pref("media.suspend-background-video.enabled", false);
pref("media.audioFocus.management", false);
pref("widget.windows.mica", true);
pref("widget.windows.mica.toplevel-backdrop", 0);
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

// Cuqui Appearance and Spaces defaults
pref("cuqui.theme", "midnight-atlas");
pref("cuqui.glass", "crystal");
pref("cuqui.liveGlass", false);
pref("cuqui.pureGlass", false);
pref("cuqui.pureFrost", 35);
pref("cuqui.pureBlur", 14);
pref("cuqui.reactiveGlass", true);
pref("cuqui.glassComponents", true);
pref("cuqui.pureTint", "#101116");
pref("cuqui.shader", "calm-mesh");
pref("cuqui.layout", "compact-top-bar");
pref("cuqui.shaderPaused", false);
pref("cuqui.onboardingCompleted", false);
pref("cuqui.idleSleepMs", 300000);
pref("cuqui.autoUpdates", false);
// Opt in to Gecko's Snapchat Chrome UA intervention through Cuqui Tweaks.
pref("extensions.webcompat.disabled_interventions.1892073", true);
pref("cuqui.spaces", "[]");
pref("cuqui.shortcuts", "[]");

// Cuqui prunes Mozilla promo, support, lab and newsletter settings
pref("browser.preferences.moreFromMozilla", false);
pref("browser.preferences.experimental.hidden", true);
pref("browser.preferences.moreFromMozilla.enabled", false);

// Cuqui Internal Start & Welcome Routes
pref("browser.startup.page", 1);
pref("browser.startup.firstrunSkipsHomepage", false);
// Cuqui has its own welcome flow; do not open Mozilla first-run pages.
pref("startup.homepage_welcome_url", "");
pref("startup.homepage_welcome_url.additional", "");
pref("browser.startup.homepage", "chrome://cuqui/content/webui/index.html?page=start");
pref("browser.newtabpage.enabled", true);
pref("cuqui.showSpaces", true);
pref("browser.startup.homepage_override.mstone", "ignore");
pref("browser.shell.checkDefaultBrowser", false);
pref("trailhead.firstrun.didSeeAboutWelcome", true);

pref("cuqui.tabSnap", true);
pref("cuqui.quickSearch", "{}");
pref("cuqui.behindTheOverlay", false);
pref("cuqui.inertiaScroll", false);
pref("cuqui.inertiaGlide", "medium");
pref("cuqui.themeWebsites", true);
pref("cuqui.lastWhatsNewVersion", "");
pref("general.smoothScroll", true);
