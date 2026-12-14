#ifndef CUQUI_FFI_H_
#define CUQUI_FFI_H_

#include <stdbool.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef struct CuquiRuntime CuquiRuntime;

// Adblock & tracker filtering
bool cuqui_should_block_url(const char* url);
bool cuqui_should_block_request(const char* url, const char* first_party_host);
uint64_t cuqui_adblock_blocked_count(void);
void cuqui_adblock_set_enabled(bool enabled);
bool cuqui_adblock_is_enabled(void);
void cuqui_adblock_set_site_allowed(const char* host, bool allowed);
bool cuqui_adblock_is_site_allowed(const char* host);
bool cuqui_adblock_add_custom_host(const char* host);

// Core defaults & version
uint64_t cuqui_default_idle_sleep_ms(void);
const char* cuqui_version(void);

// Runtime state & Space/tab management
CuquiRuntime* cuqui_runtime_create(uint64_t now_ms);
void cuqui_runtime_destroy(CuquiRuntime* rt);
void cuqui_runtime_switch_space(CuquiRuntime* rt, uint8_t space_id, uint64_t now_ms);
uint64_t cuqui_runtime_open_tab(CuquiRuntime* rt, const char* title, const char* url, uint64_t now_ms);
uint64_t cuqui_runtime_close_tab(CuquiRuntime* rt, uint64_t tab_id, uint64_t now_ms);
bool cuqui_runtime_activate_tab(CuquiRuntime* rt, uint64_t tab_id, uint64_t now_ms);
bool cuqui_runtime_update_tab(
    CuquiRuntime* rt,
    uint64_t tab_id,
    const char* title,
    const char* url,
    const char* favicon,
    uint64_t now_ms);
bool cuqui_runtime_toggle_pin_tab(CuquiRuntime* rt, uint64_t tab_id);
char* cuqui_runtime_sleep_idle_tabs(CuquiRuntime* rt, uint64_t now_ms, uint64_t threshold_ms);
char* cuqui_runtime_sleep_background_now(CuquiRuntime* rt);
void cuqui_runtime_set_appearance(
    CuquiRuntime* rt,
    const char* theme,
    const char* glass,
    const char* shader,
    const char* layout,
    bool shader_paused,
    bool onboarding_completed);
char* cuqui_runtime_snapshot_json(CuquiRuntime* rt);
void cuqui_string_free(char* ptr);

#ifdef __cplusplus
}
#endif

#endif  // CUQUI_FFI_H_
