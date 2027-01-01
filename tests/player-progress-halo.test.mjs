import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {playerHaloPath,playerHaloProgress,playerHaloShouldEase,haloTime,playerHaloTrail} from "../src/lib/playerHaloGeometry.js";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("real rounded perimeter starts at top center and closes clockwise",()=>{
 assert.equal(playerHaloPath(320,66,22),"M 160 1.5 H 298 A 20.5 20.5 0 0 1 318.5 22 V 44 A 20.5 20.5 0 0 1 298 64.5 H 22 A 20.5 20.5 0 0 1 1.5 44 V 22 A 20.5 20.5 0 0 1 22 1.5 H 160 Z");
 for(const w of [280,390,520,1100]){
  const path=playerHaloPath(w,66,22);
  assert.ok(path.startsWith("M "+w/2+" 1.5 H"));
  assert.ok(path.endsWith("H "+w/2+" Z"));
  assert.equal((path.match(/ A /g)||[]).length,4);
 }
 assert.equal(playerHaloPath(0,66,22),"");assert.ok(!playerHaloPath(20,20,99).includes("NaN"));
});
test("ring percentage follows actual song time, tiny head never exceeds elapsed",()=>{
 assert.deepEqual(playerHaloProgress(30,120),{percent:25,head:.8,headOffset:-24.2,known:true});
 assert.equal(playerHaloProgress(0,120).head,0);
 const small=playerHaloProgress(.1,100);assert.equal(small.head,small.percent);assert.equal(Math.abs(small.headOffset),0);
 assert.equal(playerHaloProgress(150,120).percent,100);
 assert.equal(playerHaloProgress(-1,120).percent,0);
 assert.deepEqual(playerHaloProgress(NaN,0),{percent:0,head:0,headOffset:0,known:false});
 assert.equal(haloTime(125),"2:05");assert.equal(haloTime(3725),"1:02:05");
});
test("only continuous clock ticks ease; pause, seek and track changes snap",()=>{
 const previous={trackId:"a",position:20,duration:100,playing:true};
 assert.equal(playerHaloShouldEase(previous,{...previous,position:20.25}),true);
 for(const current of [{...previous,position:50},{...previous,position:19},{...previous,playing:false},{...previous,trackId:"b"},{...previous,duration:101}])assert.equal(playerHaloShouldEase(previous,current),false);
 assert.equal(playerHaloShouldEase({...previous,playing:false},{...previous,position:20.2}),false);
});
test("one real perimeter in mini-player, full desktop seek and song moment controls unchanged",()=>{
 const bar=read("src/components/PlayerBar.jsx"),halo=read("src/components/PlayerProgressHalo.jsx"),css=read("src/components/player-dock.css");
 assert.ok(bar.includes('<PlayerProgressHalo key={track.id} trackId={track.id} position={p.position} duration={p.duration} playing={p.isPlaying}/>'));
 assert.ok(!bar.includes('width:percent+"%"'));
 assert.ok(bar.includes("<PlaybackSeekSlider"));
 assert.equal((bar.match(/<section aria-label="Music player"/g)||[]).length,1);
 assert.equal((halo.match(/pathLength="100"/g)||[]).length,6);
 assert.ok(halo.includes('strokeDashoffset={progress.headOffset}'));
 assert.ok(halo.includes('role="progressbar"'));assert.ok(halo.includes('aria-valuetext='));
 assert.ok(halo.includes("ResizeObserver"));assert.ok(!halo.includes("requestAnimationFrame("));
 assert.ok(css.includes("pointer-events:none"));
 assert.ok(css.includes(".player-dock-mobile-progress{display:none}"));
 assert.ok(css.includes("prefers-reduced-motion:no-preference"));
});

 test("glow tail and core end at actual progress, never extend into remaining time",()=>{
 for(const percent of [0,.1,1,2.2,7.5,25,50,99.9,100,140]){
  const p=Math.min(100,Math.max(0,percent)),trail=playerHaloTrail(percent);
  assert.ok(trail.length<=p&&trail.core<=p);
  assert.ok(Math.abs(-trail.offset+trail.length-p)<1e-9);
  assert.ok(Math.abs(-trail.coreOffset+trail.core-p)<1e-9);
  assert.equal(trail.visible,p>0&&p<100);
 }
 assert.deepEqual(playerHaloTrail(50),{length:7.5,offset:-42.5,core:2.2,coreOffset:-47.8,visible:true});
 });
 test("one edge-only bloom filter, stationary progress and high-contrast fallback",()=>{
 const halo=read("src/components/PlayerProgressHalo.jsx"),css=read("src/components/player-dock.css");
 assert.equal((halo.match(/feGaussianBlur/g)||[]).length,1);
 assert.ok(halo.includes('className="player-halo-bloom-layer"'));
 assert.ok(halo.includes('strokeDashoffset={trail.offset}'));
 assert.ok(halo.includes('strokeDashoffset={trail.coreOffset}'));
 assert.ok(css.includes('player-halo-bloom-layer{display:none}'));
 assert.ok(css.includes('--player-halo-bloom:#8fceff'));
 assert.ok(!css.includes('animation:player-halo'));
 });
