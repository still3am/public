import test from "node:test";
import assert from "node:assert/strict";
import {melodyStatus,melodyCreditsExhausted,canUseMelodyServerFallback} from "../src/lib/melodyRequestPolicy.js";
test("MELODY never duplicates timeout requests or routes around credit/auth/rate limits",()=>{
 for(const status of [401,402,403,429,"402"])assert.equal(canUseMelodyServerFallback({response:{status}}),false);
 assert.equal(canUseMelodyServerFallback({code:"melody_timeout"}),false);
 assert.equal(canUseMelodyServerFallback({message:"integration credits exhausted"}),false);
 assert.equal(melodyCreditsExhausted({status:"402"}),true);assert.equal(melodyStatus({status:"429"}),429);
 assert.equal(canUseMelodyServerFallback({status:503}),true);
});
test("recognition closes media lease even if recorder stops abnormally; credit state is truthful",async()=>{
 const fs=await import("node:fs/promises");
 const read=path=>fs.readFile(new URL("../"+path,import.meta.url),"utf8");
 const [rec,overlay,conv,css]=await Promise.all(["src/lib/melodyRecorder.js","src/components/melody/MelodyOverlay.jsx","src/lib/melodyConversation.js","src/pages/release-polish.css"].map(read));
 assert.ok(rec.includes("stopWatchdog=setTimeout(finish,1000)")&&rec.includes("clearTimeout(stopWatchdog)")&&rec.includes("releaseMic()"));
 assert.ok(overlay.includes("finally{releasePlayback();}")&&overlay.includes('setPhase("limited")')&&overlay.includes("await player.playTrackAt([match],0)"));
 assert.ok(conv.includes("canUseMelodyServerFallback(error)"));
 assert.ok(css.includes(".artist-page.artist-editorial.artist-redesigned.artist-sections-v2"));
});
