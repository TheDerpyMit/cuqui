//! C-ABI FFI bridge compiled as a staticlib/cdylib for Gecko js-ctypes & native Rust linking.

use std::ffi::{c_char, CStr, CString};
use std::sync::{Mutex, OnceLock};

use cuqui_adblock::AdblockEngine;
use cuqui_core::json::{serialize_runtime_snapshot, serialize_string_list, serialize_u64_list};
use cuqui_core::spaces::{SpaceId, SpaceManager, DEFAULT_IDLE_SLEEP_MS};
use cuqui_core::theme::{AppearanceState, ChromeLayout, GlassDensity, ShaderMood, ThemeId};

static ADBLOCK: OnceLock<AdblockEngine> = OnceLock::new();
static VERSION_CSTR: &[u8] = b"cuqui-core 0.1.0\0";

fn adblock() -> &'static AdblockEngine {
    ADBLOCK.get_or_init(AdblockEngine::new)
}

unsafe fn cstr_to_opt_str<'a>(ptr: *const c_char) -> Option<&'a str> {
    if ptr.is_null() {
        return None;
    }
    CStr::from_ptr(ptr).to_str().ok()
}

fn into_raw_c_string(text: String) -> *mut c_char {
    let clean = if text.contains('\0') {
        text.replace('\0', "")
    } else {
        text
    };
    CString::new(clean)
        .expect("NUL bytes already stripped")
        .into_raw()
}

struct RuntimeInner {
    spaces: SpaceManager,
    appearance: AppearanceState,
}

/// Opaque runtime handle managing Spaces, tabs, idle sleeping, and appearance state.
pub struct CuquiRuntime {
    inner: Mutex<RuntimeInner>,
}

/// Returns `true` if `url` should be blocked prior to Gecko network dispatch.
///
/// # Safety
/// `url` must either be null or point to a valid null-terminated UTF-8 string.
#[no_mangle]
pub unsafe extern "C" fn cuqui_should_block_url(url: *const c_char) -> bool {
    let Some(url_str) = cstr_to_opt_str(url) else {
        return false;
    };
    adblock().should_block(url_str)
}

/// Returns `true` if `url` should be blocked given the `first_party_host` context.
///
/// # Safety
/// `url` and `first_party_host` must either be null or valid null-terminated UTF-8 strings.
#[no_mangle]
pub unsafe extern "C" fn cuqui_should_block_request(
    url: *const c_char,
    first_party_host: *const c_char,
) -> bool {
    let Some(url_str) = cstr_to_opt_str(url) else {
        return false;
    };
    let host_str = cstr_to_opt_str(first_party_host).unwrap_or("");
    adblock().should_block_for_site(url_str, host_str)
}

/// Returns the total number of requests blocked by Cuqui's native Rust adblocker.
#[no_mangle]
pub extern "C" fn cuqui_adblock_blocked_count() -> u64 {
    adblock().blocked_count()
}

/// Enables or disables Cuqui's global adblock shield.
#[no_mangle]
pub extern "C" fn cuqui_adblock_set_enabled(enabled: bool) {
    adblock().set_enabled(enabled);
}

/// Returns whether Cuqui's global adblock shield is currently enabled.
#[no_mangle]
pub extern "C" fn cuqui_adblock_is_enabled() -> bool {
    adblock().is_enabled()
}

/// Adds or removes `host` from the per-site adblock allowlist.
///
/// # Safety
/// `host` must either be null or point to a valid null-terminated UTF-8 string.
#[no_mangle]
pub unsafe extern "C" fn cuqui_adblock_set_site_allowed(host: *const c_char, allowed: bool) {
    if let Some(host_str) = cstr_to_opt_str(host) {
        adblock().set_site_allowed(host_str, allowed);
    }
}

