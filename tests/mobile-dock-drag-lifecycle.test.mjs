import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const shared=read("src/lib/railDragGeometry.js").replace(/\bexport /g,"");
const code=read("src/hooks/useMobileDockPosition.js").split("export function useMobileDockRelocation")[1];
const source=shared+"\nconst reduced=()=>window.matchMedia('').matches;\nfunction useMobileDockRelocation"+code+"\nreturn useMobileDockRelocation;";
function target(){
 const listeners=new Map();return {
  addEventListener(type,fn){if(!listeners.has(type))listeners.set(type,new Set());listeners.get(type).add(fn)},
  removeEventListener(type,fn){listeners.get(type)?.delete(fn)},
  fire(type,fields={}){for(const fn of [...(listeners.get(type)??[])])fn({type,cancelable:true,preventDefault(){},...fields})},
  dispatchEvent(){},matchMedia(){return {matches:false}}
 };
}
function fixture({collapsed=false,edges=["bottom","top","left","right"]}={}){
 const window=target(),document=target(),handle=target(),captured=new Set(),timers=new Map(),frames=new Map();
 let i=0,commits=[],gestures=[],kept=[],reveal=0;
 handle.setPointerCapture=id=>captured.add(id);handle.hasPointerCapture=id=>captured.has(id);
 handle.releasePointerCapture=id=>{captured.delete(id);handle.fire("lostpointercapture",{pointerId:id})};
 const el={dataset:{mobileEdge:"bottom",mobileDocked:"bottom"},style:{translate:""},isConnected:true,
  getBoundingClientRect(){
   const side=this.dataset.mobileEdge==="left"||this.dataset.mobileEdge==="right";
   const [x,y]=this.style.translate.split(" ").map(parseFloat);
   const left=side?(this.dataset.mobileEdge==="left"?12:318):12;
   const top=side?220:this.dataset.mobileEdge==="top"?50:750;
   return {left:left+(x||0),top:top+(y||0),width:side?60:366,height:side?366:64};
  },
  animate(){return {playState:"running",pause(){this.playState="paused"},play(){this.playState="running"},cancel(){this.playState="idle";this.oncancel?.()}}}
 };
 handle.getBoundingClientRect=()=>{
  const r=el.getBoundingClientRect(),edge=el.dataset.mobileEdge,side=edge==="left"||edge==="right";
  return side?{left:edge==="left"?r.left:r.left+r.width-44,top:r.top+(r.height-72)/2,width:44,height:72}:{left:r.left+(r.width-72)/2,top:edge==="top"?r.top:r.top+r.height-44,width:72,height:44};
 };
 const geometry={edges,bounds:{left:12,top:50,right:378,bottom:814}};
 const position={edge:"bottom",geometry,getGeometry:{current:()=>geometry},setPosition(edge){commits.push(edge);el.dataset.mobileDocked=edge;return true}};
 const dock={collapsed,reveal(){reveal++},keepCollapsedForRelocation(edge){kept.push(edge)},gripHandlers:{onPointerDown(){gestures.push("down")},onPointerMove(){gestures.push("move")},onPointerUp(){gestures.push("up")},onPointerCancel(){gestures.push("cancel")},onClick(){gestures.push("click")}}};
 const hook=new Function("window","document","innerWidth","setTimeout","clearTimeout","requestAnimationFrame","cancelAnimationFrame","useRef","useEffect","flushSync","Event",source)(window,document,390,
  fn=>{const id=++i;timers.set(id,fn);return id},id=>timers.delete(id),fn=>{const id=++i;frames.set(id,fn);return id},id=>frames.delete(id),value=>({current:value}),()=>{},fn=>fn(),class {constructor(type){this.type=type}});
 const h=hook({navRef:{current:el},position,dock,blocked:false,route:"/"});
 const press=()=>{const pick=h.gripHandlers;pick.onPointerDown({isPrimary:true,button:0,pointerId:7,clientX:195,clientY:780,currentTarget:handle});return pick};
 const flush=map=>{for(const [id,fn] of [...map]){map.delete(id);fn()}};
 return {el,h,press,window,handle,captured,commits,gestures,kept,timers,frames,flushTimers:()=>flush(timers),flushFrames:()=>flush(frames),reveal:()=>reveal};
}
test("Holding the clear grip moves only the handle, rotates, and persists only on release",()=>{
 const f=fixture({collapsed:true}),p=f.press();f.flushTimers();
 f.window.fire("pointermove",{pointerId:7,clientX:20,clientY:350,pointerType:"touch"});f.flushFrames();
 assert.equal(f.el.dataset.dockDragging,"true");assert.equal(f.el.dataset.mobileEdge,"left");assert.equal(f.el.dataset.mobileDocked,"bottom");
 f.window.fire("pointerup",{pointerId:7,clientX:20,clientY:350});assert.deepEqual(f.commits,["left"]);assert.deepEqual(f.kept,["left"]);assert.equal(f.reveal(),0);assert.equal(f.el.dataset.dockDragging,undefined);assert.equal(f.captured.size,0);
 p.onClick({detail:1,preventDefault(){},stopPropagation(){}});assert.ok(!f.gestures.includes("click"));
});
test("collapsed grip short pull reveals, stationary hold moves clear grip",()=>{
 let f=fixture({collapsed:true});f.press();
 f.window.fire("pointermove",{pointerId:7,clientX:195,clientY:735,pointerType:"touch"});f.flushTimers();
 assert.equal(f.el.dataset.dockDragging,undefined);
 f.window.fire("pointerup",{pointerId:7,clientX:195,clientY:735});assert.deepEqual(f.gestures,["down","move","up"]);assert.deepEqual(f.commits,[]);
 f=fixture({collapsed:true});f.press();f.flushTimers();assert.equal(f.el.dataset.dockDragging,"true");
 f.window.fire("pointermove",{pointerId:7,clientX:370,clientY:360,pointerType:"touch"});f.flushFrames();assert.equal(f.el.dataset.mobileEdge,"right");
 f.window.fire("pointerup",{pointerId:7,clientX:370,clientY:360});assert.deepEqual(f.commits,["right"]);assert.deepEqual(f.kept,["right"]);assert.equal(f.reveal(),0);
});
test("cancellation or lost capture restores old edge without storing anything",()=>{
 const f=fixture();f.press();f.flushTimers();f.window.fire("pointermove",{pointerId:7,clientX:25,clientY:350,pointerType:"touch"});f.flushFrames();
 f.handle.fire("lostpointercapture",{pointerId:7});assert.equal(f.el.dataset.mobileEdge,"bottom");assert.deepEqual(f.commits,[]);assert.equal(f.el.dataset.dockDragging,undefined);assert.equal(f.captured.size,0);
});
test("single-edge small viewport still permits basic grip reveal",()=>{
 const f=fixture({collapsed:true,edges:["bottom"]});f.press();f.flushTimers();
 f.window.fire("pointermove",{pointerId:7,clientX:195,clientY:738,pointerType:"touch"});
 f.window.fire("pointerup",{pointerId:7,clientX:195,clientY:738});assert.deepEqual(f.gestures,["down","move","up"]);assert.deepEqual(f.commits,[]);
});
