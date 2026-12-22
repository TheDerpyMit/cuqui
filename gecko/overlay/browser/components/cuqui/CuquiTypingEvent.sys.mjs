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
  const path = event.composedPath();
  const target = path.find(node => node?.localName === "input" || node?.localName === "textarea") ??
    path.find(node => node?.nodeType === 1) ?? path[0];
  if (!target) {
    return null;
  }
  const sensitive = target.closest?.("input[type=password], [autocomplete~=current-password], " +
    "[autocomplete~=new-password], [autocomplete~=one-time-code]");
  if (sensitive || target.disabled || target.readOnly) return null;
  const editable = target.ownerDocument?.designMode === "on" || target.isContentEditable || target.localName === "textarea" ||
    (target.localName === "input" && ["text", "search", "url", "email", "tel", "number"].includes(target.type));
  if (!editable) return null;
  pressed.add(event.code);
  return "press";
}

// Quantize physical columns locally. No typed character or key code goes to the parent.
const zones = new Map();
for (const [zone, codes] of [
  [-2, "Backquote Digit1 Digit2 KeyQ KeyW KeyA KeyS KeyZ"],
  [-1, "Digit3 Digit4 KeyE KeyR KeyD KeyF KeyX KeyC"],
  [1, "Digit8 Digit9 KeyI KeyO KeyJ KeyK KeyM Comma"],
  [2, "Digit0 Minus Equal Backspace Delete KeyP BracketLeft BracketRight Backslash KeyL Semicolon Quote Enter Period Slash"],
]) {
  for (const code of codes.split(" ")) zones.set(code, zone);
}

export function soundZone(code) {
  if (typeof code !== "string") return 0;
  return code.startsWith("Numpad") ? 2 : zones.get(code) ?? 0;
}
