import test from 'node:test';
import assert from 'node:assert/strict';
import {createSleeveMotion,sleeveIndex} from '../src/lib/sleeveMotion.js';
test('native swipe selects nearest page and clamps overscroll',()=>{assert.equal(sleeveIndex(390,390,4),1);assert.equal(sleeveIndex(-90,390,4),0);assert.equal(sleeveIndex(2000,390,4),3);assert.equal(sleeveIndex(9,0,4),0);});
test('rapid arrow presses accumulate even before the browser scrolls',()=>{const m=createSleeveMotion(4);m.resize(390,0);assert.equal(m.step(1,0,10).left,390);assert.equal(m.step(1,20,20).left,780);assert.equal(m.step(-1,50,30).left,390);});
test('manual interruption starts from actual native scroll position',()=>{const m=createSleeveMotion(4);m.resize(390,0);m.step(1,0,10);m.step(1,10,20);m.interrupt();assert.equal(m.step(1,15,30).index,1);});
test('rotation keeps selected artwork, does not reinterpret old pixel offset',()=>{const m=createSleeveMotion(4);m.resize(390,0);assert.equal(m.scroll(780,390,10),2);assert.equal(m.scroll(780,800,20),2);assert.deepEqual(m.resize(800,21),{index:2,left:1600});assert.equal(m.scroll(1600,800,22),2);});
test('rotation during a commanded transition preserves destination and clears old target',()=>{const m=createSleeveMotion(4);m.resize(390,0);m.step(1,0,10);m.step(1,40,20);assert.deepEqual(m.resize(800,30),{index:2,left:1600});assert.equal(m.step(1,1600,40).index,3);});
test('expired transition reads actual position; no stuck target after interruption',()=>{const m=createSleeveMotion(4);m.resize(390,0);m.step(1,0,10);assert.equal(m.step(1,0,1011).index,1);});
test('zero width and repeat resize do not alter state',()=>{const m=createSleeveMotion(3);assert.equal(m.resize(0),null);assert.equal(m.step(1,0),null);assert.deepEqual(m.resize(390),{index:0,left:0});assert.equal(m.resize(390),null);});

import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../src/components/ArtworkViewer.jsx',import.meta.url),'utf8');
const layout=source.match(/useLayoutEffect\(\(\)=>\{([\s\S]*?)\n \},\[open,signature,railElement\]\);/)[1];
function harness({open=true,railElement=null,controller={current:null},items=[{}, {}, {}]}={}){
 const selected=[],calls=[],listeners=new Map(),observers=[];
 const win={addEventListener:(name,fn)=>listeners.set(name,fn),removeEventListener:(name,fn)=>{if(listeners.get(name)===fn)listeners.delete(name);}};
 class Observer{constructor(fn){this.fn=fn;observers.push(this);}observe(element){this.element=element;}disconnect(){this.disconnected=true;}}
 const result=new Function('open','items','railElement','motion','setSelected','createSleeveMotion','ResizeObserver','window',layout)(open,items,railElement,controller,n=>selected.push(n),createSleeveMotion,Observer,win);
 return {selected,calls,listeners,observers,controller,result};
}
test('dialog portal may mount after opening; the rail callback is a layout dependency',()=>{
 assert.match(source,/ref=\{setRailElement\} className="sleeve-strip"/);
 const absent=harness();assert.equal(absent.controller.current,null);assert.equal(absent.listeners.size,0);
 const calls=[],el={clientWidth:390,scrollTo:o=>calls.push(o)};
 const mounted=harness({railElement:el});
 assert.deepEqual(calls,[{left:0,behavior:'instant'}]);
 mounted.controller.current.scroll(780,390);el.clientWidth=800;mounted.observers[0].fn();
 assert.deepEqual(calls.at(-1),{left:1600,behavior:'instant'});
 assert.equal(mounted.selected.at(-1),2);
 mounted.result();assert.equal(mounted.listeners.size,0);assert.equal(mounted.controller.current,null);assert.equal(mounted.observers[0].disconnected,true);
});
test('reduced motion and manual interaction wired to native gallery',()=>{
 assert.match(source,/matchMedia\('\(prefers-reduced-motion: reduce\)'\).matches\?'instant':'smooth'/);
 assert.match(source,/onPointerDown=\{\(\)=>motion.current\?\.interrupt\(\)\}/);
 assert.match(source,/onWheel=\{\(\)=>motion.current\?\.interrupt\(\)\}/);
});
