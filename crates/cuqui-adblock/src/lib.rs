//! Fast network-layer ad & tracker blocker invoked before Gecko Necko request dispatch.

use std::borrow::Cow;
use std::collections::HashSet;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::RwLock;

const DEFAULT_BLOCKED_HOSTS: &[&str] = &[
    "doubleclick.net",
    "googlesyndication.com",
    "google-analytics.com",
    "googletagmanager.com",
    "adservice.google.com",
    "connect.facebook.net",
    "pixel.facebook.com",
    "analytics.tiktok.com",
    "ads-twitter.com",
    "scorecardresearch.com",
    "quantserve.com",
    "taboola.com",
    "outbrain.com",
    "adnxs.com",
    "adsrvr.org",
    "amazon-adsystem.com",
    "criteo.com",
    "criteo.net",
    "pubmatic.com",
    "rubiconproject.com",
    "openx.net",
    "casalemedia.com",
    "indexexchange.com",
    "smartadserver.com",
    "33across.com",
    "sharethrough.com",
    "triplelift.com",
    "media.net",
    "yieldmo.com",
    "teads.tv",
    "moatads.com",
    "doubleverify.com",
    "adsafeprotected.com",
    "hotjar.com",
    "hotjar.io",
    "fullstory.com",
    "mixpanel.com",
    "segment.io",
    "segment.com",
    "amplitude.com",
    "heapanalytics.com",
    "kissmetrics.com",
    "crazyegg.com",
    "optimizely.com",
    "chartbeat.com",
    "newrelic.com",
    "nr-data.net",
    "bugsnag.com",
    "sentry-cdn.com",
    "demdex.net",
    "omtrdc.net",
    "2o7.net",
    "everesttech.net",
    "bluekai.com",
    "krxd.net",
    "exelator.com",
    "mathtag.com",
    "adroll.com",
    "bing.com/bat",
    "bat.bing.com",
    "clarity.ms",
    "ads.yahoo.com",
    "advertising.com",
    "adform.net",
    "bidswitch.net",
    "revcontent.com",
    "mgid.com",
    "zemanta.com",
    "bounceexchange.com",
    "branch.io",
    "app.link",
    "adjust.com",
    "appsflyer.com",
];

const DEFAULT_BLOCKED_FRAGMENTS: &[&str] = &[
    "/pagead/",
    "/ads/ga-audiences",
    "/gtag/js",
    "/fbevents.js",
    "/adserver/",
    "/prebid",
    "/collect?v=",
];

const INTERNAL_SCHEMES: &[&str] = &[
    "cuqui://",
    "chrome://",
    "about:",
    "resource://",
    "moz-src://",
    "moz-extension://",
    "data:",
    "blob:",
    "file://",
];

/// Zero-allocation exact-or-subdomain matcher (`host == domain` or `host` ends with `.domain`).
/// ASCII case-insensitive so callers never need to lowercase the URL first, with a
/// lowercase fast path so the common case keeps `memcmp`-speed comparisons.
#[inline]
pub fn host_matches(host: &str, domain: &str) -> bool {
    if host.is_empty() || domain.is_empty() {
        return false;
    }
    if host == domain {
        return true;
    }
    if host.len() <= domain.len() {
        return host.eq_ignore_ascii_case(domain);
    }
    let suffix_start = host.len() - domain.len();
    let host = host.as_bytes();
    let domain = domain.as_bytes();
    let dot_before = host[suffix_start - 1] == b'.';
    dot_before
        && (host[suffix_start..] == *domain
            || host[suffix_start..].eq_ignore_ascii_case(domain))
}

/// Checks `host` and each of its parent domains against `set` (`a.b.c` → `b.c` → `c`).
#[inline]
fn host_in_set(host: &str, set: &HashSet<&'static str>) -> bool {
    let mut candidate = host;
    loop {
        if set.contains(candidate) {
            return true;
        }
        match candidate.find('.') {
            Some(dot) => candidate = &candidate[dot + 1..],
            None => return false,
        }
    }
}

/// Borrows `input` unchanged when it is already all-lowercase, otherwise folds it once.
/// URLs are almost always lowercase, so the hot path stays allocation-free while
/// the matching below can keep using `memcmp`-fast exact comparisons.
#[inline]
fn lowercase_if_needed(input: &str) -> Cow<'_, str> {
    if input.bytes().any(|b| b.is_ascii_uppercase()) {
        Cow::Owned(input.to_ascii_lowercase())
    } else {
        Cow::Borrowed(input)
    }
}

fn normalize_host(raw: &str) -> String {
    let trimmed = raw.trim().to_ascii_lowercase();
    let without_scheme = trimmed
        .split_once("://")
        .map(|(_, rest)| rest)
        .unwrap_or(&trimmed);
    let authority = without_scheme.split('/').next().unwrap_or("");
    let host = authority.split(':').next().unwrap_or("");
    host.trim_end_matches('.').to_string()
}

