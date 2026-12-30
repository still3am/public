import fs from 'node:fs';
import ts from 'typescript';
import assert from 'node:assert/strict';
import {paletteOf,flowChannels,DEFAULT} from '../src/lib/flowRenderer.js';

const source=fs.readFileSync('src/components/MotionGradient.jsx','utf8').replace(/^import .*$/gm,'');
const code=ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
const frames=new Map(),effects=[],attributes=new Set();
let draws=0,searches=0,conversions=0,serial=0,observers=0,covered=false,drawFailure=false;
const document=Object.assign(new EventTarget(),{
 hidden:false,body:{},documentElement:{hasAttribute:name=>attributes.has(name)},
 querySelector(){searches++;return covered?{}:null;}
});
const media=Object.assign(new EventTarget(),{matches:false});
const env={
 exports:{},React:{createElement:(tag,props,...children)=>({tag,props,children})},
 document,window:{devicePixelRatio:1,matchMedia:()=>media},
 useRef:current=>({current}),useState:v=>[v,()=>{}],useEffect:fn=>effects.push(fn),
 requestAnimationFrame:fn=>{frames.set(++serial,fn);return serial;},
 cancelAnimationFrame:id=>frames.delete(id),
 MutationObserver:class{observe(){observers++;}disconnect(){}},
 createFlowRenderer:()=>({draw(){if(drawFailure)throw Error('GPU lost');draws++},dispose(){}}),
 paletteOf,DEFAULT,flowChannels:p=>{conversions++;return flowChannels(p);}
};
new Function(...Object.keys(env),code)(...Object.values(env));
function mount(inDialog=false){
 const tree=env.exports.default({pauseWhenCovered:true});
 const parentAttributes=new Set();
 const canvas=Object.assign(new EventTarget(),{
   parentElement:{toggleAttribute:(name,v)=>v?parentAttributes.add(name):parentAttributes.delete(name),setAttribute:name=>parentAttributes.add(name),removeAttribute:name=>parentAttributes.delete(name)},
   closest:()=>inDialog?{}:null,getBoundingClientRect:()=>({width:240,height:180})
 });
 tree.children[1].props.ref.current=canvas;
 const cleanup=effects.splice(0).map(fn=>fn()).filter(Boolean);
 return Object.assign(()=>cleanup.forEach(fn=>fn()),{parentAttributes});
}
function frame(now){
 const callbacks=[...frames.values()];frames.clear();callbacks.forEach(fn=>fn(now));
}
function cover(value){
 covered=value;
 if(value)attributes.add('data-public-flow-covered');else attributes.delete('data-public-flow-covered');
 document.dispatchEvent(new Event('public:flow-visibility'));
}
const dispose=Array.from({length:6},()=>mount());
for(let i=1;i<=60;i++)frame(i*34);
console.log(JSON.stringify({draws,searches,conversions,observers}));
assert.equal(draws,366);
assert.equal(searches,0);
assert.equal(observers,0);
assert.equal(conversions,6);
cover(true);frame(2100);assert.equal(draws,366);
const inner=mount(true);frame(2150);assert.equal(draws,368);
inner();cover(false);frame(2200);assert.equal(draws,374);
document.hidden=true;document.dispatchEvent(new Event('visibilitychange'));assert.equal(frames.size,0);assert.ok(dispose.every(x=>x.parentAttributes.has('data-flow-suspended')));
document.hidden=false;document.dispatchEvent(new Event('visibilitychange'));frame(2300);assert.equal(draws,380);assert.ok(dispose.every(x=>!x.parentAttributes.has('data-flow-suspended')));
media.matches=true;media.dispatchEvent(new Event('change'));frame(2400);assert.equal(frames.size,0);
dispose.forEach(fn=>fn());cover(true);cover(false);assert.equal(frames.size,0);
media.matches=false;const errorSurface=mount();drawFailure=true;frame(2450);assert.equal(frames.size,0,'GPU draw failure falls back without repeated frames');errorSurface();drawFailure=false;

// Exercise the actual shared observer with a mounted but hidden dialog.
const manager=fs.readFileSync('src/components/DialogFocusManager.jsx','utf8')
 .replace(/^import .*$/gm,'').replace('export default function','function');
let notify,cleanupManager,changes=0,shown=false;
const dialog={getClientRects:()=>shown?[{}]:[],hasAttribute:()=>false,getAttribute:key=>key==='aria-modal'?'true':null};
Object.assign(document.documentElement,{
 toggleAttribute:(name,value)=>value?attributes.add(name):attributes.delete(name),
 removeAttribute:name=>attributes.delete(name)
});
document.querySelectorAll=selector=>selector==='[role="dialog"]'?[dialog]:[];
document.addEventListener('public:flow-visibility',()=>changes++);
const managerEnv={...env,useEffect:fn=>{cleanupManager=fn();},getComputedStyle:()=>({visibility:'visible'}),
 MutationObserver:class{constructor(cb){notify=()=>cb([{type:'childList'}]);}observe(){}disconnect(){}}};
new Function(...Object.keys(managerEnv),manager+';DialogFocusManager();')(...Object.values(managerEnv));
assert.equal(changes,0);
shown=true;notify();frame(2500);assert.equal(changes,1);
assert.ok(attributes.has('data-public-flow-covered'));
notify();frame(2600);assert.equal(changes,1,'unchanged overlay does not restart animations');
shown=false;notify();frame(2700);assert.equal(changes,2);
assert.ok(!attributes.has('data-public-flow-covered'));
cleanupManager();
const css=fs.readFileSync('src/components/motion-gradient.css','utf8');
assert.match(css,/data-public-flow-covered.*:not\(\[role="dialog"\] \*\).*motion-gradient-fallback[^}]*animation-play-state: paused !important/);
assert.match(css,/data-flow-suspended[^}]*animation-play-state:paused !important/);
console.log('PASS shared Flow visibility, hidden dialogs, reduced motion, cleanup and CSS fallback rule');
