import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {initialDockCollapse,mobileDockCollapseStep,isOutwardDockSwipe,isInwardDockSwipe,dockHideProgress,dockRevealProgress,dockScrollIntentMatches} from "../src/lib/mobileDockCollapse.js";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("Moments top grip shares the main dock's actual gesture thresholds",()=>{
 const first=initialDockCollapse(),hidden=mobileDockCollapseStep(first,{delta:60,scrollTop:90});
 assert.equal(hidden.collapsed,true);
 assert.equal(mobileDockCollapseStep(hidden,{delta:-60,scrollTop:30,intentional:false}).collapsed,true);
 assert.equal(mobileDockCollapseStep(hidden,{delta:-60,scrollTop:30,blocked:true}).collapsed,true);
 assert.equal(mobileDockCollapseStep(hidden,{delta:-60,scrollTop:30}).collapsed,false);
 assert.equal(isOutwardDockSwipe("top",0,-34),true);
 assert.equal(isOutwardDockSwipe("top",40,-34),false);
 assert.equal(isInwardDockSwipe("top",0,30),true);
 assert.equal(dockHideProgress("top",0,-27),.5);
 assert.equal(dockRevealProgress("top",0,27),.5);
 assert.equal(dockScrollIntentMatches(-45,-1,500,200,420),false);
});
test("existing Moments routes and tab behavior remain; only existing scope controls gain icons",()=>{
 const app=read("src/App.jsx"),layer=read("src/components/moments/MomentsDock.jsx"),css=read("src/components/moments/moments-dock.css");
 assert.equal((app.match(/element={<MomentsRoute \/>}/g)||[]).length,2);
 assert.ok(app.includes("<Moments/><MomentsDock/>"));
 assert.ok(layer.includes('createPortal(<button'));
 assert.ok(layer.includes('["discover","discover"],["following","following"],["mine","mine"]'));
 assert.ok(layer.includes('control.setAttribute("aria-label",label)'));
 assert.ok(layer.includes('host.tabs.toggleAttribute("inert",dock.collapsed)'));
 assert.ok(css.includes("font-size:0!important"));
 assert.ok(css.includes("width:44px;height:44px;min-height:44px"));
 assert.ok(css.includes("aria-pressed=true"));
 assert.ok(!layer.includes("onFollow")&&!layer.includes("momentsApi")&&!layer.includes("base44"));
});
test("snap feed owns its scroll intent, and controls and horizontal discover gesture are not hijacked",()=>{
 const hook=read("src/hooks/useMobileDockCollapse.js"),layer=read("src/components/moments/MomentsDock.jsx");
 assert.ok(layer.includes('scrollSelector:".reels-feed"'));
 assert.ok(layer.includes('scopeRef,edge:"top"'));
 assert.ok(hook.includes('inScope(e.target)&&e.target?.matches?.(scrollSelector)'));
 assert.ok(hook.includes('Math.abs(dx)>Math.abs(dy)*1.3'));
 assert.ok(hook.includes('if(scopeRef&&gesture.current?.vertical)'));
 assert.ok(hook.includes('window.removeEventListener("touchend",touchEnd,true)'));
 assert.ok(layer.includes('target.removeEventListener("pointerdown",onPointerDownCapture,true)'));
 assert.ok(layer.includes('observer.disconnect()'));
});
test("Moments tab and clear grip use the original neutral Halo; no artwork colors or independent timers",()=>{
 const layer=read("src/components/moments/MomentsDock.jsx"),css=read("src/components/moments/moments-dock.css"),orbit=read("src/components/navigation-orbit.css"),glass=read("src/components/NavigationGlass.jsx");
 assert.ok(layer.includes('className="mobile-dock-reveal-rim"'));
 assert.ok(orbit.includes('.reels-tabs[data-public-moments-tabs],[data-public-moments-action],.mobile-dock-reveal-rim'));
 assert.ok(glass.includes('el.closest(".mobile-tab-bar,.reels-header[data-public-moments-nav]")'));
 assert.ok(glass.includes('halo.pulse(el,isGrip(el)?4800:undefined)'));
 assert.ok(css.includes("background:var(--pm-orbit,transparent)"));
 assert.ok(css.includes("prefers-reduced-motion:no-preference"));
 assert.ok(!layer.includes("useColorPalette")&&!layer.includes("setInterval"));
});

test("Back and create share the same motion and material without changing actions",()=>{
 const layer=read("src/components/moments/MomentsDock.jsx"),css=read("src/components/moments/moments-dock.css"),glass=read("src/components/NavigationGlass.jsx"),orbit=read("src/components/navigation-orbit.css");
 assert.ok(layer.includes('header.querySelector(".moment-primary")'));
 assert.ok(layer.includes('reels.querySelector(".reels-back")'));
 assert.ok(layer.includes('action.toggleAttribute("inert",dock.collapsed)'));
 assert.ok(css.includes('[data-moments-action-collapsed=true]'));
 assert.ok(css.includes('--moment-scope-index:2'));
 assert.ok(css.includes('translateX(calc(var(--moment-scope-index) * 46px))'));
 assert.ok(orbit.includes('[data-public-moments-action])::before'));
 assert.ok(glass.includes('data-moments-action-collapsed'));
 assert.equal(isOutwardDockSwipe("top",0,-26,24),true);
 assert.equal(isOutwardDockSwipe("bottom",0,26),false);
});

test("glare-free glass confines illumination to a thin masked edge",()=>{
 const css=read("src/components/moments/moments-dock.css");
 const clean=css.slice(css.indexOf("/* The immersive header uses clean water-like glass."));
 assert.ok(clean.includes("background-color:transparent!important;background-image:none!important"));
 assert.ok(clean.includes("box-shadow:none!important;--pm-shine:0;--pm-return:0"));
 assert.ok(clean.includes("padding:1px;pointer-events:none"));
 assert.ok(clean.includes("background:var(--pm-orbit,transparent)"));
 assert.ok(clean.includes("top:calc(env(safe-area-inset-top,0px) + 10px)!important"));
 assert.ok(clean.includes("prefers-reduced-transparency:reduce"));
});

test("original Moments pill position is retained and icons are independently centered",()=>{
 const layer=read("src/components/moments/MomentsDock.jsx"),css=read("src/components/moments/moments-dock.css");
 assert.ok(!layer.includes("momentsTabletWindow"));
 assert.ok(!css.includes("data-moments-tablet-window"));
 assert.ok(css.includes("width:44px;height:44px;min-height:44px"));
 assert.ok(css.includes("position:absolute;inset:50% auto auto 50%;transform:translate(-50%,-50%)"));
 assert.ok(css.includes("display:flex!important;align-items:center;justify-content:center"));
 assert.ok(css.includes("translateX(calc(var(--moment-scope-index) * 46px))"));
});
