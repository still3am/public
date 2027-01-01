import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
const load=async(path,stubs)=>{
 const source=fs.readFileSync(path,'utf8');
 const parsed=ts.createSourceFile(path,source,ts.ScriptTarget.Latest,true,path.endsWith('.jsx')?ts.ScriptKind.JSX:ts.ScriptKind.JS);
 assert.equal(parsed.parseDiagnostics.length,0,path);
 const code=ts.transpileModule(stubs+"\n"+source.replace(/^import[^;]+;/gm,""),{compilerOptions:{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
 return import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));
};
const glass=await load("src/components/NavigationGlass.jsx","");
assert.equal(glass.glassDensity(0),1);
assert.equal(glass.glassStyle(55)["--pm-glass-alpha"],".460".padStart(5,"0"));
assert.ok(glass.glassOpacity(glass.glassDensity(15))<.74,"15% must sample the underlying background");
assert.ok(glass.glassOpacity(glass.glassDensity(100))<.001);
for(let i=1;i<=100;i++)assert.ok(glass.glassDensity(i)<=glass.glassDensity(i-1),"transparency always increases");
assert.match(fs.readFileSync("src/components/NavigationGlass.jsx","utf8"),/glassOpacity\(parseFloat\(getComputedStyle\(el\)/);
globalThis.__rail={edge:"left",commits:[],settles:0};
globalThis.window=new EventTarget();
window.matchMedia=()=>({matches:false});
window.addEventListener("public:rail-motion-settled",()=>globalThis.__rail.settles++);
globalThis.document=new EventTarget();document.hidden=false;
globalThis.innerWidth=1366;globalThis.innerHeight=900;
const originalTimeout=globalThis.setTimeout,originalClear=globalThis.clearTimeout;
let counter=0,timers=new Map(),frames=new Map();
globalThis.setTimeout=fn=>{const id=++counter;timers.set(id,fn);return id;};
globalThis.clearTimeout=id=>timers.delete(id);
globalThis.requestAnimationFrame=fn=>{const id=++counter;frames.set(id,fn);return id;};
globalThis.cancelAnimationFrame=id=>frames.delete(id);
const fire=(target,type,fields={})=>{const event=new Event(type,{cancelable:true});Object.assign(event,fields);target.dispatchEvent(event);};
const flushTimers=()=>{for(const [id,fn] of [...timers]){timers.delete(id);fn();}};
const flushFrames=()=>{for(const [id,fn] of [...frames]){frames.delete(id);fn();}};
const rail=await load("src/components/useRailDock.js",fs.readFileSync("src/lib/railDragGeometry.js","utf8").replace(/\bexport /g,"")+"\n"+`
 const edges=["left","right","top","bottom"],readRailPosition=()=>globalThis.__rail.edge,subscribeRailPosition=()=>()=>{};
 const setRailPosition=(position,options)=>globalThis.__rail.commits.push([position,options]);
 const useSyncExternalStore=(_,read)=>read(),useRef=value=>({current:value}),useEffect=()=>{},useLayoutEffect=()=>{},useLocation=()=>({pathname:"/"});
`);
function fixture(){
 const hook=rail.default(),handle=new EventTarget(),capture=new Set(),animations=[];
 handle.closest=()=>handle;handle.setPointerCapture=id=>capture.add(id);handle.hasPointerCapture=id=>capture.has(id);handle.releasePointerCapture=id=>{capture.delete(id);fire(handle,"lostpointercapture",{pointerId:id});};
 const el={isConnected:true,dataset:{edge:"left",docked:"left"},style:{translate:""},querySelector:()=>null,animate(){const anim={playState:"running",cancel(){this.playState="idle";this.oncancel?.();},pause(){this.playState="paused";},play(){this.playState="running";}};animations.push(anim);return anim;},getBoundingClientRect(){
  if(innerWidth<768)return {left:0,top:0,width:0,height:0};
  const horizontal=this.dataset.edge==="top"||this.dataset.edge==="bottom";
  const [x,y]=this.style.translate.split(" ").map(parseFloat);
  return {width:horizontal?340:64,height:horizontal?64:340,left:(horizontal?500:this.dataset.edge==="right"?1280:6)+(x||0),top:(horizontal?(this.dataset.edge==="top"?6:820):240)+(y||0)};
 }};
 const start=()=>hook.onPointerDownCapture({isPrimary:true,button:0,target:handle,currentTarget:el,pointerId:7,clientX:30,clientY:264});
 return {hook,handle,el,capture,animations,start};
}
try{
 let f=fixture();f.start();assert.equal(f.capture.size,1);fire(window,"pointerup",{pointerId:7,clientX:30,clientY:264});assert.equal(f.capture.size,0,"quick tap releases capture");assert.equal(timers.size,0);
 f=fixture();f.start();flushTimers();assert.equal(f.el.dataset.dragging,"true");innerWidth=650;fire(window,"resize");
 assert.equal(f.capture.size,0);assert.equal(f.el.dataset.edge,"left");assert.equal(f.el.dataset.dragging,undefined);assert.equal(globalThis.__rail.commits.length,0,"crossing to phone must never commit an invisible drag");
 innerWidth=1366;
 f=fixture();f.start();flushTimers();fire(f.handle,"lostpointercapture",{pointerId:7});assert.equal(f.el.dataset.dragging,undefined);assert.equal(globalThis.__rail.commits.length,0);
 f=fixture();f.start();document.hidden=true;fire(document,"visibilitychange");document.hidden=false;assert.equal(f.capture.size,0);assert.equal(timers.size,0);
 f=fixture();f.start();flushTimers();fire(window,"pointermove",{pointerId:7,clientX:650,clientY:888,pointerType:"mouse"});flushFrames();fire(window,"pointerup",{pointerId:7,clientX:650,clientY:888});
 assert.equal(f.el.dataset.docked,"bottom");assert.equal(f.capture.size,0);assert.deepEqual(globalThis.__rail.commits,[["bottom",{animate:false}]]);assert.equal(f.el.dataset.dragging,undefined);
 const prior=globalThis.__rail.settles;
 if(f.animations.length){f.animations.at(-1).onfinish();assert.equal(globalThis.__rail.settles,prior+1);}else assert.ok(prior>0);
}finally{globalThis.setTimeout=originalTimeout;globalThis.clearTimeout=originalClear;}
console.log("PASS effective glass opacity, unchanged 55% material, pointer capture cleanup, hidden/phone cancellation and magnetic docking commit");
