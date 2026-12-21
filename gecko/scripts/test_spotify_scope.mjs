import test from "node:test";
import assert from "node:assert/strict";
globalThis.JSWindowActorChild = class {};
globalThis.JSWindowActorParent = class {};
const root = "../overlay/browser/components/cuqui/";
const { playerOnly, CuquiSpotifyChild } = await import(root+"CuquiSpotifyChild.sys.mjs");
const { registerSpotify } = await import(root+"CuquiSpotify.sys.mjs");
const doc = url => ({documentURI:url, nodePrincipal:{originNoSuffix:new URL(url).origin}});
test("registration is top-level HTTPS Spotify only", () => {
  const calls=[];
  globalThis.ChromeUtils={registerWindowActor:(name,opts)=>calls.push(opts)};
  registerSpotify(); registerSpotify();
  assert.equal(calls.length,1);
  assert.deepEqual(calls[0].matches,["https://open.spotify.com/*"]);
  assert.equal(calls[0].allFrames,false);
});
test("reject foreign frames, embed paths, other origins and ports", () => {
  const player = doc("https://open.spotify.com/album/1");
  assert.ok(playerOnly(player,{}));
  assert.ok(!playerOnly(player,{parent:{}}));
  for (const url of ["https://open.spotify.com/embed/track/1","https://open.spotify.com/intl-en/embed/1",
    "https://open.spotify.com/embed-podcast/1","https://open.spotify.com.evil.example/",
    "http://open.spotify.com/","https://accounts.spotify.com/","https://open.spotify.com:9443/"])
    assert.equal(playerOnly(doc(url),{}),false,url);
});
test("opt in, normal playback, user mute preservation and clean shutdown", () => {
  const actor = new CuquiSpotifyChild();
  let active=false, sheets=0;
  const media=[{muted:false},{muted:true},{muted:false,paused:true}];
  actor.contentWindow={MutationObserver:class {observe(){} disconnect(){}},windowUtils:{
    loadSheetUsingURIString(){sheets++},removeSheetUsingURIString(){sheets--}}};
  actor.document={...doc("https://open.spotify.com/"),querySelector:()=>active,querySelectorAll:()=>media,
    addEventListener(){},removeEventListener(){}};
  actor.visible=true;actor.browsingContext={};
  const toggle=data=>actor.receiveMessage({name:"CuquiSpotify:State",data});
  toggle(false);assert.equal(sheets,0);
  toggle(true);assert.equal(sheets,1);assert.equal(media[0].muted,false);
  active=true;actor.scan();assert.deepEqual(media.map(el=>el.muted),[true,true,false]);
  active=false;actor.scan();assert.deepEqual(media.map(el=>el.muted),[false,true,false]);
  active=true;actor.scan();toggle(false);assert.equal(sheets,0);
  assert.deepEqual(media.map(el=>el.muted),[false,true,false]);
  toggle(true);actor.handleEvent({type:"pagehide",isTrusted:true});assert.equal(sheets,0);
  assert.equal(media[0].muted,false);
});
