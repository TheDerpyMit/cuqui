#ifndef CUQUI_FFI_H_
#define CUQUI_FFI_H_

#include <stdbool.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

// Returns true if the URL matches Cuqui's native Rust ad/tracker filter list.
bool cuqui_should_block_url(const char* url);

// Returns the default idle threshold (in milliseconds) before sleeping background tabs.
uint64_t cuqui_default_idle_sleep_ms(void);

// Returns a static null-terminated version string for Cuqui's Rust core.
const char* cuqui_version(void);

#ifdef __cplusplus
}
#endif

#endif  // CUQUI_FFI_H_
