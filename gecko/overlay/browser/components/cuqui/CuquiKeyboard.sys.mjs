/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { PrivateBrowsingUtils } from "resource://gre/modules/PrivateBrowsingUtils.sys.mjs";
import { typingPhase, soundZone } from "moz-src:///browser/components/cuqui/CuquiTypingEvent.sys.mjs";

const ENABLED = "cuqui.keyboardSounds.enabled";
const PACK = "cuqui.keyboardSounds.pack";
const SPATIAL = "cuqui.keyboardSounds.spatial";
const VOLUME = "cuqui.keyboardSounds.volume";
const PACKS = { click: "Click", pop: "Pop", "nk-creams": "NK Creams", typewriter: "Typewriter",
  "cherrymx-blue-abs": "Cherry MX Blue · ABS",
  "cherrymx-brown-pbt": "Cherry MX Brown · PBT",
  "cherrymx-red-abs": "Cherry MX Red · ABS",
  "eg-oreo": "EG Oreo",
  "glorious-panda": "Glorious Panda",
  "model-fxt": "Model FXT",
  "eg-crystal-purple": "Everglide Crystal Purple",
  "topre-purple-hybrid-pbt": "Topre Purple Hybrid · PBT",
};
const BASE = "chrome://cuqui/content/webui/keyboard-sounds/";
const states = new WeakMap();
let observing = false;
let registered = false;

function syncActor() {
  const enabled = Services.prefs.getBoolPref(ENABLED, false);
  if (enabled === registered) return;
  if (enabled) {
    ChromeUtils.registerWindowActor("CuquiKeyboard", {
      parent: { esModuleURI: "moz-src:///browser/components/cuqui/CuquiKeyboard.sys.mjs" },
      child: {
        esModuleURI: "moz-src:///browser/components/cuqui/CuquiKeyboardChild.sys.mjs",
        events: { keydown: { capture: true, mozSystemGroup: true },
          keyup: { capture: true, mozSystemGroup: true }, blur: { capture: true } },
      },
      allFrames: true,
      // Only the phase and a three-way position crosses the process boundary.
      safeForUntrustedWebProcess: true,
      matches: ["http://*/*", "https://*/*", "file:///*"],
    });
  } else {
    ChromeUtils.unregisterWindowActor("CuquiKeyboard");
  }
  registered = enabled;
}

function readResource(win, url, responseType) {
  return new Promise((resolve, reject) => {
    const request = new win.XMLHttpRequest();
    request.open("GET", url);
    request.responseType = responseType;
    request.onload = () => request.response ? resolve(request.response) : reject(new Error(url));
    request.onerror = () => reject(new Error(url));
    request.send();
  });
}

async function loadPack(win, context, pack) {
  const folder = BASE + pack + "/";
  const manifest = await readResource(win, folder + "pack.json", "json");
  const decode = paths => Promise.all(paths.map(async path =>
    context.decodeAudioData(await readResource(win, folder + path, "arraybuffer"))));
  const [press, release] = await Promise.all([decode(manifest.press), decode(manifest.release ?? [])]);
  return { press, release, gain: manifest.gain ?? 1 };
}

