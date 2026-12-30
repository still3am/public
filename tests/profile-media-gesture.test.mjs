import test from "node:test";
import assert from "node:assert/strict";
import {cropGeometry} from "../src/lib/profileCrop.js";
import {normalizedCrop,startCropGesture,moveCropGesture} from "../src/lib/profileCropGestures.js";
import {profileMediaKind,mediaRectVisible,profileMediaCanAnimate,fallbackPoster} from "../src/lib/profileMediaPresentation.js";
const r={left:100,top:50,width:400,height:200},image={width:1200,height:900};
test("pinch keeps image point under moving midpoint and respects geometry",()=>{
 const crop={zoom:2,x:0,y:0,rotation:0},p=[{x:240,y:120},{x:320,y:180}],g=startCropGesture(p,crop,r,image);
 const next=moveCropGesture(g,[{x:210,y:100},{x:350,y:210}],r);
 const g0=cropGeometry(image.width,image.height,r.width,r.height,crop),g1=cropGeometry(image.width,image.height,r.width,r.height,next),ratio=g1.scale/g0.scale;
 assert.ok(Math.abs((280-100-g0.cx)*ratio-(280-100-g1.cx))<1e-6);
 assert.ok(Math.abs((150-50-g0.cy)*ratio-(155-50-g1.cy))<1e-6);
 assert.ok(next.zoom>2&&next.zoom<=4);
});
test("stale viewport or changed pointer count cannot apply; rebasing is continuous",()=>{
 const crop=normalizedCrop({zoom:2,x:0,y:0,rotation:90});
 const g=startCropGesture([{x:250,y:150}],crop,r,image);
 const n=moveCropGesture(g,[{x:280,y:140}],r);
 assert.ok(n.x>0&&n.y<0);
 assert.equal(moveCropGesture(g,[{x:280,y:140}],{...r,width:401.5}),null);
 assert.equal(moveCropGesture(g,[{x:280,y:140},{x:310,y:170}],r),null);
 const rebased=startCropGesture([{x:280,y:140}],n,r,image);
 assert.ok(Math.abs(moveCropGesture(rebased,[{x:280,y:140}],r).x-n.x)<1e-9);
});
test("bounded crop always fills desktop, mobile and circle even on extreme gestures",()=>{
 for(const rotation of [0,90,180,270])for(const [w,h] of [[450,100],[370,200],[300,300]]){
  const rect={left:0,top:0,width:w,height:h};
  const crop=normalizedCrop({zoom:8,x:5,y:-6,rotation});
  assert.equal(crop.zoom,4);assert.equal(crop.x,1);assert.equal(crop.y,-1);
  const g=startCropGesture([{x:100,y:100}],crop,rect,image);
  const n=moveCropGesture(g,[{x:-900,y:1000}],rect),geo=cropGeometry(image.width,image.height,w,h,n);
  const [iw,ih]=rotation%180?[image.height,image.width]:[image.width,image.height];
  assert.ok(geo.cx-iw*geo.scale/2<=.001&&geo.cx+iw*geo.scale/2>=w-.001&&geo.cy-ih*geo.scale/2<=.001&&geo.cy+ih*geo.scale/2>=h-.001);
 }
});
test("only one media kind and motion requires actual visible intersection",()=>{
 assert.equal(profileMediaKind("clip","gif"),"video");assert.equal(profileMediaKind("","gif"),"gif");assert.equal(profileMediaKind("",""),"poster");
 const state={motion:true,active:true,reduced:false,intersecting:true,visible:true,failed:false};assert.equal(profileMediaCanAnimate(state),true);
 for(const property of ["motion","active","intersecting","visible"])assert.equal(profileMediaCanAnimate({...state,[property]:false}),false);
 for(const property of ["reduced","failed"])assert.equal(profileMediaCanAnimate({...state,[property]:true}),false);
 assert.equal(mediaRectVisible({width:40,height:40,left:1100,right:1140,top:2,bottom:42},1000,800),false);
 assert.equal(mediaRectVisible({width:40,height:40,left:950,right:990,top:2,bottom:42},1000,800),true);
 assert.equal(mediaRectVisible({width:0,height:40,left:10,right:10,top:2,bottom:42},1000,800),false);
});
test("choose other available poster once only",()=>{
 const data={mode:"preferred",poster:"desktop",mobile:"mobile",mobileViewport:true};
 assert.equal(fallbackPoster(data),"desktop");
 assert.equal(fallbackPoster({...data,mobileViewport:false}),"mobile");
 assert.equal(fallbackPoster({...data,mode:"desktop"}),null);assert.equal(fallbackPoster({...data,mobile:"desktop"}),null);
});
