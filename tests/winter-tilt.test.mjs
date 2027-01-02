import test from "node:test";import assert from "node:assert/strict";import {readFileSync} from "node:fs";
import {makeSnowflake,advanceSnowflake,advancePowder,stirSnow} from "../src/lib/winterSnow.js";
test("snow never uses device orientation or requests motion permission",()=>{
 const s=readFileSync(new URL("../src/components/home/WinterSnow.jsx",import.meta.url),"utf8");
 assert.doesNotMatch(s,/DeviceOrientation|deviceorientation|orientationchange|winterTilt|requestSnowOrientation|Enable snow tilt|onMotionAvailable|motionPermission/);
 assert.match(s,/aria-label="Snow animation"/);assert.match(s,/Sw(i|I)pe to push snow/);assert.match(s,/pointermove/);assert.match(s,/touchmove/);
});
test("legacy tilt arguments no longer affect flakes or powder",()=>{
 const a=makeSnowflake(390,844,()=>.5),b={...a};advanceSnowflake(a,.1,390,844,{x:1,y:.7,lean:1});advanceSnowflake(b,.1,390,844,{x:-1,y:1.15,lean:-1});assert.deepEqual(a,b);
 const x={x:0,y:0,vx:1,vy:2,age:0,life:1},y={...x};advancePowder(x,.1,{x:1});advancePowder(y,.1,{x:-1});assert.deepEqual(x,y);
});
test("snow still responds to touch and pointer motion",()=>{const f=makeSnowflake(390,844,()=>.5);const a={...f};assert.equal(stirSnow([f],f.x,f.y,20,0),1);advanceSnowflake(f,.1,390,844);advanceSnowflake(a,.1,390,844);assert.ok(f.x>a.x);});