async function play(win, phase, preview = false, zone = 0) {
  const { enabled, pack, volume } = CuquiKeyboard.settings();
  if ((!enabled && !preview) || volume === 0 || PrivateBrowsingUtils.isWindowPrivate(win)) return;
  const state = states.get(win);
  if (!state) return;
  // Do not queue a burst of keystrokes while audio is being decoded or resumed.
  if (state.preparing && !preview) return;
  let preparation;
  try {
    state.context ??= new win.AudioContext({ latencyHint: "interactive" });
    const context = state.context;
    if (state.pack !== pack) {
      state.pack = pack;
      state.samples = null;
      state.loading = loadPack(win, context, pack);
      state.last = {};
    }
    const loading = state.loading;
    if (!state.samples || context.state !== "running") {
      preparation = Promise.all([loading, context.state === "running" ? null : context.resume()]);
      state.preparing = preparation;
      const [samples] = await preparation;
      if (state.loading !== loading || state.context !== context) return;
      state.samples = samples;
    }
    const current = CuquiKeyboard.settings();
    if (state.loading !== loading || state.context !== context ||
        (!current.enabled && !preview) || current.pack !== pack || state.playing >= 8) return;
    const samples = state.samples;
    const choices = samples[phase];
    if (!choices.length) return;
    let index = Math.floor(Math.random() * choices.length);
    if (choices.length > 1 && index === state.last[phase]) {
      index = (index + 1 + Math.floor(Math.random() * (choices.length - 1))) % choices.length;
    }
    state.last[phase] = index;
    const source = context.createBufferSource();
    const gain = context.createGain();
    gain.gain.value = current.volume / 100 * samples.gain;
    source.buffer = choices[index];
    source.connect(gain);
    if (current.spatial && context.createPanner) {
      // Reuse at most three HRTF nodes per window, including their filter tails.
      state.panners ??= new Map();
      if (!state.panners.has(zone)) {
        const panner = context.createPanner();
        panner.panningModel = "HRTF";
        panner.rolloffFactor = 0;
        panner.positionX.value = zone * 0.8;
        panner.positionY.value = -0.55;
        panner.positionZ.value = -0.7;
        panner.connect(context.destination);
        state.panners.set(zone, panner);
      }
      gain.connect(state.panners.get(zone));
    } else {
      gain.connect(context.destination);
    }
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      state.playing--;
    };
    source.start();
    state.playing++;
  } catch (error) {
    console.warn("Cuqui keyboard sound unavailable", error);
  } finally {
    if (state.preparing === preparation) state.preparing = null;
  }
}

export const CuquiKeyboard = {
  settings() {
    const pack = Services.prefs.getStringPref(PACK, "click");
    return {
      enabled: Services.prefs.getBoolPref(ENABLED, false),
      pack: Object.hasOwn(PACKS, pack) ? pack : "click",
      volume: Math.min(100, Math.max(0, Services.prefs.getIntPref(VOLUME, 25))),
      spatial: Services.prefs.getBoolPref(SPATIAL, false),
      packs: PACKS,
    };
  },

  configure(patch) {
    if (typeof patch?.spatial === "boolean") Services.prefs.setBoolPref(SPATIAL, patch.spatial);
    if (typeof patch?.enabled === "boolean") Services.prefs.setBoolPref(ENABLED, patch.enabled);
    if (typeof patch?.pack === "string" && Object.hasOwn(PACKS, patch.pack)) {
      Services.prefs.setStringPref(PACK, patch.pack);
    }
    if (Number.isInteger(patch?.volume) && patch.volume >= 0 && patch.volume <= 100) {
      Services.prefs.setIntPref(VOLUME, patch.volume);
    }
    return this.settings();
  },

  init(win) {
    if (!observing) {
      observing = true;
      Services.prefs.addObserver(ENABLED, syncActor);
      syncActor();
    }
    const pressed = new Set();
    const onKey = event => {
      // The settings exercise plays its own preview, even with global sounds off.
      if (event.composedPath()[0]?.hasAttribute?.("data-cuqui-sound-test")) return;
      if (!Services.prefs.getBoolPref(ENABLED, false)) {
        pressed.clear();
        return;
      }
      const phase = typingPhase(event, pressed);
      if (phase) void play(win, phase, false, soundZone(event.code));
    };
    const onBlur = () => pressed.clear();
    win.addEventListener("keydown", onKey, true);
    win.addEventListener("keyup", onKey, true);
    win.addEventListener("blur", onBlur, true);
    states.set(win, { playing: 0, cleanup() {
      win.removeEventListener("keydown", onKey, true);
      win.removeEventListener("keyup", onKey, true);
      win.removeEventListener("blur", onBlur, true);
    } });
  },

  uninit(win) {
    const state = states.get(win);
    if (!state) return;
    state.cleanup();
    const context = state.context;
    state.context = null;
    context?.close().catch(() => {});
    states.delete(win);
  },

  async preview(win, code) {
    const zone = soundZone(code);
    await play(win, "press", true, zone);
    await play(win, "release", true, zone);
  },
};

export class CuquiKeyboardParent extends JSWindowActorParent {
  receiveMessage(message) {
    const { phase, zone } = message.data ?? {};
    if (message.name !== "CuquiKeyboard:Sound" || !["press", "release"].includes(phase) || ![-1, 0, 1].includes(zone)) return;
    const browser = this.browsingContext.top.embedderElement;
    const win = browser?.documentGlobal || browser?.ownerDocument?.defaultView;
    if (win && win.gBrowser?.selectedBrowser === browser && Services.focus.activeWindow === win) {
      void play(win, phase, false, zone);
    }
  }
}
