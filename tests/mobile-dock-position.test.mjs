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
 assert.ok(bar.includes('{...grip}'));
 assert.ok(bar.includes('profilePress.handlers'));
 assert.ok(hook.includes('MOBILE_DOCK_HOLD_MS'));
 assert.ok(hook.includes('dock.gripHandlers.onPointerDown(event)'));
 assert.ok(hook.includes('dock.gripHandlers.onPointerUp(event)'));
 assert.ok(hook.includes('position.setPosition(requested)'));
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
 assert.ok(css.includes('translate3d(var(--mobile-dock-drag-x'));
});
test("top and side nav do not count as bottom content obstruction",()=>{
 assert.ok(clear.includes("element.dataset.mobileEdge==='bottom'"));
 assert.ok(clear.includes("'data-docked','data-mobile-edge'"));
 assert.ok(!css.includes(".app-content"));
});
