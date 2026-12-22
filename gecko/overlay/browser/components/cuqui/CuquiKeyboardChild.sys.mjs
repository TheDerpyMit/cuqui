/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { typingPhase, soundZone } from "moz-src:///browser/components/cuqui/CuquiTypingEvent.sys.mjs";

export class CuquiKeyboardChild extends JSWindowActorChild {
  #pressed = new Set();

  handleEvent(event) {
    if (event.type === "blur") {
      this.#pressed.clear();
      return;
    }
    if (this.contentWindow?.document.nodePrincipal.originAttributes.privateBrowsingId) return;
    const phase = typingPhase(event, this.#pressed);
    if (phase) this.sendAsyncMessage("CuquiKeyboard:Sound", { phase, zone: soundZone(event.code) });
  }
}
