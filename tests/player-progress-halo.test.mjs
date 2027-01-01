import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {playerHaloPath,playerHaloProgress,playerHaloShouldEase,haloTime,playerHaloTrail,playerHaloCoverStyle} from "../src/lib/playerHaloGeometry.js";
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
 assert.ok(bar.includes('<PlayerProgressHalo key={track.id+":"+(coverFailed?"":(coverUrl??""))} coverUrl={coverFailed?"":coverUrl} trackId={track.id} position={p.position} duration={p.duration} playing={p.isPlaying}/>'));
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

test("Cover Flow colors are safe, adapt to tone and reset for monochrome art",()=>{
 assert.equal(playerHaloCoverStyle(["#8b8b8b","#4b4b4b","#e8e8e8"]),undefined);
 assert.equal(playerHaloCoverStyle(["rgb(300,0,0)","url(evil)"]),undefined);
 const style=playerHaloCoverStyle(["rgb(205, 65, 40)","#10b5cd"]);
 assert.ok(style["--player-halo-art-start"].startsWith("rgb("));
 assert.notEqual(style["--player-halo-art-start"],style["--player-halo-art-light-start"]);
 assert.notEqual(style["--player-halo-art-start"],style["--player-halo-art-middle"]);
 assert.ok(read("src/components/PlayerProgressHalo.jsx").includes("useColorPalette(coverUrl,true,5)"));
});

test("artwork shades bridge perceptually, transitioning only color and keeping the edge driven by real elapsed time",()=>{
 const style=playerHaloCoverStyle(["#e02030","#117ced","#29ad64"]);
 for(const prefix of ["--player-halo-art-","--player-halo-art-light-"]){
  for(const [blend,a,b] of [["blend-a","start","middle"],["blend-b","middle","end"]]){
   assert.match(style[prefix+blend],/^rgb\(\d+, \d+, \d+\)$/);
   assert.notEqual(style[prefix+blend],style[prefix+a]);
   assert.notEqual(style[prefix+blend],style[prefix+b]);
   assert.ok(style[prefix+blend].match(/\d+/g).map(Number).every(n=>n>=0&&n<=255));
  }
 }
 const halo=read("src/components/PlayerProgressHalo.jsx"),css=read("src/components/player-dock.css");
 assert.equal((halo.match(/<stop offset=/g)||[]).length,5);
 assert.ok(halo.includes('className="player-halo-blend-a"'));
 assert.ok(halo.includes('className="player-halo-blend-b"'));
 for(const layer of ["trail","tip-bloom","head"])assert.ok(halo.includes('className="player-halo-'+layer+'" d={geometry.path} pathLength="100" fill="none" stroke={`url(#${gradientId})`}'));
 assert.ok(css.includes('transition:stop-color 280ms'));
 assert.ok(css.includes('data-cover-colored=false'));
 assert.ok(css.includes('data-pm-tone=light'));
 assert.ok(!halo.includes("setTimeout("));
});
