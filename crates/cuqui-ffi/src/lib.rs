//! C-ABI FFI bridge compiled as a staticlib for Chromium's C++ browser & network layers.

use std::ffi::{c_char, CStr};
use std::sync::OnceLock;

use cuqui_adblock::AdblockEngine;
use cuqui_core::spaces::DEFAULT_IDLE_SLEEP_MS;

static ADBLOCK: OnceLock<AdblockEngine> = OnceLock::new();
static VERSION_CSTR: &[u8] = b"cuqui-core 0.1.0\0";

fn adblock() -> &'static AdblockEngine {
    ADBLOCK.get_or_init(AdblockEngine::new)
}

/// Returns `true` if `url` should be blocked prior to Blink/V8 request dispatch.
///
/// # Safety
/// `url` must either be null or point to a valid null-terminated UTF-8 string.
#[no_mangle]
pub unsafe extern "C" fn cuqui_should_block_url(url: *const c_char) -> bool {
    if url.is_null() {
        return false;
    }
    let Ok(url_str) = CStr::from_ptr(url).to_str() else {
        return false;
    };
    adblock().should_block(url_str)
}

/// Returns Cuqui's default idle threshold (in milliseconds) before sleeping background tabs.
#[no_mangle]
pub extern "C" fn cuqui_default_idle_sleep_ms() -> u64 {
    DEFAULT_IDLE_SLEEP_MS
}

/// Returns a static null-terminated version string for Cuqui's Rust core.
#[no_mangle]
pub extern "C" fn cuqui_version() -> *const c_char {
    VERSION_CSTR.as_ptr().cast::<c_char>()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::ffi::CString;

    #[test]
    fn ffi_handles_null_and_filters_urls() {
        unsafe {
            assert!(!cuqui_should_block_url(std::ptr::null()));

            let ad = CString::new("https://securepubads.g.doubleclick.net/tag/js/gpt.js").unwrap();
            assert!(cuqui_should_block_url(ad.as_ptr()));

            let ok = CString::new("https://paper.design").unwrap();
            assert!(!cuqui_should_block_url(ok.as_ptr()));

            let ver = CStr::from_ptr(cuqui_version()).to_str().unwrap();
            assert!(ver.starts_with("cuqui-core"));
        }
        assert_eq!(cuqui_default_idle_sleep_ms(), DEFAULT_IDLE_SLEEP_MS);
    }
}
