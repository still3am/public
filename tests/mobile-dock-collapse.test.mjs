import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {initialDockCollapse,mobileDockCollapseStep as step,isInwardDockSwipe,resetDockCollapseTravel,dockRevealProgress} from "../src/lib/mobileDockCollapse.js";
const advance=(state,delta,extra={})=>step(state,{delta,scrollTop:200,...extra});
test("forward scroll hides after deliberate distance, reverse restores faster",()=>{
 let s=initialDockCollapse();
 s=advance(s,20);s=advance(s,25);assert.equal(s.collapsed,false);
 s=advance(s,10);assert.equal(s.collapsed,true);
 s=advance(s,-12);assert.equal(s.collapsed,true);
 s=advance(s,-12);assert.equal(s.collapsed,false);
});
test("jitter and inertial scroll cannot trigger collapse",()=>{
 let s=initialDockCollapse();
 for(let i=0;i<30;i++){s=advance(s,8);s=advance(s,-8)}
 assert.equal(s.collapsed,false);
 assert.equal(advance(s,100,{intentional:false}).collapsed,false);
});
test("top, search, settings, keyboard and route reset expand navigation",()=>{
 const s=advance(initialDockCollapse(),60);assert.equal(s.collapsed,true);
 for(const conditions of [{scrollTop:0},{blocked:true},{enabled:false},{reset:true}])assert.deepEqual(advance(s,9,conditions),initialDockCollapse());
});
test("inward grip gestures respect the chosen edge and ignore diagonal movements",()=>{
 assert.equal(isInwardDockSwipe("bottom",0,-30),true);
 assert.equal(isInwardDockSwipe("top",0,30),true);
 assert.equal(isInwardDockSwipe("left",30,0),true);
 assert.equal(isInwardDockSwipe("right",-30,0),true);
 assert.equal(isInwardDockSwipe("bottom",30,-30),false);
 assert.equal(isInwardDockSwipe("right",30,0),false);
 assert.equal(isInwardDockSwipe("bottom",0,-5),false);
});
const bar=readFileSync(new URL("../src/components/MobileTabBar.jsx",import.meta.url),"utf8");
const css=readFileSync(new URL("../src/components/mobile-dock-collapse.css",import.meta.url),"utf8");
const hook=readFileSync(new URL("../src/hooks/useMobileDockCollapse.js",import.meta.url),"utf8");
const settings=readFileSync(new URL("../src/components/NavigationSettings.jsx",import.meta.url),"utf8");
test("both controls share one collapse state; hidden nav remains accessible through grip",()=>{
 assert.ok(bar.includes('data-collapsed={dock.collapsed?"true":"false"}'));
 assert.ok(bar.includes('aria-label="Show navigation and search"'));
 assert.ok(bar.includes('aria-hidden={dock.collapsed||undefined}'));
 assert.ok(bar.includes('tabIndex={dock.collapsed?-1:undefined}'));
 assert.ok(css.includes('> :is(.mobile-nav-pill,.mobile-nav-search)'));
 assert.ok(css.includes('pointer-events:auto;touch-action:none'));
});
test("existing search, profile and menu holds remain independent; per-account preference",()=>{
 assert.ok(bar.includes('blocked:expanded||moreOpen||editing||accountsOpen'));
 assert.ok(bar.includes('public:phone-nav-collapse:v1:'));
 assert.ok(bar.includes('profilePress.handlers'));
 assert.ok(bar.includes('useMenuHold(customize)'));
 assert.ok(settings.includes('aria-label="Auto-hide navigation"'));
 assert.ok(hook.includes('window.removeEventListener("touchmove",touchMove,true)'));
 assert.ok(hook.includes('Math.abs(dx)>Math.abs(dy)*1.3'));
});

test("gesture reset never accumulates separate small swipes into a surprise collapse",()=>{
 let s=advance(initialDockCollapse(),30);
 s=resetDockCollapseTravel(s);
 s=advance(s,30);
 assert.equal(s.collapsed,false);
 s=advance(s,30);assert.equal(s.collapsed,true);
 assert.equal(resetDockCollapseTravel(s).collapsed,true);
});
test("drag reveal tracks inward progress, reverses and clamps across every edge",()=>{
 assert.equal(dockRevealProgress("bottom",0,-6),0);
 assert.equal(dockRevealProgress("bottom",0,-27),.5);
 assert.equal(dockRevealProgress("bottom",0,-48),1);
 assert.equal(dockRevealProgress("bottom",0,-80),1);
 assert.equal(dockRevealProgress("bottom",0,20),0);
 assert.equal(dockRevealProgress("top",0,27),.5);
 assert.equal(dockRevealProgress("left",27,0),.5);
 assert.equal(dockRevealProgress("right",-27,0),.5);
 assert.equal(dockRevealProgress("bottom",30,-30),0);
 assert.equal(dockRevealProgress("invalid",0,-50),0);
});
test("preview is inert and cancellable, and pointer motion is disabled for reduced motion",()=>{
 assert.ok(hook.includes('window.matchMedia("(prefers-reduced-motion: reduce)").matches'));
 assert.ok(hook.includes('gripSuppress.current=g.moved||Math.hypot(dx,dy)>=8'));
 assert.ok(hook.includes('onLostPointerCapture(){if(gripStart.current)'));
 assert.ok(hook.includes('useLayoutEffect(()=>{if(!collapsed)clearGripPreview()}'));
 assert.ok(css.includes('[data-collapsed=true][data-dock-revealing] > :is(.mobile-nav-pill,.mobile-nav-search)'));
 assert.ok(css.includes('visibility:visible;transition:none!important;pointer-events:none!important'));
});
test("collapsed grip has a transparent center and retains a generous hit area",()=>{
 const normal=css.match(/\.public-app \.mobile-tab-bar > \.mobile-dock-reveal > span\{([^}]+)\}/)?.[1];
 const glass=css.match(/\.public-app\[data-nav-glass=on\] \.mobile-tab-bar > \.mobile-dock-reveal > span\{([^}]+)\}/)?.[1];
 assert.ok(normal?.includes("background:transparent"));
 assert.ok(glass?.includes("background:transparent"));
 assert.ok(css.includes("min-width:72px;width:72px;height:44px;min-height:44px"));
 assert.ok(css.includes("@media(prefers-reduced-transparency:reduce),(prefers-contrast:more)"));
});

test("grip crossfades into the navigation with a gentle spring and remains untabbable when expanded",()=>{
 assert.ok(bar.includes('aria-hidden={!dock.collapsed||undefined} tabIndex={dock.collapsed?0:-1}'));
 assert.ok(bar.includes('className="mobile-dock-reveal-rim"'));
 assert.ok(css.includes('transform 330ms cubic-bezier(.16,1,.28,1)'));
 assert.ok(css.includes('linear(0,.075,.206,.365'));
 assert.ok(css.includes('background:var(--pm-orbit,transparent)'));
});
