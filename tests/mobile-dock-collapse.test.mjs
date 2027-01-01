import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {initialDockCollapse,mobileDockCollapseStep as step,isInwardDockSwipe,resetDockCollapseTravel,dockRevealProgress,dockScrollIntentMatches,dockScrollDirection,dockHideProgress,isOutwardDockSwipe} from "../src/lib/mobileDockCollapse.js";
const advance=(state,delta,extra={})=>step(state,{delta,scrollTop:200,...extra});
test("forward scroll hides after deliberate distance, deliberate reverse restores without jitter",()=>{
 let s=initialDockCollapse();
 s=advance(s,20);s=advance(s,25);assert.equal(s.collapsed,false);
 s=advance(s,10);assert.equal(s.collapsed,true);
 s=advance(s,-12);assert.equal(s.collapsed,true);
 s=advance(s,-12);assert.equal(s.collapsed,true);
 s=advance(s,-20);assert.equal(s.collapsed,false);
});
test("jitter and inertial scroll cannot trigger collapse",()=>{
 let s=initialDockCollapse();
 for(let i=0;i<30;i++){s=advance(s,8);s=advance(s,-8)}
 assert.equal(s.collapsed,false);
 assert.equal(advance(s,100,{intentional:false}).collapsed,false);
});
test("top, modal and programmatic scroll preserve collapsed state; explicit disable resets",()=>{
 const s=advance(initialDockCollapse(),60);assert.equal(s.collapsed,true);
 for(const conditions of [{scrollTop:0},{blocked:true},{intentional:false}])assert.equal(advance(s,9,conditions).collapsed,true);
 for(const conditions of [{enabled:false},{reset:true}])assert.deepEqual(advance(s,9,conditions),initialDockCollapse());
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
 assert.ok(hook.includes('useLayoutEffect(()=>{if(!collapsed)clearGripPreview();else clearHidePreview()}'));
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

 test("reverse scroll must match current deliberate input and relocation cooldown",()=>{
 assert.equal(dockScrollDirection(1,-20),-1);assert.equal(dockScrollDirection(20,3),0);assert.equal(dockScrollDirection(0,.5),0);
 assert.equal(dockScrollIntentMatches(-45,-1,500,200),true);
 assert.equal(dockScrollIntentMatches(-45,1,500,200),false);
 assert.equal(dockScrollIntentMatches(-45,-1,200,200),false);
 assert.equal(dockScrollIntentMatches(-45,-1,500,200,400),false);
 assert.equal(dockScrollIntentMatches(55,1,500,200,400),true);
 });
 test("focus and resize suspend; search alone temporarily shows controls without resetting grip",()=>{
 assert.ok(hook.includes('const shown=!forceOpen&&collapsed;'));
 assert.ok(bar.includes('forceOpen:expanded'));
 assert.ok(hook.includes('if(previousEnabled.current&&!enabled)reveal();'));
 assert.ok(hook.includes('const suspend=()=>{stopIntent();clearGripPreview();}'));
 assert.ok(hook.includes('if(navRef.current?.contains(event.target)&&event.target.matches?.(":focus-visible"))reveal();'));
 assert.ok(hook.includes('window.addEventListener("resize",suspend)'));
 assert.ok(hook.includes('document.addEventListener("visibilitychange",suspend)'));
 assert.ok(hook.includes('suppressRevealUntil.current=clock()+420'));
 assert.ok(!hook.includes("stopAndReveal"));
 });

 test("outward swipes mirror inward pulls on all four edges without stealing diagonals",()=>{
 assert.equal(isOutwardDockSwipe("bottom",0,36),true);
 assert.equal(isOutwardDockSwipe("top",0,-36),true);
 assert.equal(isOutwardDockSwipe("left",-36,0),true);
 assert.equal(isOutwardDockSwipe("right",36,0),true);
 assert.equal(isOutwardDockSwipe("bottom",0,-36),false);
 assert.equal(isOutwardDockSwipe("left",-40,40),false);
 assert.equal(isOutwardDockSwipe("right",20,0),false);
 assert.equal(dockHideProgress("bottom",0,27),.5);
 });
 test("manual hide uses the expanded dock only, keeps pointer clicks safe, and scrubs to grip",()=>{
 assert.ok(bar.includes('{...dock.navHandlers}'));
 assert.ok(hook.includes('shown||blocked||forceOpen||!e.target.closest'));
 assert.ok(hook.includes('isOutwardDockSwipe(g.edge,dx,dy,hideSwipeThreshold)'));
 assert.ok(hook.includes('clock()<hideSuppressUntil.current'));
 assert.ok(css.includes('data-collapsed=false][data-dock-hiding]'));
 assert.ok(css.includes('opacity:var(--public-dock-hide-progress,0)'));
 assert.ok(css.includes('touch-action:pan-x'));assert.ok(css.includes('touch-action:pan-y'));
 });