/// Returns whether `host` is currently on the per-site adblock allowlist.
///
/// # Safety
/// `host` must either be null or point to a valid null-terminated UTF-8 string.
#[no_mangle]
pub unsafe extern "C" fn cuqui_adblock_is_site_allowed(host: *const c_char) -> bool {
    let Some(host_str) = cstr_to_opt_str(host) else {
        return false;
    };
    adblock().is_site_allowed(host_str)
}

/// Adds a custom blocked host domain to the native Rust adblocker.
///
/// # Safety
/// `host` must either be null or point to a valid null-terminated UTF-8 string.
#[no_mangle]
pub unsafe extern "C" fn cuqui_adblock_add_custom_host(host: *const c_char) -> bool {
    let Some(host_str) = cstr_to_opt_str(host) else {
        return false;
    };
    adblock().add_custom_host(host_str)
}

/// Removes a custom blocked host domain; returns whether it was present.
///
/// # Safety
/// `host` must either be null or point to a valid null-terminated UTF-8 string.
#[no_mangle]
pub unsafe extern "C" fn cuqui_adblock_remove_custom_host(host: *const c_char) -> bool {
    let Some(host_str) = cstr_to_opt_str(host) else {
        return false;
    };
    adblock().remove_custom_host(host_str)
}

/// Returns the per-site allowlist as a newly allocated JSON array string.
/// Free it with `cuqui_string_free`.
#[no_mangle]
pub extern "C" fn cuqui_adblock_allowed_sites_json() -> *mut c_char {
    into_raw_c_string(serialize_string_list(&adblock().allowed_sites()))
}

