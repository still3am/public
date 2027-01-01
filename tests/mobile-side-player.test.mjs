import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {mobileDockPlayerPlan,effectiveMobileDockEdge} from "../src/lib/mobileDockGeometry.js";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("a horizontal bottom player reserves only its own footprint",()=>{
 const p=mobileDockPlayerPlan({width:390,height:844,safe:{top:47,bottom:34},hasPlayer:true,count:5});
 assert.deepEqual(p.edges,["bottom","top","left","right"]);
 assert.equal(p.bottomPlayerReserve,84);
 assert.ok(p.sideTop>=p.bounds.top);assert.ok(p.sideTop+p.vertical.height<=p.bounds.usableBottom);
 assert.equal(p.bounds.bottom-p.bounds.usableBottom,84);
});
test("all four edges available in a typical phone with player; short fallback and keyboard safe",()=>{
 const p=mobileDockPlayerPlan({width:390,height:600,hasPlayer:true,count:5});
 assert.ok(p.edges.includes("left"));assert.ok(p.edges.includes("right"));
 const short=mobileDockPlayerPlan({width:390,height:400,hasPlayer:true,count:5});
 assert.deepEqual(short.edges,["bottom","top"]);
 assert.equal(effectiveMobileDockEdge("left",short.edges),"bottom");
 const keyboard=mobileDockPlayerPlan({width:390,height:600,hasPlayer:true,keyboard:true});
 assert.deepEqual(keyboard.edges,["bottom"]);
});
test("player remains horizontal and hugs safe bottom independent of nonbottom navigation",()=>{
 const css=read("src/components/mobile-dock-position.css"),hook=read("src/hooks/useMobileDockPosition.js"),bar=read("src/components/PlayerBar.jsx"),clear=read("src/hooks/useContentClearance.js");
 assert.ok(css.includes("[data-mobile-docked=top],[data-mobile-docked=left],[data-mobile-docked=right]"));
 assert.ok(css.includes("bottom:calc(8px + env(safe-area-inset-bottom,0px))"));
 assert.ok(css.includes("[data-mobile-docked=bottom][data-collapsed=true]"));
 assert.ok(css.includes("bottom:calc(25px + env(safe-area-inset-bottom,0px))"));
 assert.ok(!css.includes("--mobile-side-player-top"));
 assert.ok(!css.includes(".player-dock-meta{display:none"));
 assert.ok(hook.includes("mobileDockPlayerPlan({width,height,safe,keyboard,count,hasPlayer:!!player"));
 assert.ok(!hook.includes("base.bottom-pr.top"));
 assert.equal((bar.match(/<section aria-label="Music player"/g)||[]).length,1);
 assert.ok(!bar.includes('mobileEdge==="left"||mobileEdge==="right"'));
 assert.ok(clear.includes("settledBottomNavRect"));
});
test("relocation stays collapsed, ordinary route reset and quick reveal remain distinct",()=>{
 const hook=read("src/hooks/useMobileDockCollapse.js"),drag=read("src/hooks/useMobileDockPosition.js");
 assert.ok(hook.includes("pendingRelocation.current=nextEdge!==edge?{edge:nextEdge,route}:null;"));
 assert.ok(hook.includes("pending?.edge===edge&&pending.route===route"));
 assert.ok(hook.includes("machine.current={...initialDockCollapse(),collapsed:true};setCollapsed(true);return;"));
 assert.ok(drag.includes("keepCollapsedForRelocation(next)"));assert.ok(!drag.includes("latest.current.dock.reveal()"));
});
