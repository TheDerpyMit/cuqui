#ifndef CUQUI_BROWSER_CUQUI_NETWORK_DELEGATE_H_
#define CUQUI_BROWSER_CUQUI_NETWORK_DELEGATE_H_

#include <string>
#include "cuqui_ffi.h"

namespace cuqui {

// Lightweight URLLoaderThrottle hook that delegates request filtering to cuqui-adblock.
class CuquiNetworkThrottle {
 public:
  // Returns true when the outgoing request should be cancelled before Blink/V8 parsing.
  static bool ShouldBlockRequest(const std::string& url) {
    return cuqui_should_block_url(url.c_str());
  }
};

}  // namespace cuqui

#endif  // CUQUI_BROWSER_CUQUI_NETWORK_DELEGATE_H_
