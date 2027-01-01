import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("native Moments header owns its original tap-to-reveal; no extra grip or gesture interception",()=>{
 const app=read("src/App.jsx"),layer=read("src/components/moments/MomentsDock.jsx"),css=read("src/components/moments/moments-dock.css");
 assert.equal((app.match(/element={<MomentsRoute \/>}/g)||[]).length,2);
 assert.ok(app.includes("<Moments/><MomentsDock/>"));
 assert.ok(!layer.includes("createPortal")&&!layer.includes("useMobileDockCollapse")&&!layer.includes("public-moments-grip"));
 assert.ok(!layer.includes('addEventListener("pointerdown"')&&!layer.includes("toggleAttribute"));
 assert.ok(!css.includes("data-dock-revealing")&&!css.includes("data-collapsed")&&!css.includes("public-moments-grip"));
 assert.ok(!css.includes('Show Moments controls'));
 assert.ok(layer.includes("observer.disconnect()"));
});
test("scope icons preserve accessible names, selected action, and original pill centering",()=>{
 const layer=read("src/components/moments/MomentsDock.jsx"),css=read("src/components/moments/moments-dock.css");
 assert.ok(layer.includes('["discover","discover"],["following","following"],["mine","mine"]'));
 assert.ok(layer.includes('mark(control,"aria-label",label)'));
 assert.ok(css.includes("width:44px;height:44px;min-height:44px"));
 assert.ok(css.includes("position:absolute;inset:50% auto auto 50%;transform:translate(-50%,-50%)"));
 assert.ok(css.includes("translateX(calc(var(--moment-scope-index) * 46px))"));
 assert.ok(!css.includes("data-moments-tablet-window"));
});
test("back and create keep their native actions and the same clear neutral Halo",()=>{
 const layer=read("src/components/moments/MomentsDock.jsx"),css=read("src/components/moments/moments-dock.css"),glass=read("src/components/NavigationGlass.jsx"),orbit=read("src/components/navigation-orbit.css");
 assert.ok(layer.includes('header.querySelector(".moment-primary")'));
 assert.ok(layer.includes('reels.querySelector(".reels-back")'));
 assert.ok(orbit.includes('[data-public-moments-action])::before'));
 assert.ok(css.includes("background:transparent!important;background-image:none!important"));
 assert.ok(css.includes("background:var(--pm-orbit,transparent)"));
 assert.ok(css.includes("prefers-reduced-transparency:reduce"));
 assert.ok(glass.includes('header.getAttribute("aria-hidden")==="true"'));
 assert.ok(!layer.includes("useColorPalette")&&!layer.includes("setInterval"));
});
