/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. https://mozilla.org/MPL/2.0/ */

const PLAYER = "https://open.spotify.com";
const DISPLAY = [
  "#leaderboard-ad-element", "#view-billboard-ad",
  '[data-testid="ad-slot-container"]', '[data-testid="home-ad-card"]',
  '[data-testid="home-ads-container"]', '[data-testid="hpto-banner"]',
  '[data-testid="ad-companion-card"]',
].join(",");
const PLAYING = [
  '[data-testid="now-playing-widget"][aria-label="Advertisement" i]',
  '[data-testid="now-playing-widget"] [data-context-item-type="ad"]',
  '[data-testid="now-playing-bar"] [data-testid="ad-countdown-timer"]',
].join(",");
const SHEET = "data:text/css;charset=utf-8," + encodeURIComponent(DISPLAY + "{display:none!important}");

export function playerOnly(doc, context) {
  if (!context || context.parent || doc?.nodePrincipal?.originNoSuffix !== PLAYER) return false;
  const url = new URL(doc.documentURI);
  return url.origin === PLAYER && !/^\/(?:intl-[^/]+\/)?embed(?:[-/]|$)/i.test(url.pathname);
}

export class CuquiSpotifyChild extends JSWindowActorChild {
  muted = new Set();
  handleEvent(event) {
    if (!event.isTrusted) return;
    if (event.type === "pagehide") {
      this.visible = false;
      this.stop();
    } else if (event.type === "pageshow" && playerOnly(this.document, this.browsingContext)) {
      this.visible = true;
      this.sendAsyncMessage("CuquiSpotify:Read");
    }
  }
  receiveMessage({name, data}) {
    if (name !== "CuquiSpotify:State") return;
    this.stop();
    if (!this.visible || data !== true || !playerOnly(this.document, this.browsingContext)) return;
    const win = this.contentWindow;
    this.utils = win.windowUtils;
    this.utils.loadSheetUsingURIString(SHEET, this.utils.USER_SHEET);
    this.observer = new win.MutationObserver(() => this.scan());
    this.observer.observe(this.document, {subtree:true, childList:true, attributes:true,
      attributeFilter:["aria-label","data-context-item-type","data-testid"]});
    this.document.addEventListener("playing", this.scan, true);
    this.scan();
  }
  scan = () => {
    const doc = this.document;
    if (!this.observer) return;
    if (!playerOnly(doc, this.browsingContext)) return this.stop();
    if (!doc.querySelector(PLAYING)) return this.restore();
    for (const el of doc.querySelectorAll("audio,video")) {
      if (!el.muted && !el.paused) {
        el.muted = true;
        this.muted.add(el);
      }
    }
  };
  restore() {
    for (const el of this.muted) {
      try { el.muted = false; } catch {}
    }
    this.muted.clear();
  }
  stop() {
    this.observer?.disconnect();
    this.observer = null;
    this.restore();
    if (this.utils) {
      try { this.document?.removeEventListener("playing", this.scan, true); } catch {}
      try { this.utils.removeSheetUsingURIString(SHEET, this.utils.USER_SHEET); } catch {}
      this.utils = null;
    }
  }
  didDestroy() { this.stop(); }
}