/// Thread-safe network request matcher for pre-DOM ad & tracker filtering.
#[derive(Debug)]
pub struct AdblockEngine {
    blocked_hosts: HashSet<&'static str>,
    blocked_fragments: &'static [&'static str],
    enabled: AtomicBool,
    blocked_counter: AtomicU64,
    custom_blocked_hosts: RwLock<Vec<String>>,
    allowed_sites: RwLock<Vec<String>>,
}

impl Default for AdblockEngine {
    fn default() -> Self {
        Self::new()
    }
}

impl AdblockEngine {
    /// Creates an `AdblockEngine` loaded with Cuqui's built-in tracker & ad host list.
    pub fn new() -> Self {
        Self {
            blocked_hosts: DEFAULT_BLOCKED_HOSTS
                .iter()
                .copied()
                .filter(|domain| !domain.contains('/'))
                .collect(),
            blocked_fragments: DEFAULT_BLOCKED_FRAGMENTS,
            enabled: AtomicBool::new(true),
            blocked_counter: AtomicU64::new(0),
            custom_blocked_hosts: RwLock::new(Vec::new()),
            allowed_sites: RwLock::new(Vec::new()),
        }
    }

    /// Returns whether the global adblock shield is currently enabled.
    pub fn is_enabled(&self) -> bool {
        self.enabled.load(Ordering::Relaxed)
    }

    /// Enables or disables the global adblock shield.
    pub fn set_enabled(&self, enabled: bool) {
        self.enabled.store(enabled, Ordering::Relaxed);
    }

    /// Adds or removes a first-party site hostname from the per-site allowlist.
    pub fn set_site_allowed(&self, site_host: &str, allowed: bool) {
        let normalized = normalize_host(site_host);
        if normalized.is_empty() {
            return;
        }
        let mut guard = self.allowed_sites.write().unwrap_or_else(|e| e.into_inner());
        if allowed {
            if !guard.iter().any(|existing| existing == &normalized) {
                guard.push(normalized);
            }
        } else {
            guard.retain(|existing| existing != &normalized);
        }
    }

    /// Returns whether `site_host` currently bypasses adblocking via the allowlist.
    pub fn is_site_allowed(&self, site_host: &str) -> bool {
        let normalized = normalize_host(site_host);
        if normalized.is_empty() {
            return false;
        }
        let guard = self.allowed_sites.read().unwrap_or_else(|e| e.into_inner());
        guard.iter().any(|allowed| host_matches(&normalized, allowed))
    }

    /// Returns a snapshot of all allowlisted site hostnames.
    pub fn allowed_sites(&self) -> Vec<String> {
        self.allowed_sites
            .read()
            .unwrap_or_else(|e| e.into_inner())
            .clone()
    }

    /// Adds a custom blocked host domain; returns `false` if invalid or already present.
    pub fn add_custom_host(&self, host: &str) -> bool {
        let normalized = normalize_host(host);
        if normalized.is_empty() {
            return false;
        }
        let mut guard = self
            .custom_blocked_hosts
            .write()
            .unwrap_or_else(|e| e.into_inner());
        if guard.iter().any(|existing| existing == &normalized) {
            return false;
        }
        guard.push(normalized);
        true
    }

    /// Removes a custom blocked host domain; returns `true` if it was present.
    pub fn remove_custom_host(&self, host: &str) -> bool {
        let normalized = normalize_host(host);
        if normalized.is_empty() {
            return false;
        }
        let mut guard = self
            .custom_blocked_hosts
            .write()
            .unwrap_or_else(|e| e.into_inner());
        let before = guard.len();
        guard.retain(|existing| existing != &normalized);
        guard.len() != before
    }

    /// Returns a snapshot of the custom blocked host domains.
    pub fn custom_hosts(&self) -> Vec<String> {
        self.custom_blocked_hosts
            .read()
            .unwrap_or_else(|e| e.into_inner())
            .clone()
    }

    /// Resets the blocked request counter to zero.
    pub fn reset_blocked_count(&self) {
        self.blocked_counter.store(0, Ordering::Relaxed);
    }

    /// Evaluates whether a request URL should be blocked without first-party context.
    pub fn should_block(&self, url: &str) -> bool {
        self.should_block_for_site(url, "")
    }

    /// Evaluates whether `url` should be blocked given the `first_party_host`.
    ///
    /// This runs on every network request: lowercase URLs (the common case) are
    /// matched in place with no allocation, and only mixed-case input is folded.
    pub fn should_block_for_site(&self, url: &str, first_party_host: &str) -> bool {
        if !self.is_enabled() {
            return false;
        }

        let url = lowercase_if_needed(url);
        let url = url.as_ref();
        if INTERNAL_SCHEMES.iter().any(|scheme| url.starts_with(scheme)) {
            return false;
        }

        if !first_party_host.trim().is_empty() {
            let site = lowercase_if_needed(first_party_host.trim());
            let site = extract_host(site.as_ref());
            let allowed_guard = self.allowed_sites.read().unwrap_or_else(|e| e.into_inner());
            if allowed_guard.iter().any(|allowed| host_matches(site, allowed)) {
                return false;
            }
        }

        let host = extract_host(url);
        let default_host_hit = host_in_set(host, &self.blocked_hosts);

        let custom_host_hit = if default_host_hit {
            false
        } else {
            let guard = self
                .custom_blocked_hosts
                .read()
                .unwrap_or_else(|e| e.into_inner());
            guard.iter().any(|blocked| host_matches(host, blocked))
        };

        let fragment_hit = if default_host_hit || custom_host_hit {
            false
        } else {
            self.blocked_fragments.iter().any(|frag| url.contains(frag))
        };

        if default_host_hit || custom_host_hit || fragment_hit {
            self.blocked_counter.fetch_add(1, Ordering::Relaxed);
            true
        } else {
            false
        }
    }