/// Returns the custom blocked host domains as a newly allocated JSON array string.
/// Free it with `cuqui_string_free`.
#[no_mangle]
pub extern "C" fn cuqui_adblock_custom_hosts_json() -> *mut c_char {
    into_raw_c_string(serialize_string_list(&adblock().custom_hosts()))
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

/// Allocates a new `CuquiRuntime` initialized with default Spaces, tabs, and appearance state.
#[no_mangle]
pub extern "C" fn cuqui_runtime_create(now_ms: u64) -> *mut CuquiRuntime {
    let runtime = CuquiRuntime {
        inner: Mutex::new(RuntimeInner {
            spaces: SpaceManager::new_default(now_ms),
            appearance: AppearanceState::default(),
        }),
    };
    Box::into_raw(Box::new(runtime))
}

/// Destroys a `CuquiRuntime` previously allocated by `cuqui_runtime_create`.
///
/// # Safety
/// `rt` must either be null or a valid pointer returned by `cuqui_runtime_create` that has not yet been freed.
#[no_mangle]
pub unsafe extern "C" fn cuqui_runtime_destroy(rt: *mut CuquiRuntime) {
    if !rt.is_null() {
        drop(Box::from_raw(rt));
    }
}

/// Switches the active Space (`0` = Personal, `1` = Studio, `2` = Roam).
///
/// # Safety
/// `rt` must either be null or a valid `CuquiRuntime` pointer.
#[no_mangle]
pub unsafe extern "C" fn cuqui_runtime_switch_space(
    rt: *mut CuquiRuntime,
    space_id: u8,
    now_ms: u64,
) {
    let (Some(rt_ref), Some(space)) = (rt.as_ref(), SpaceId::from_u8(space_id)) else {
        return;
    };
    let mut inner = rt_ref.inner.lock().unwrap_or_else(|e| e.into_inner());
    inner.spaces.switch_space(space, now_ms);
}

/// Opens a new tab in the active Space, focuses it, and returns its tab ID (or `0` on error).
///
/// # Safety
/// `rt`, `title`, and `url` must either be null or valid pointers.
#[no_mangle]
pub unsafe extern "C" fn cuqui_runtime_open_tab(
    rt: *mut CuquiRuntime,
    title: *const c_char,
    url: *const c_char,
    now_ms: u64,
) -> u64 {
    let Some(rt_ref) = rt.as_ref() else {
        return 0;
    };
    let title_str = cstr_to_opt_str(title).unwrap_or("New Tab");
    let url_str = cstr_to_opt_str(url).unwrap_or("cuqui://start");
    let mut inner = rt_ref.inner.lock().unwrap_or_else(|e| e.into_inner());
    inner.spaces.open_tab(title_str, url_str, now_ms)
}

/// Closes `tab_id` and returns the newly active tab ID (or `0` if `rt` is null).
///
/// # Safety
/// `rt` must either be null or a valid `CuquiRuntime` pointer.
#[no_mangle]
pub unsafe extern "C" fn cuqui_runtime_close_tab(
    rt: *mut CuquiRuntime,
    tab_id: u64,
    now_ms: u64,
) -> u64 {
    let Some(rt_ref) = rt.as_ref() else {
        return 0;
    };
    let mut inner = rt_ref.inner.lock().unwrap_or_else(|e| e.into_inner());
    inner.spaces.close_tab(tab_id, now_ms)
}

/// Activates `tab_id` (waking it if sleeping) and returns `true` if found.
///
/// # Safety
/// `rt` must either be null or a valid `CuquiRuntime` pointer.
#[no_mangle]
pub unsafe extern "C" fn cuqui_runtime_activate_tab(
    rt: *mut CuquiRuntime,
    tab_id: u64,
    now_ms: u64,
) -> bool {
    let Some(rt_ref) = rt.as_ref() else {
        return false;
    };
    let mut inner = rt_ref.inner.lock().unwrap_or_else(|e| e.into_inner());
    inner.spaces.activate_tab(tab_id, now_ms)
}

/// Updates non-null metadata fields (`title`, `url`, `favicon`) on `tab_id`.
///
/// # Safety
/// `rt` and any non-null string pointers must be valid.
#[no_mangle]
pub unsafe extern "C" fn cuqui_runtime_update_tab(
    rt: *mut CuquiRuntime,
    tab_id: u64,
    title: *const c_char,
    url: *const c_char,
    favicon: *const c_char,
    now_ms: u64,
) -> bool {
    let Some(rt_ref) = rt.as_ref() else {
        return false;
    };
    let title_opt = cstr_to_opt_str(title);
    let url_opt = cstr_to_opt_str(url);
    let favicon_opt = cstr_to_opt_str(favicon);
    let mut inner = rt_ref.inner.lock().unwrap_or_else(|e| e.into_inner());
    inner
        .spaces
        .update_tab(tab_id, title_opt, url_opt, favicon_opt, now_ms)
}

/// Toggles the `pinned` flag on `tab_id` and returns the new pinned state.
///
/// # Safety
/// `rt` must either be null or a valid `CuquiRuntime` pointer.
#[no_mangle]
pub unsafe extern "C" fn cuqui_runtime_toggle_pin_tab(rt: *mut CuquiRuntime, tab_id: u64) -> bool {
    let Some(rt_ref) = rt.as_ref() else {
        return false;
    };
    let mut inner = rt_ref.inner.lock().unwrap_or_else(|e| e.into_inner());
    inner.spaces.toggle_pin_tab(tab_id)
}

/// Marks idle background tabs as sleeping and returns a newly allocated JSON array of slept IDs.
/// Free the returned string with `cuqui_string_free`.
///
/// # Safety
/// `rt` must either be null or a valid `CuquiRuntime` pointer.
#[no_mangle]
pub unsafe extern "C" fn cuqui_runtime_sleep_idle_tabs(
    rt: *mut CuquiRuntime,
    now_ms: u64,
    threshold_ms: u64,
) -> *mut c_char {
    let Some(rt_ref) = rt.as_ref() else {
        return into_raw_c_string("[]".to_string());
    };
    let mut inner = rt_ref.inner.lock().unwrap_or_else(|e| e.into_inner());
    let ids = inner
        .spaces
        .sleep_idle_tabs_returning_ids(now_ms, threshold_ms);
    into_raw_c_string(serialize_u64_list(&ids))
}

/// Immediately puts all background unpinned tabs to sleep and returns a newly allocated JSON array of slept IDs.
/// Free the returned string with `cuqui_string_free`.
///
/// # Safety
/// `rt` must either be null or a valid `CuquiRuntime` pointer.
#[no_mangle]
pub unsafe extern "C" fn cuqui_runtime_sleep_background_now(rt: *mut CuquiRuntime) -> *mut c_char {
    let Some(rt_ref) = rt.as_ref() else {
        return into_raw_c_string("[]".to_string());
    };
    let mut inner = rt_ref.inner.lock().unwrap_or_else(|e| e.into_inner());
    let ids = inner.spaces.sleep_background_tabs_now();
    into_raw_c_string(serialize_u64_list(&ids))
}

/// Updates appearance preferences on `rt`. Null strings preserve the existing field value.
///
/// # Safety
/// `rt` and any non-null string pointers must be valid.
#[no_mangle]
pub unsafe extern "C" fn cuqui_runtime_set_appearance(
    rt: *mut CuquiRuntime,
    theme: *const c_char,
    glass: *const c_char,
    shader: *const c_char,
    layout: *const c_char,
    shader_paused: bool,
    onboarding_completed: bool,
) {
    let Some(rt_ref) = rt.as_ref() else {
        return;
    };
    let mut inner = rt_ref.inner.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(t) = cstr_to_opt_str(theme).and_then(ThemeId::from_data_attr) {
        inner.appearance.theme = t;
    }
    if let Some(g) = cstr_to_opt_str(glass).and_then(GlassDensity::from_data_attr) {
        inner.appearance.glass = g;
    }
    if let Some(s) = cstr_to_opt_str(shader).and_then(ShaderMood::from_data_attr) {
        inner.appearance.shader = s;
    }
    if let Some(l) = cstr_to_opt_str(layout).and_then(ChromeLayout::from_data_attr) {
        inner.appearance.layout = l;
    }
    inner.appearance.shader_paused = shader_paused;
    inner.appearance.onboarding_completed = onboarding_completed;
}

/// Serializes the full `CuquiRuntime` + adblock snapshot as a newly allocated JSON string.
/// Free the returned string with `cuqui_string_free`.
///
/// # Safety
/// `rt` must either be null or a valid `CuquiRuntime` pointer.
#[no_mangle]
pub unsafe extern "C" fn cuqui_runtime_snapshot_json(rt: *mut CuquiRuntime) -> *mut c_char {
    let Some(rt_ref) = rt.as_ref() else {
        return into_raw_c_string("{}".to_string());
    };
    let inner = rt_ref.inner.lock().unwrap_or_else(|e| e.into_inner());
    let engine = adblock();
    let json = serialize_runtime_snapshot(
        &inner.spaces,
        &inner.appearance,
        engine.is_enabled(),
        engine.blocked_count(),
        &engine.allowed_sites(),
    );
    into_raw_c_string(json)
}

/// Frees a heap-allocated C string returned by `cuqui_runtime_*` functions.
///
/// # Safety
/// `ptr` must either be null or a pointer previously returned by this library and not yet freed.
#[no_mangle]
pub unsafe extern "C" fn cuqui_string_free(ptr: *mut c_char) {
    if !ptr.is_null() {
        drop(CString::from_raw(ptr));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::ffi::CString;

    static FFI_TEST_LOCK: Mutex<()> = Mutex::new(());

    #[test]
    fn ffi_handles_null_and_filters_urls() {
        let _guard = FFI_TEST_LOCK.lock().unwrap();
        unsafe {
            cuqui_adblock_set_enabled(true);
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

    #[test]
    fn ffi_runtime_and_adblock_lifecycle() {
        let _guard = FFI_TEST_LOCK.lock().unwrap();
        unsafe {
            cuqui_adblock_set_enabled(true);

            let custom = CString::new("tracker.cuqui.test").unwrap();
            cuqui_adblock_add_custom_host(custom.as_ptr());

            let tracker_url = CString::new("http://tracker.cuqui.test/pixel.js").unwrap();
            let site_host = CString::new("example.com").unwrap();
            let before_count = cuqui_adblock_blocked_count();
            assert!(cuqui_should_block_request(tracker_url.as_ptr(), site_host.as_ptr()));
            assert!(cuqui_adblock_blocked_count() >= before_count + 1);

            cuqui_adblock_set_site_allowed(site_host.as_ptr(), true);
            assert!(cuqui_adblock_is_site_allowed(site_host.as_ptr()));
            assert!(!cuqui_should_block_request(tracker_url.as_ptr(), site_host.as_ptr()));
            cuqui_adblock_set_site_allowed(site_host.as_ptr(), false);

            let rt = cuqui_runtime_create(1_000);
            assert!(!rt.is_null());

            cuqui_runtime_switch_space(rt, 1, 2_000);
            let title = CString::new("Firefox Add-ons").unwrap();
            let url = CString::new("https://addons.mozilla.org").unwrap();
            let new_tab_id = cuqui_runtime_open_tab(rt, title.as_ptr(), url.as_ptr(), 3_000);
            assert!(new_tab_id >= 4);

            let theme = CString::new("hearth-espresso").unwrap();
            let layout = CString::new("vertical-sidebar").unwrap();
            cuqui_runtime_set_appearance(
                rt,
                theme.as_ptr(),
                std::ptr::null(),
                std::ptr::null(),
                layout.as_ptr(),
                true,
                true,
            );

            let slept_ptr = cuqui_runtime_sleep_background_now(rt);
            let slept_str = CStr::from_ptr(slept_ptr).to_str().unwrap().to_owned();
            cuqui_string_free(slept_ptr);
            assert!(slept_str.contains('1') && slept_str.contains('2') && slept_str.contains('3'));

            let snap_ptr = cuqui_runtime_snapshot_json(rt);
            let snap_str = CStr::from_ptr(snap_ptr).to_str().unwrap().to_owned();
            cuqui_string_free(snap_ptr);
            assert!(snap_str.contains("\"activeSpace\":\"studio\""));
            assert!(snap_str.contains("\"theme\":\"hearth-espresso\""));
            assert!(snap_str.contains("\"layout\":\"vertical-sidebar\""));
            assert!(snap_str.contains("\"onboardingCompleted\":true"));

            cuqui_runtime_destroy(rt);
            cuqui_runtime_destroy(std::ptr::null_mut());
            cuqui_string_free(std::ptr::null_mut());
        }
    }

    #[test]
    fn ffi_adblock_lists_round_trip_as_json() {
        let _guard = FFI_TEST_LOCK.lock().unwrap();
        unsafe {
            let custom = CString::new("json-round-trip.cuqui.test").unwrap();
            assert!(cuqui_adblock_add_custom_host(custom.as_ptr()));
            let ptr = cuqui_adblock_custom_hosts_json();
            let json = CStr::from_ptr(ptr).to_str().unwrap().to_owned();
            cuqui_string_free(ptr);
            assert!(json.contains("json-round-trip.cuqui.test"));
            assert!(cuqui_adblock_remove_custom_host(custom.as_ptr()));
            assert!(!cuqui_adblock_remove_custom_host(custom.as_ptr()));
            let ptr = cuqui_adblock_custom_hosts_json();
            let json = CStr::from_ptr(ptr).to_str().unwrap().to_owned();
            cuqui_string_free(ptr);
            assert!(!json.contains("json-round-trip.cuqui.test"));

            let site = CString::new("json-list.example.com").unwrap();
            cuqui_adblock_set_site_allowed(site.as_ptr(), true);
            let ptr = cuqui_adblock_allowed_sites_json();
            let json = CStr::from_ptr(ptr).to_str().unwrap().to_owned();
            cuqui_string_free(ptr);
            assert!(json.contains("json-list.example.com"));
            cuqui_adblock_set_site_allowed(site.as_ptr(), false);
        }
    }
}
