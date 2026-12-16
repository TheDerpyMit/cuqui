/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

function hasPlayback(root) {
  // Check HTML media including muted/inaudible video and media in shadow trees.
  for (const media of root.querySelectorAll("audio, video")) {
    if (!media.paused && !media.ended) return true;
  }
  for (const element of root.querySelectorAll("*")) {
    if (element.openOrClosedShadowRoot && hasPlayback(element.openOrClosedShadowRoot)) return true;
  }
  return false;
}

export class CuquiMediaChild extends JSWindowActorChild {
  receiveMessage(message) {
    if (message.name !== "CuquiMedia:IsPlaying") return true;
    const doc = this.document;
    return !doc || hasPlayback(doc);
  }
}
