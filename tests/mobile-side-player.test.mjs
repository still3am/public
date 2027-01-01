import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {mobileDockPlayerPlan,effectiveMobileDockEdge} from "../src/lib/mobileDockGeometry.js";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("side navigation and mini-player occupy one centered safe stack",()=>{
 const p=mobileDockPlayerPlan({width:390,height:844,safe:{top:47,bottom:34},hasPlayer:true,count:5});
 assert.deepEqual(p.edges,["bottom","top","left","right"]);
 assert.equal(p.vertical.width,60);assert.equal(p.sidePlayerHeight,156);
 assert.equal(p.sidePlayerTop,p.sideTop+p.vertical.height+8);
 assert.ok(p.sideTop>=p.bounds.top);assert.ok(p.sidePlayerTop+p.sidePlayerHeight<=p.bounds.bottom);
 assert.equal(p.sideTop-p.bounds.top,p.bounds.bottom-p.sidePlayerTop-p.sidePlayerHeight);
});
test("compact side player fits typical phone preview; TV controls reserve extra room",()=>{
 const p=mobileDockPlayerPlan({width:390,height:600,hasPlayer:true,count:5});
 assert.ok(p.edges.includes("left"));
 const tv=mobileDockPlayerPlan({width:390,height:600,hasPlayer:true,count:5,connectedTV:true});
 assert.equal(tv.sidePlayerHeight,204);assert.ok(tv.edges.includes("right"));
 assert.ok(tv.sidePlayerTop+tv.sidePlayerHeight<=tv.bounds.bottom);
 const short=mobileDockPlayerPlan({width:390,height:440,hasPlayer:true,count:5});
 assert.deepEqual(short.edges,["bottom","top"]);
 assert.equal(effectiveMobileDockEdge("left",short.edges),"bottom");
});
test("no track reserves no player space; keyboard remains bottom only",()=>{
 const p=mobileDockPlayerPlan({width:390,height:600,hasPlayer:false,count:5});
 assert.equal(p.sidePlayerHeight,0);
 assert.equal(p.bounds.usableBottom,p.bounds.bottom);
 const keyboard=mobileDockPlayerPlan({width:390,height:600,hasPlayer:true,keyboard:true});
 assert.deepEqual(keyboard.edges,["bottom"]);
});
test("existing one player surface follows only committed side edge and never mutates playback",()=>{
 const css=read("src/components/mobile-dock-position.css"),hook=read("src/hooks/useMobileDockPosition.js"),bar=read("src/components/PlayerBar.jsx"),clear=read("src/hooks/useContentClearance.js");
 assert.ok(css.includes("[data-mobile-docked=left]"));assert.ok(css.includes("[data-mobile-docked=right]"));
 assert.ok(css.includes("top:var(--mobile-side-player-top)"));assert.ok(css.includes("height:var(--mobile-side-player-height,156px)"));
 assert.ok(css.includes("flex-direction:column;gap:4px;align-items:center"));assert.ok(css.includes("bottom:calc(8px + env(safe-area-inset-bottom,0px))"));
 assert.ok(hook.includes("mobileDockPlayerPlan({width,height,safe,keyboard,count,hasPlayer:!!player"));
 assert.ok(!hook.includes("base.bottom-pr.top"));assert.ok(hook.includes("railLandingMotion(previous,end)"));
 assert.ok(bar.includes('aria-label="Open Now Playing"'));assert.ok(bar.includes("if(mobileEdge===\"left\"||mobileEdge===\"right\")return"));
 assert.equal((bar.match(/<section aria-label="Music player"/g)||[]).length,1);
 assert.ok(clear.includes("if(edge==='left'||edge==='right')return false;"));
});
