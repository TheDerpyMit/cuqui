#include "cuqui_browser_main_parts.h"

#include "cuqui_ffi.h"

namespace cuqui {

void CuquiBrowserMainParts::PreMainMessageLoopRun() {
  (void)cuqui_version();
  idle_sleep_ms_ = cuqui_default_idle_sleep_ms();
}

}  // namespace cuqui
