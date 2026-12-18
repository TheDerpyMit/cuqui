//! Dependency-free benchmark for the request-filter hot path.
//!
//! Run with `cargo bench -p cuqui-adblock`. Prints the best ns/request over
//! a mixed corpus of matching and non-matching URLs. The engine is consulted
//! for every network request in the browser, so regressions here are costly.

use std::hint::black_box;
use std::time::Instant;

use cuqui_adblock::AdblockEngine;

const URLS: &[&str] = &[
    "https://paper.design/editor",
    "https://github.com/TheDerpyMit/cuqui/releases",
    "https://cdn.example.com/assets/app.4f2a1c.js",
    "https://fonts.gstatic.com/s/inter/v13/font.woff2",
    "https://api.example.org/v1/session?user=42",
    "https://www.google-analytics.com/analytics.js",
    "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js",
    "https://cdn.example.net/img/hero.webp",
    "HTTPS://EXAMPLE.COM/Mixed-Case-Path",
    "http://127.0.0.1:8888/gtag/js?id=G-TEST",
];

const FIRST_PARTY: &str = "news.example.com";
const ROUNDS: u32 = 3;
const ITERS: u32 = 2_000_000;

fn main() {
    let engine = AdblockEngine::new();

    // Warm up caches and branch predictors.
    for _ in 0..100_000 {
        for url in URLS {
            black_box(engine.should_block_for_site(black_box(url), FIRST_PARTY));
        }
    }

    let mut best = f64::MAX;
    for _ in 0..ROUNDS {
        let start = Instant::now();
        for _ in 0..ITERS {
            for url in URLS {
                black_box(engine.should_block_for_site(black_box(url), FIRST_PARTY));
            }
        }
        let per_call = start.elapsed().as_nanos() as f64 / (ITERS as f64 * URLS.len() as f64);
        best = best.min(per_call);
    }

    println!("cuqui-adblock should_block_for_site: {best:.2} ns/request (best of {ROUNDS})");
}
