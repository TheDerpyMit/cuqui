#ifndef CUQUI_BROWSER_CUQUI_BROWSER_MAIN_PARTS_H_
#define CUQUI_BROWSER_CUQUI_BROWSER_MAIN_PARTS_H_

#include <cstdint>

namespace cuqui {

// Initializes Cuqui's Rust core subsystems at Chromium browser startup.
class CuquiBrowserMainParts {
 public:
  CuquiBrowserMainParts() = default;
  ~CuquiBrowserMainParts() = default;

  // Queries cuqui-ffi for the active Rust core version and idle tab sleep threshold.
  void PreMainMessageLoopRun();

  uint64_t idle_sleep_ms() const { return idle_sleep_ms_; }

 private:
  uint64_t idle_sleep_ms_ = 0;
};

}  // namespace cuqui

#endif  // CUQUI_BROWSER_CUQUI_BROWSER_MAIN_PARTS_H_
