import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync(new URL("../src/components/OverflowText.jsx",import.meta.url),"utf8");
const css=readFileSync(new URL("../src/components/overflow-text.css",import.meta.url),"utf8");
function setup({hidden=false,viewport=true,sizes=true}={}){
 const eventTarget=()=>({listeners:new Map(),addEventListener(k,fn){if(!this.listeners.has(k))this.listeners.set(k,new Set());this.listeners.get(k).add(fn)},removeEventListener(k,fn){this.listeners.get(k)?.delete(fn)},emit(k){for(const fn of this.listeners.get(k)||[])fn()}});
 const document={...eventTarget(),hidden},window=eventTarget();
 const observers={};
 const ctor=key=>class{constructor(fn){this.fn=fn;this.targets=new Set();observers[key]=this}observe(t){this.targets.add(t)}unobserve(t){this.targets.delete(t)}};
 const observe=new Function("document","window","IntersectionObserver","ResizeObserver",source.slice(source.indexOf("const labels="),source.indexOf("// The second copy"))+";return observeLabel")(document,window,viewport?ctor("view"):undefined,sizes?ctor("size"):undefined);
 function mount(){const root={},line={},states=[];let count=0;const dispose=observe(root,line,()=>count++,v=>states.push(v));return{root,line,states,dispose,count:()=>count}}
 const intersect=(m,value)=>observers.view.fn([{target:m.root,isIntersecting:value}]);
 function visibility(hidden){document.hidden=hidden;document.emit("visibilitychange")}
 return{document,window,observers,mount,intersect,visibility};
}
test("offscreen labels neither measure nor animate",()=>{const h=setup();const a=h.mount();assert.equal(a.count(),0);h.intersect(a,true);assert.deepEqual(a.states,[true]);assert.equal(a.count(),1);h.intersect(a,false);assert.deepEqual(a.states,[true,false]);h.observers.size.fn([{target:a.line}]);assert.equal(a.count(),1);a.dispose()});
test("hidden document suspends all visible labels and resumes exactly once",()=>{const h=setup();const a=h.mount(),b=h.mount();h.intersect(a,true);h.intersect(b,true);h.visibility(true);assert.equal(h.observers.size.targets.size,0);assert.deepEqual(a.states,[true,false]);assert.deepEqual(b.states,[true,false]);h.visibility(false);assert.equal(a.count(),2);assert.equal(b.count(),2);assert.equal(h.observers.size.targets.size,4);a.dispose();b.dispose()});
test("visibility changes do not wake offscreen labels",()=>{const h=setup({hidden:true});const a=h.mount(),b=h.mount();h.intersect(a,true);assert.equal(a.count(),0);h.visibility(false);assert.equal(a.count(),1);assert.equal(b.count(),0);a.dispose();b.dispose()});
test("legacy fallback resize listener exists only while visible and gets removed",()=>{const h=setup({viewport:false,sizes:false,hidden:true});const a=h.mount();assert.equal(a.count(),0);h.window.emit("resize");assert.equal(a.count(),0);h.visibility(false);h.window.emit("resize");assert.equal(a.count(),2);h.visibility(true);h.window.emit("resize");assert.equal(a.count(),2);a.dispose();assert.equal(h.window.listeners.get("resize").size,0)});
test("shared visibility listener removed after last unmount and stale callbacks ignored",()=>{const h=setup();const a=h.mount(),b=h.mount();assert.equal(h.document.listeners.get("visibilitychange").size,1);h.intersect(a,true);a.dispose();h.observers.view.fn([{target:a.root,isIntersecting:true}]);h.observers.size.fn([{target:a.line}]);assert.equal(a.count(),1);assert.equal(h.document.listeners.get("visibilitychange").size,1);b.dispose();assert.equal(h.document.listeners.get("visibilitychange").size,0);assert.equal(h.observers.view.targets.size,0);assert.equal(h.observers.size.targets.size,0)});
test("keyboard focus and reduced motion expose original scrollable text, not duplicate links",()=>{assert.match(css,/\.overflow-text\.has-overflow:focus-within\{overflow-x:auto/);assert.match(css,/:focus-within>\.overflow-text-track\{animation:none;transform:none/);assert.match(css,/:focus-within \.overflow-text-duplicate\{display:none/);assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);assert.match(source,/aria-hidden="true"\>\{text\}/);assert.match(source,/contains\(event.relatedTarget\)/);});
