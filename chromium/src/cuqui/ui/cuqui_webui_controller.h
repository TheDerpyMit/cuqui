#ifndef CUQUI_UI_CUQUI_WEBUI_CONTROLLER_H_
#define CUQUI_UI_CUQUI_WEBUI_CONTROLLER_H_

#include <array>

namespace cuqui {

// Internal cuqui:// WebUI hosts served from the bundled webui/dist/ assets.
inline constexpr const char* kCuquiScheme = "cuqui";
inline constexpr std::array<const char*, 4> kCuquiWebUIHosts = {
    "welcome",
    "start",
    "theme",
    "reading",
};

}  // namespace cuqui

#endif  // CUQUI_UI_CUQUI_WEBUI_CONTROLLER_H_
