import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {winterDefault,snowPreference,snowCount,makeSnowflake,advanceSnowflake,paintSnowflake,stirSnow,liftSnow,sweepSnow,addPowderTrail,advancePowder,createSnowBank,pushSnowBank,settleSnowBank,beginSnowBankRise,sweepPowder,startSnowGather,moveSnowGather,updateSnowGather,releaseSnowGather,snowBankLanding,depositSnowGrain,desktopSnowGeometry,winterDockKind,icicleShapes,breakIciclePieces,advanceIcicleCuts,addFallingIce,advanceFallingIce} from "../src/lib/winterSnow.js";
test("winter is enabled by default December and January, switch is available year round",()=>{
 assert.equal(winterDefault(new Date(2027,0,1)),true);assert.equal(winterDefault(new Date(2027,11,1)),true);
 assert.equal(winterDefault(new Date(2027,5,1)),false);
 assert.equal(snowPreference("off",new Date(2027,0,1)),false);assert.equal(snowPreference("on",new Date(2027,5,1)),true);
});
test("density bounded for phone, tablet and huge displays",()=>{
 assert.ok(snowCount(390,844)>=32);assert.ok(snowCount(1024,1366)>snowCount(390,844));
 assert.equal(snowCount(10000,10000),136);assert.equal(snowCount(0,900),0);assert.equal(snowCount(NaN,800),0);
});
test("snow drifts downward, wraps, and cannot jump after hidden tab suspension",()=>{
 const flake=makeSnowflake(390,844,()=>.5);const y=flake.y;advanceSnowflake(flake,5,390,844);assert.ok(flake.y>y&&flake.y-y<5);
 flake.y=851;advanceSnowflake(flake,.016,390,844);assert.equal(flake.y,-5);
 flake.x=-6;advanceSnowflake(flake,0,390,844);assert.equal(flake.x,395);
});
test("button is local, accessible and layer never intercepts UI; animations clean up",()=>{
 const source=readFileSync(new URL("../src/components/home/WinterSnow.jsx",import.meta.url),"utf8"),css=readFileSync(new URL("../src/components/home/winter-snow.css",import.meta.url),"utf8"),home=readFileSync(new URL("../src/pages/Home.jsx",import.meta.url),"utf8");
 assert.ok(home.includes("<WinterSnow/><MelodyLauncher />"));
 assert.match(source,/aria-pressed=\{enabled&&!reduced\}/);assert.match(source,/disabled=\{reduced\}/);
 assert.match(source,/document\.hidden/);assert.match(source,/cancelAnimationFrame\(raf\)/);
 assert.match(source,/removeEventListener\("visibilitychange",resume\)/);assert.match(css,/pointer-events: none/);assert.match(css,/prefers-reduced-motion/);
 assert.doesNotMatch(source,/base44|fetch\(/);
});

test("a minority of snow particles are music notes and the canvas paints both safely",()=>{
 const note=makeSnowflake(400,600,()=>.08), snow=makeSnowflake(400,600,()=>.5);
 assert.equal(note.note,true);assert.equal(snow.note,false);
 const operations=[];const ctx=new Proxy({}, {get(_o,key){return (...args)=>operations.push([key,...args]);},set(o,key,value){o[key]=value;return true;}});
 paintSnowflake(ctx,snow);assert.ok(operations.some(x=>x[0]==="ellipse"));assert.ok(!operations.some(x=>x[0]==="stroke"));
 operations.length=0;paintSnowflake(ctx,note);assert.ok(operations.some(x=>x[0]==="stroke"));assert.ok(operations.some(x=>x[0]==="save"));assert.ok(operations.some(x=>x[0]==="restore"));
});
test("snowcap is decorative, follows the existing nav surfaces and respects collapse, drag and reduced motion",()=>{
 const css=readFileSync(new URL("../src/components/home/winter-snow.css",import.meta.url),"utf8");
 const mobile=readFileSync(new URL("../src/components/MobileTabBar.jsx",import.meta.url),"utf8"),desktop=readFileSync(new URL("../src/components/Sidebar.jsx",import.meta.url),"utf8");
 assert.equal(mobile.match(/className="public-nav-snowcap" aria-hidden="true"/g)?.length,2);
 assert.equal(desktop.match(/className="public-nav-snowcap" aria-hidden="true"/g)?.length||0,0);
 const snow=readFileSync(new URL("../src/components/home/WinterSnow.jsx",import.meta.url),"utf8");assert.match(snow,/createPortal\(<span className="public-nav-snowcap public-desktop-snowcap"/);
 assert.match(css,/\.public-nav-snowcap \{display:none;position:absolute;pointer-events:none;\}/);
 assert.match(css,/\.public-app:has\(\.public-winter-snow\)/);
 assert.match(css,/data-collapsed=true/);assert.match(css,/data-dock-dragging=true/);assert.match(css,/public-desktop-snowcap \{display:none;position:fixed/);
 assert.match(css,/prefers-reduced-motion: reduce/);
 assert.doesNotMatch(css,/\.mobile-nav-pill::before|\.mobile-nav-pill::after/);
});
test("finger movement pushes close snow and musical notes, not remote particles, with bounded velocity",()=>{
 const close={...makeSnowflake(390,844,()=>.4),x:40,y:45},far={...close,x:300,y:500};
 assert.equal(stirSnow([close,far],40,45,18,-12,70),1);
 assert.ok(close.vx>0&&close.vy<0);assert.equal(far.vx,0);assert.equal(far.vy,0);
 for(let i=0;i<100;i++)stirSnow([close],40,45,1000,-1000,70);
 assert.ok(Math.abs(close.vx)<=145&&Math.abs(close.vy)<=145);
 const before=Math.abs(close.vx);advanceSnowflake(close,.1,390,844);assert.ok(Math.abs(close.vx)<before);
 assert.equal(stirSnow([close],NaN,0),0);
});
test("dock sends a bounded cluster upward, fades in then falls back naturally",()=>{
 const flakes=Array.from({length:32},()=>makeSnowflake(390,600,()=>.5));
 assert.equal(liftSnow(flakes,{x:30,y:530,width:250},50,()=>.5),16);
 assert.equal(flakes.length,32);
 const f=flakes.at(-1),y=f.y;assert.ok(f.x>=30&&f.x<=280&&f.reveal<.5);
 advanceSnowflake(f,.1,390,600);assert.ok(f.y<y);
 for(let i=0;i<20;i++)advanceSnowflake(f,.1,390,600);
 assert.ok(f.reveal===1&&f.vy+f.speed>0);
});
test("interaction listeners are passive, clean up, and the intentional toggle triggers one rising bank",()=>{
 const source=readFileSync(new URL("../src/components/home/WinterSnow.jsx",import.meta.url),"utf8"),css=readFileSync(new URL("../src/components/home/winter-snow.css",import.meta.url),"utf8");
 assert.match(source,/passive:true,capture:true/);assert.match(source,/addEventListener\("touchmove",onTouch,options\)/);
 assert.match(source,/removeEventListener\("touchmove",onTouch,options\)/);assert.doesNotMatch(source,/preventDefault|setPointerCapture/);
 assert.match(source,/clearTimeout\(riseTimer\)/);assert.match(source,/setRiseOnMount\(next\)/);
 assert.match(css,/data-snow-rising/);assert.match(css,/public-snow-rise 2400ms/);assert.match(css,/transform-origin:50% 100%/);
});
test("a swipe pushes snow along the whole path, even between widely spaced touch events",()=>{
 const flakes=[{...makeSnowflake(390,600,()=>.5),x:60,y:52},{...makeSnowflake(390,600,()=>.5),x:150,y:48},{...makeSnowflake(390,600,()=>.5),x:160,y:300}];
 const oldY=flakes[0].y;
 assert.equal(sweepSnow(flakes,0,50,200,50,65),2);
 assert.ok(flakes[0].vx>0&&flakes[0].y>oldY);assert.ok(flakes[1].vx>0&&flakes[1].y<48);
 assert.equal(flakes[2].vx,0);
});
test("powder trail is directional, short-lived and bounded even with rapid flicks",()=>{
 const grains=[];assert.ok(addPowderTrail(grains,10,50,100,50,true,()=>.5)>5);
 assert.ok(grains.every(g=>g.vx>0&&g.life>0&&g.opacity>.3));
 for(let i=0;i<200;i++)addPowderTrail(grains,0,0,100,100,true,()=>.5);
 assert.equal(grains.length,64);
 const g=grains[0];let active=true;for(let i=0;i<20;i++)active=advancePowder(g,.1);
 assert.equal(active,false);
});
test("the dock mesh is the actual snow layer, not a detached wipe mask",()=>{
 const css=readFileSync(new URL("../src/components/home/winter-snow.css",import.meta.url),"utf8");
 const source=readFileSync(new URL("../src/components/home/WinterSnow.jsx",import.meta.url),"utf8");
 assert.match(css,/\.public-nav-snowcap\[data-snow-mesh-ready\]/);assert.match(source,/pushSnowBank\(state.bank/);assert.doesNotMatch(css,/--snow-cut-mask/);
});

test("snow mesh sweeps actual height to a leading pile and gradually rebuilds",()=>{
 const bank=createSnowBank(280,25),base=bank.base.slice();
 assert.ok(pushSnowBank(bank,50,130,100)>0);
 assert.ok(bank.heights.some((h,i)=>h<base[i]-.5));
 assert.ok(bank.heights.some((h,i)=>h>base[i]+.5));
 const difference=bank.heights.reduce((sum,h,i)=>sum+Math.abs(h-base[i]),0);
 for(let i=0;i<45;i++)settleSnowBank(bank,.1,700+i*100);
 assert.ok(bank.heights.reduce((sum,h,i)=>sum+Math.abs(h-base[i]),0)<difference/20);
 assert.ok(bank.heights.every(h=>h>=0&&h<=25*.87));
});

test("snow grows into individual small drifts over 2.4 seconds, not a stretched strip",()=>{
 const bank=createSnowBank(280,25);beginSnowBankRise(bank,1000);
 assert.ok(bank.renderHeights.every(h=>h===0));
 assert.equal(settleSnowBank(bank,.016,1600),true);
 const middle=bank.renderHeights.reduce((a,b)=>a+b,0),full=bank.base.reduce((a,b)=>a+b,0);
 assert.ok(middle>0&&middle<full*.5);
 settleSnowBank(bank,.016,3500);
 assert.ok(bank.renderHeights.every((h,i)=>Math.abs(h-bank.base[i])<.04));assert.equal(bank.riseStart,null);
});
test("existing powder is pushed again when a second swipe crosses it",()=>{
 const grains=[{x:25,y:20,vx:0,vy:0},{x:300,y:300,vx:0,vy:0}];
 assert.equal(sweepPowder(grains,0,20,100,20),1);assert.ok(grains[0].vx>0);assert.equal(grains[1].vx,0);
});

test("rapid alternating sweeps produce soft slopes without isolated ice spikes",()=>{
 const bank=createSnowBank(280,19);
 for(let i=0;i<12;i++)pushSnowBank(bank,i%2?185:45,i%2?45:185,100+i*55);
 const maxSlope=Math.max(...bank.heights.slice(1).map((h,i)=>Math.abs(h-bank.heights[i])));
 assert.ok(maxSlope<bank.height*.28,"neighboring grains must not form sharp cliffs");
 assert.ok(bank.heights.every((h,i)=>h<=Math.min(bank.height*.87,bank.base[i]+bank.height*.20)+.01));
 assert.ok(bank.heights.some((h,i)=>h<bank.base[i]-.5));
});
test("a deliberate hold gathers draggable snow; normal scrolling does not start it",()=>{
 const hand=startSnowGather(100,100,0);
 updateSnowGather(hand,.016,100,()=>.5);assert.equal(hand.mode,"waiting");
 updateSnowGather(hand,.016,300,()=>.5);assert.equal(hand.mode,"gather");assert.equal(hand.grains.length,18);
 moveSnowGather(hand,160,100,320);
 for(let i=0;i<15;i++)updateSnowGather(hand,.016,321+i*16,()=>.5);
 assert.ok(hand.grains.every(g=>g.x>100&&Number.isFinite(g.vx)));
 const loose=[];assert.equal(releaseSnowGather(hand,loose,550,()=>.5),18);assert.equal(loose.length,18);
 const swipe=startSnowGather(100,100,0);moveSnowGather(swipe,100,150,80);
 updateSnowGather(swipe,.016,350,()=>.5);assert.equal(swipe.mode,"swiping");assert.equal(swipe.grains.length,0);
});

test("top and side dock snow accepts falling grains only at its actual top contour",()=>{
 const bank=createSnowBank(50,13);
 const box={x:320,y:200,width:50,height:13},idx=Math.round((bank.heights.length-1)/2);
 const surface=box.y+(.9-bank.renderHeights[idx]/bank.height)*box.height;
 const flake={x:345,y:surface+1,note:false};
 assert.equal(snowBankLanding(flake,surface-1,bank,box),idx);
 assert.equal(snowBankLanding({...flake,x:300},surface-1,bank,box),-1);
 assert.equal(snowBankLanding({...flake,note:true},surface-1,bank,box),-1);
 assert.equal(snowBankLanding(flake,surface+2,bank,box),-1);
 const before=bank.heights[idx];assert.equal(depositSnowGrain(bank,idx,2.2),true);assert.ok(bank.heights[idx]>before);
});

test("desktop snow anchors outside the rail without being clipped or leaving the viewport",()=>{
 assert.deepEqual(desktopSnowGeometry({left:350,top:725,width:400,height:64},"bottom",1100,800),{left:362,top:715,width:376,height:22});
 assert.deepEqual(desktopSnowGeometry({left:350,top:4,width:400,height:64},"top",1100,800),{left:374,top:65,width:352,height:64});
 assert.deepEqual(desktopSnowGeometry({left:1030,top:200,width:62,height:300},"right",1100,800),{left:1039,top:195,width:45,height:15});
 assert.equal(desktopSnowGeometry({left:0,top:0,width:0,height:0},"bottom",1000,700),null);
});
test("top-docked glass grows transparent, uneven icicles hanging from its underside",()=>{
 assert.equal(winterDockKind("top"),"icicles");for(const edge of ["left","right","bottom"])assert.equal(winterDockKind(edge),"snow");
 const narrow=icicleShapes(45,21),wide=icicleShapes(373,31);
 assert.ok(narrow.length>=3&&wide.length>narrow.length&&wide.length<=42);
 assert.ok(new Set(wide.map(i=>i.length.toFixed(1))).size>6);
 assert.ok(wide.every(i=>i.x>=0&&i.x<373&&i.length<31&&i.root>0));
 const bank=createSnowBank(280,28,"icicles"),before=bank.heights.slice();
 assert.ok(pushSnowBank(bank,40,115,100)>0);
 assert.ok(bank.heights.some((h,i)=>h<before[i]-.05));
 assert.ok(bank.heights.every((h,i)=>h<=before[i]));
 assert.equal(snowBankLanding({x:80,y:20,note:false},0,bank,{x:0,y:0,width:280,height:28}),-1);
 const css=readFileSync(new URL("../src/components/home/winter-snow.css",import.meta.url),"utf8");
 assert.match(css,/data-mobile-edge=top.*bottom:-51px;height:56px/);
});

test("only a few touched icicles snap and the fragments fall, rather than clearing the whole rail",()=>{
 const bank=createSnowBank(280,28,"icicles"),shapes=icicleShapes(280,28);
 const x=shapes.find(i=>!i.small&&i.length>10).x;
 const pieces=breakIciclePieces(bank,x-4,x+4,6,200);
 assert.ok(pieces.length>=1&&pieces.length<=2);
 assert.ok(Object.keys(bank.iceCuts).length===pieces.length);
 assert.ok(Object.keys(bank.iceCuts).length<shapes.length);
 const shards=[];addFallingIce(shards,pieces,{x:10,y:100},18,()=>.5);
 const shard=shards[0],y=shard.y,v=shard.vy;advanceFallingIce(shard,.1,600);
 assert.ok(shard.y>y&&shard.vy>v);
 for(let i=0;i<100;i++)addFallingIce(shards,pieces,{x:10,y:100},18,()=>.5);
 assert.equal(shards.length,24);
 assert.equal(advanceIcicleCuts(bank,.1,400),true);
 for(let i=0;i<80;i++)advanceIcicleCuts(bank,.1,1200+i*100);
 assert.equal(Object.keys(bank.iceCuts).length,0);
});

test("long top ice includes prominent long drops and much shorter neighboring icicles",()=>{
 const mobile=icicleShapes(257,56).filter(i=>!i.small),desktop=icicleShapes(373,64).filter(i=>!i.small);
 assert.ok(mobile.some(i=>i.length>=48));assert.ok(mobile.some(i=>i.length<28));
 assert.ok(desktop.some(i=>i.length>=55));assert.ok(desktop.some(i=>i.length<32));
 assert.ok(mobile.every(i=>i.length<56));assert.ok(desktop.every(i=>i.length<64));
});

 test("ice shape clusters vary in gap, thickness and taper instead of a repeated comb",()=>{
 const teeth=icicleShapes(257,56).filter(i=>!i.small).sort((a,b)=>a.x-b.x);
 assert.ok(new Set(teeth.map(i=>i.shoulder.toFixed(2))).size>=5);
 assert.ok(Math.max(...teeth.map(i=>i.root))/Math.min(...teeth.map(i=>i.root))>1.5);
 const gaps=teeth.slice(1).map((i,j)=>i.x-teeth[j].x);
 assert.ok(Math.max(...gaps)-Math.min(...gaps)>6);
 });

test("winter ice keeps the requested soft blue bloom on both hanging and detached pieces",()=>{
 const code=readFileSync(new URL("../src/lib/winterIce.js",import.meta.url),"utf8");
 assert.match(code,/shadowColor="rgba\(135,195,240,\.37\)";ctx\.shadowBlur=2\.3/);
 assert.match(code,/shadowColor="rgba\(135,195,240,\.37\)";ctx\.shadowBlur=2\.0/);
 assert.match(code,/rgba\(184,217,243,\.62\)/);
});

test("top dock fills with more distinct ice drops without losing clusters or long silhouettes",()=>{
 const phone=icicleShapes(257,56),search=icicleShapes(42,40),desktop=icicleShapes(349,64);
 assert.ok(phone.length>=21&&phone.filter(i=>i.small).length>=8);
 assert.ok(search.length>=5&&search.some(i=>i.length>=34));
 assert.ok(desktop.length>=29&&desktop.length<=44);
 assert.ok(new Set(phone.map(i=>i.id)).size===phone.length);
 assert.ok(phone.some(i=>i.length>48)&&phone.some(i=>i.length<21));
});
