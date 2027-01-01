import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const bar=read("src/components/MobileTabBar.jsx"),hook=read("src/hooks/useMobileDockPosition.js"),css=read("src/components/mobile-dock-position.css"),collapse=read("src/components/mobile-dock-collapse.css"),settings=read("src/components/NavigationSettings.jsx"),clear=read("src/hooks/useContentClearance.js");
test("live bar wires account edge to reveal; search stays at bottom",()=>{
 assert.ok(bar.includes('data-mobile-edge={position.edge}'));
 assert.ok(bar.includes('edge:position.edge'));
 assert.ok(bar.includes("useMobileDockRelocation"));
 assert.ok(bar.includes('public:phone-nav-collapse:v1:'));
 assert.ok(hook.includes('public:phone-nav-edge:v1:'));
 assert.ok(hook.includes('searchExpanded:expanded'));
});
test("grip drag never commandeers ordinary tab or profile; direct control has settings alternative",()=>{
 assert.ok(bar.includes('data-mobile-dock-reveal className="mobile-dock-reveal"'));
 assert.ok(bar.includes('{...relocation.gripHandlers}'));
 assert.ok(!bar.includes('aria-label="Move navigation"'));
 assert.ok(!bar.includes('mobile-dock-brand'));
 assert.ok(bar.includes('profilePress.handlers'));
 assert.ok(hook.includes('RAIL_PICKUP_MS'));
 assert.ok(hook.includes('window.addEventListener("pointermove",move,true)'));
 assert.ok(hook.includes('cur.dock.gripHandlers.onPointerDown(e)'));
 assert.ok(hook.includes('latest.current.dock.gripHandlers.onPointerUp(p)'));
 assert.ok(hook.includes('position.setPosition(next)'));
 assert.ok(settings.includes("mobileEdges.includes(edge)"));
 assert.ok(settings.includes("mobile?onMobilePositionChange(edge):setRailPosition(edge)"));
});
test("both panes rotate, collapse in their edge direction and keep finger-sized grip",()=>{
 assert.ok(css.includes('grid-template-columns:1fr!important'));
 assert.ok(css.includes('height:48px;min-height:48px'));
 assert.ok(css.includes('width:44px;min-width:44px;height:72px;min-height:72px'));
 assert.ok(collapse.includes('--dock-hide-x:-70%;--dock-hide-y:0%'));
 assert.ok(collapse.includes('--dock-hide-x:70%;--dock-hide-y:0%'));
 assert.ok(collapse.includes('--dock-hide-y:-70%'));
 assert.ok(css.includes('--pm-edge-x:calc(100% - var(--pm-cross))'));
 assert.ok(hook.includes('nav.style.translate=offset.x'));
 assert.ok(css.includes('width:7px!important;height:39px!important'));
 assert.ok(css.includes('opacity:0!important;visibility:hidden!important;transition:none!important;pointer-events:none!important'));
 assert.ok(css.includes('opacity:1!important;visibility:visible!important'));
 assert.ok(hook.includes('keepCollapsedForRelocation(next)'));
});
test("top and side nav do not count as bottom content obstruction",()=>{
 assert.ok(clear.includes("element.dataset.mobileDocked==='bottom'"));
 assert.ok(clear.includes("'data-docked','data-mobile-docked'"));
 assert.ok(!css.includes(".app-content"));
});
