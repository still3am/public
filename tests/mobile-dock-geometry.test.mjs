import test from "node:test";
import assert from "node:assert/strict";
import { mobileDockBounds, mobileDockEligibleEdges, normalizeMobileDockEdge, effectiveMobileDockEdge, selectMobileDockEdge, mobileDockLanding, mobileDockDrag,mobileDockGripIntent,mobileDockRailSize } from "../src/lib/mobileDockGeometry.js";
const h={width:350,height:64},v={width:60,height:290};
const portrait=mobileDockBounds({width:390,height:844,safe:{top:47,bottom:34},playerHeight:72});
const landscape=mobileDockBounds({width:748,height:428,safe:{left:24,right:24,top:10,bottom:15},playerHeight:64});
test("portrait offers four edges when the whole rail fits; safe areas remain clear",()=>{
  assert.deepEqual(mobileDockEligibleEdges(portrait,h,v),["bottom","top","left","right"]);
  assert.equal(mobileDockLanding("top",portrait,h).top,57);
  assert.equal(mobileDockLanding("bottom",portrait,h).top+64,800);
});
test("sides are allowed only when the measured full rail and player fit",()=>{
  assert.deepEqual(mobileDockEligibleEdges(landscape,h,v),["bottom","top","left","right"]);
  assert.deepEqual(mobileDockEligibleEdges({...landscape,usableBottom:landscape.top+260},h,v),["bottom","top"]);
  assert.deepEqual(mobileDockEligibleEdges(landscape,h,{width:100,height:290}),["bottom","top"]);
});
test("search and keyboard return temporarily to the established bottom field",()=>{
  assert.equal(effectiveMobileDockEdge("left",["bottom","left"],{searchExpanded:true}),"bottom");
  assert.deepEqual(mobileDockEligibleEdges({...landscape,keyboard:true},h,v),["bottom"]);
  assert.equal(effectiveMobileDockEdge("left",["bottom","top"]),"bottom");
  assert.equal(effectiveMobileDockEdge("left",["bottom","left"]),"left");
  assert.equal(normalizeMobileDockEdge("bad"),"bottom");
});
test("magnetic edge changes resist center jitter and never select unavailable sides",()=>{
  const edges=mobileDockEligibleEdges(portrait,h,{width:60,height:999});
  assert.equal(selectMobileDockEdge({x:200,y:420},portrait,edges,"bottom",60),"bottom");
  assert.equal(selectMobileDockEdge({x:14,y:60},portrait,edges,"bottom"),"top");
  assert.equal(selectMobileDockEdge({x:375,y:795},portrait,edges,"top"),"bottom");
  assert.equal(selectMobileDockEdge({x:30,y:220},landscape,mobileDockEligibleEdges(landscape,h,v),"bottom"),"left");
  assert.equal(selectMobileDockEdge({x:700,y:220},landscape,mobileDockEligibleEdges(landscape,h,v),"left"),"right");
  assert.equal(selectMobileDockEdge({x:NaN,y:100},portrait,edges,"top"),"top");
});
test("side placement cannot collide with the mini-player or notch",()=>{
  const left=mobileDockLanding("left",landscape,v),right=mobileDockLanding("right",landscape,v);
  assert.equal(left.left,34);
  assert.equal(right.left+right.width,landscape.right);
  assert.ok(left.top>=landscape.top && left.top+left.height<=landscape.usableBottom);
});
test("drag tracks the actual finger grip and is bounded",()=>{
  assert.deepEqual(mobileDockDrag({x:160,y:300},{x:.25,y:.5},{width:250,height:64},portrait),{left:97.5,top:268});
  assert.deepEqual(mobileDockDrag({x:-999,y:-999},{x:.25,y:.5},h,portrait),{left:10,top:57});
  assert.deepEqual(mobileDockDrag({x:999,y:999},{x:.25,y:.5},h,portrait),{left:30,top:736});
});
test("tiny or invalid viewport degrades safely",()=>{
  const small=mobileDockBounds({width:130,height:160,safe:{left:90,right:70},playerHeight:999});
  assert.deepEqual(mobileDockEligibleEdges(small,h,v),["bottom"]);
  assert.ok(mobileDockLanding("bottom",small,h).width>=0);
  assert.ok(mobileDockLanding("bottom",small,h).height>=0);
});
 test("portrait rail fits with five full 48px tabs; short displays fall back",()=>{
 const rail=mobileDockRailSize(5);assert.deepEqual(rail,{width:60,height:318});
 assert.deepEqual(mobileDockEligibleEdges(portrait,h,rail),["bottom","top","left","right"]);
 assert.deepEqual(mobileDockEligibleEdges({...portrait,usableBottom:portrait.top+240},h,rail),["bottom","top"]);
 });
 test("stationary hold relocates but immediate movement is a reveal",()=>{
 assert.equal(mobileDockGripIntent({elapsed:100,dx:0,dy:-20}),"reveal");
 assert.equal(mobileDockGripIntent({elapsed:359,dx:3,dy:4}),"waiting");
 assert.equal(mobileDockGripIntent({elapsed:360,dx:3,dy:4}),"relocate");
 assert.equal(mobileDockGripIntent({elapsed:500,dx:100,dy:90,held:true}),"relocate");
 });
