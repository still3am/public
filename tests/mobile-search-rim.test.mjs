import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const css=readFileSync(new URL("../src/components/navigation-orbit.css",import.meta.url),"utf8");
const glass=readFileSync(new URL("../src/components/NavigationGlass.jsx",import.meta.url),"utf8");
const shared=":is(.mobile-nav-pill,.mobile-nav-search,.mobile-search-home,.mobile-search-field,.desktop-page-search,.reels-tabs[data-public-moments-tabs],[data-public-moments-action],.mobile-dock-reveal-rim,aside.public-mini-rail[data-edge])";
test("round Search and Return use the same original orbit and tail rules as navigation",()=>{
 assert.equal(css.split(shared).length-1,5);
 assert.ok(css.includes(shared+"::before"));
 assert.ok(css.includes("animation:pm-edge-lap 7.6s linear infinite"));
 assert.ok(css.includes("--pm-silk-lap:mod(var(--pm-lap) - 0.085, 2)"));
});
test("same measured radius and activity lifecycle for search and nav",()=>{
 assert.ok(glass.includes('const rimSelector=".glass-sample,.mobile-nav-pill,.mobile-nav-search,.mobile-search-home,.mobile-search-field,.desktop-page-search,.reels-tabs[data-public-moments-tabs],[data-public-moments-action],.mobile-dock-reveal-rim,aside.public-mini-rail[data-edge]"'));
 assert.ok(glass.includes('sizing?.observe(el,{box:"border-box"});wakeRim(el)'));
 assert.ok(css.includes(shared+"[data-pm-halo-active]::before"));
 assert.ok(css.includes("data-public-motion-paused] .public-app[data-nav-glass=on] :is(aside.public-mini-rail[data-edge],.mobile-nav-pill,.mobile-nav-search,.mobile-search-home,.mobile-search-field,.desktop-page-search,.reels-tabs[data-public-moments-tabs],[data-public-moments-action],.mobile-dock-reveal-rim)::before"));
});
test("round lighting follows its smaller radius instead of overlighting the whole button",()=>{
 assert.ok(css.includes("--halo-axis:circle calc(var(--r-edge) * 1.18)"));
 assert.ok(css.includes("--halo-end:circle calc(var(--r-edge) * .80)"));
 assert.ok(css.includes("var(--halo-wake-axis,circle 137px)"));
});
test("high contrast and reduced transparency continue to disable rim effect",()=>{
 assert.ok(css.includes(shared+"::before{content:none!important;animation:none!important}"));
 assert.ok(css.includes("@media(prefers-reduced-motion:no-preference)"));
});
test("collapsed grip shares bounded rim orbit and scaled lighting",()=>{
 assert.ok(css.includes("--halo-axis:ellipse 13px 5px"));
 assert.ok(css.includes("mobile-dock-reveal-rim)::before"));
 assert.ok(glass.includes('if(grip){if(surface)clear();wakeRim(grip);return;}'));
 assert.ok(glass.includes('getComputedStyle(el).visibility!=="hidden"'));
});

test("grip animates immediately on each collapse, runs two quick laps, and pauses when hidden",()=>{
 assert.ok(glass.includes('if(visibleGrip!==el)wakeRim(el)'));
 assert.ok(glass.includes('halo.pulse(el,isGrip(el)?4800:undefined)'));
 assert.ok(glass.includes('if(isGrip(el)&&!gripIsCollapsed(el))return false;'));
 assert.ok(css.includes('animation-duration:2.4s'));
 assert.ok(css.includes('animation:pm-grip-halo-sweep 2.4s linear infinite'));
});


test("the two main panes wake on every reveal and stop while fully collapsed",()=>{
 assert.ok(glass.includes('if(!visibleMobilePanes.has(el))wakeRim(el)'));
 assert.ok(glass.includes('visibleMobilePanes=nextMobilePanes'));
 assert.ok(glass.includes('halo.prune(el=>el.isConnected&&el.matches(selector)&&!reduced.matches&&rimIsVisible(el))'));
 assert.ok(glass.includes('"data-collapsed","data-dock-revealing"'));
 const helper=glass.slice(glass.indexOf('const gripIsCollapsed='),glass.indexOf('const wakeRim='));
 const make=(kind,collapsed,revealing,visibility="visible",dragging=false)=>({matches:s=>s.split(',').includes(kind),closest:()=>({dataset:{collapsed:String(collapsed),dockDragging:String(dragging)},hasAttribute:key=>key==="data-dock-revealing"&&revealing}),visibility});
 const visible=new Function('isGrip','getComputedStyle',helper+'return rimIsVisible;')(el=>el.matches('.mobile-dock-reveal-rim'),el=>({visibility:el.visibility}));
 for(const pane of ['.mobile-nav-pill','.mobile-nav-search']){
  assert.equal(visible(make(pane,false,false)),true);
  assert.equal(visible(make(pane,true,false)),false);
  assert.equal(visible(make(pane,true,true)),true);
  assert.equal(visible(make(pane,true,false,"visible",true)),false);
  assert.equal(visible(make(pane,false,false,'hidden')),false);
 }
 assert.equal(visible(make('.mobile-dock-reveal-rim',true,false)),true);
 assert.equal(visible(make('.mobile-dock-reveal-rim',false,false)),false);
 assert.equal(visible(make('.mobile-dock-reveal-rim',true,false,"visible",true)),true);
});

test("Search page fields participate in the shared halo on focus, typing and reveal",()=>{
 assert.ok(glass.includes('event.target.closest?.(".mobile-search-field,.desktop-page-search")'));
 assert.ok(glass.includes('window.addEventListener("input",wakeSearch,{passive:true})'));
 assert.ok(glass.includes('window.removeEventListener("input",wakeSearch)'));
 assert.ok(glass.includes('if(newlyVisible)wakeRim(el,false)'));
 assert.ok(css.includes(shared+"::before"));
});