    /// Returns the total number of requests blocked by this engine instance.
    pub fn blocked_count(&self) -> u64 {
        self.blocked_counter.load(Ordering::Relaxed)
    }
}

fn extract_host(lower_url: &str) -> &str {
    let without_scheme = lower_url
        .split_once("://")
        .map(|(_, rest)| rest)
        .unwrap_or(lower_url);
    let authority = without_scheme.split('/').next().unwrap_or("");
    let host = authority.split(':').next().unwrap_or("");
    host.trim_end_matches('.')
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn blocks_known_trackers_and_allows_normal_pages() {
        let engine = AdblockEngine::new();
        assert!(engine.should_block("https://www.google-analytics.com/analytics.js"));
        assert!(engine.should_block("https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"));
        assert!(!engine.should_block("cuqui://start"));
        assert!(!engine.should_block("https://example.com/articles/quiet-browser"));
        assert_eq!(engine.blocked_count(), 2);
    }

    #[test]
    fn avoids_suffix_collision_and_allows_internal_gecko_schemes() {
        let engine = AdblockEngine::new();
        assert!(!engine.should_block("https://notdoubleclick.net/app.js"));
        assert!(!engine.should_block("https://my-google-analytics.com.example.org/ok.js"));
        assert!(!engine.should_block("chrome://cuqui/content/webui/index.html?page=start"));
        assert!(!engine.should_block("about:config"));
        assert!(!engine.should_block("resource://gre/modules/ctypes.sys.mjs"));
        assert!(!engine.should_block("moz-src:///browser/components/cuqui/CuquiChrome.sys.mjs"));
        assert!(!engine.should_block("moz-extension://1234/doubleclick.net/popup.js"));
        assert_eq!(engine.blocked_count(), 0);
    }

    #[test]
    fn matches_urls_and_hosts_case_insensitively() {
        let engine = AdblockEngine::new();
        assert!(engine.should_block("HTTPS://WWW.GOOGLE-ANALYTICS.COM/analytics.js"));
        assert!(engine.should_block("https://example.com/GTAG/JS?id=1"));
        assert!(!engine.should_block("HTTPS://EXAMPLE.COM/QUIET"));
        assert!(!engine.should_block("Chrome://cuqui/content/webui/index.html"));

        assert!(host_matches("Sub.Example.COM", "example.com"));
        assert!(host_matches("EXAMPLE.COM", "example.com"));
        assert!(!host_matches("notexample.com", "example.com"));

        // Allowlist matching stays case-insensitive for the first-party host.
        engine.set_site_allowed("news.example.com", true);
        assert!(!engine.should_block_for_site(
            "https://www.google-analytics.com/analytics.js",
            "NEWS.Example.com"
        ));
    }

    #[test]
    fn custom_hosts_can_be_listed_and_removed() {
        let engine = AdblockEngine::new();
        assert!(engine.custom_hosts().is_empty());
        assert!(engine.add_custom_host("https://Tracker.Cuqui.test:8443/pixel.js"));
        assert_eq!(engine.custom_hosts(), vec!["tracker.cuqui.test".to_string()]);
        assert!(engine.remove_custom_host("tracker.cuqui.test"));
        assert!(engine.custom_hosts().is_empty());
        assert!(!engine.remove_custom_host("tracker.cuqui.test"));
    }

    #[test]
    fn supports_site_allowlist_global_toggle_and_custom_hosts() {
        let engine = AdblockEngine::new();
        assert!(engine.add_custom_host("tracker.cuqui.test"));
        assert!(!engine.add_custom_host("tracker.cuqui.test"));
        assert!(engine.should_block_for_site("http://tracker.cuqui.test/pixel.js", "news.example.com"));

        engine.set_site_allowed("news.example.com", true);
        assert!(engine.is_site_allowed("sub.news.example.com"));
        assert!(!engine.should_block_for_site("http://tracker.cuqui.test/pixel.js", "sub.news.example.com"));

        engine.set_site_allowed("news.example.com", false);
        assert!(engine.should_block_for_site("http://tracker.cuqui.test/pixel.js", "news.example.com"));

        engine.set_enabled(false);
        assert!(!engine.should_block("https://doubleclick.net/tag.js"));
        engine.set_enabled(true);
        assert!(engine.should_block("https://doubleclick.net/tag.js"));
    }
}
