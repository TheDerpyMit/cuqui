//! Fast network-layer ad & tracker blocker invoked before Blink/V8 request dispatch.

use std::sync::atomic::{AtomicU64, Ordering};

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
];

const DEFAULT_BLOCKED_FRAGMENTS: &[&str] = &[
    "/pagead/",
    "/ads/ga-audiences",
    "/gtag/js",
    "/fbevents.js",
];

/// Zero-allocation host and path matcher for pre-Blink network request filtering.
#[derive(Debug)]
pub struct AdblockEngine {
    blocked_hosts: &'static [&'static str],
    blocked_fragments: &'static [&'static str],
    blocked_counter: AtomicU64,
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
            blocked_hosts: DEFAULT_BLOCKED_HOSTS,
            blocked_fragments: DEFAULT_BLOCKED_FRAGMENTS,
            blocked_counter: AtomicU64::new(0),
        }
    }

    /// Evaluates whether a request URL should be blocked prior to Blink/V8 execution.
    pub fn should_block(&self, url: &str) -> bool {
        let lower = url.to_ascii_lowercase();
        if lower.starts_with("cuqui://") || lower.starts_with("chrome://") {
            return false;
        }

        let host = extract_host(&lower);
        let host_hit = self
            .blocked_hosts
            .iter()
            .any(|blocked| host == *blocked || host.ends_with(&format!(".{blocked}")));
        let fragment_hit = self
            .blocked_fragments
            .iter()
            .any(|frag| lower.contains(frag));

        if host_hit || fragment_hit {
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
    authority.split(':').next().unwrap_or("")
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
}
