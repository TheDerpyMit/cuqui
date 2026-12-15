/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

export function typingPhase(event, pressed) {
  if (!event.isTrusted) return null;
  const release = event.type === "keyup" && pressed.delete(event.code);
  if (event.repeat || event.isComposing ||
      event.ctrlKey || event.altKey || event.metaKey) {
    return null;
  }
  if (event.key.length !== 1 && !["Enter", "Backspace", "Delete"].includes(event.key)) {
    return null;
  }
  if (event.type === "keyup") {
    return release ? "release" : null;
  }
  const target = event.composedPath()[0];
  if (!target || target.ownerDocument?.designMode === "on") {
    return null;
  }
  const sensitive = target.closest?.("input[type=password], [autocomplete~=current-password], " +
    "[autocomplete~=new-password], [autocomplete~=one-time-code]");
  if (sensitive || target.disabled || target.readOnly) return null;
  const editable = target.isContentEditable || target.localName === "textarea" ||
    (target.localName === "input" && ["text", "search", "url", "email", "tel", "number"].includes(target.type));
  if (!editable) return null;
  pressed.add(event.code);
  return "press";
}
