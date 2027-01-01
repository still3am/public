import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {winterDefault,snowPreference,snowCount,makeSnowflake,advanceSnowflake} from "../src/lib/winterSnow.js";
test("winter is enabled by default December and January, switch is available year round",()=>{
 assert.equal(winterDefault(new Date(2027,0,1)),true);assert.equal(winterDefault(new Date(2027,11,1)),true);
 assert.equal(winterDefault(new Date(2027,5,1)),false);
 assert.equal(snowPreference("off",new Date(2027,0,1)),false);assert.equal(snowPreference("on",new Date(2027,5,1)),true);
});
test("density bounded for phone, tablet and huge displays",()=>{
 assert.ok(snowCount(390,844)>=20);assert.ok(snowCount(1024,1366)>snowCount(390,844));
 assert.equal(snowCount(10000,10000),120);assert.equal(snowCount(0,900),0);assert.equal(snowCount(NaN,800),0);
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
