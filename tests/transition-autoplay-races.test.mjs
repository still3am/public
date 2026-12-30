import fs from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import ts from 'typescript';
import React from 'react';
const read=p=>fs.readFileSync(p,'utf8');
function harness(path,vars){
 const state=[],refs=[],effects=[]; let si=0,ri=0,ei=0,pending=[];
 const hooks={useState(v){const i=si++;if(!(i in state))state[i]=typeof v==='function'?v():v;return [state[i],v=>state[i]=typeof v==='function'?v(state[i]):v]},useRef(v){const i=ri++;return refs[i]??(refs[i]={current:v});},useCallback:f=>f,useEffect(fn,deps){const i=ei++,last=effects[i];if(!last||deps.some((v,j)=>v!==last.deps[j]))pending.push(()=>{last?.cleanup?.();effects[i]={deps,cleanup:fn()}});}};
 const code=ts.transpileModule(read(path).replace(/^import[^;]+;/gm,''),{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const env={...hooks,...vars};const mod={exports:{}};new Function('module','exports',...Object.keys(env),code)(mod,mod.exports,...Object.values(env));
 return {render:(...args)=>{si=ri=ei=0;pending=[];const val=mod.exports.default(...args);pending.forEach(f=>f());return val;},module:mod.exports};
}
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return{promise,resolve,reject};};
globalThis.window=new EventTarget();globalThis.CustomEvent=class extends Event{constructor(type,init){super(type);this.detail=init?.detail;}};
test('autoplay late read cannot overwrite confirmed write; failed refresh retains previous value',async()=>{
 let read=deferred(),writes=0;const h=harness('src/hooks/useAutoplayPreference.js',{getUserMusicPreferences:()=>read.promise,saveUserMusicPreferences:async patch=>{writes++;return patch;}});
 h.render('a');let ctl=h.render('a');assert.equal(ctl[2],true);
 const write=ctl[1](true);
 const duplicate=ctl[1](false);assert.equal(write,duplicate);
 await write;assert.equal(writes,1);read.resolve({autoplay_enabled:false});await Promise.resolve();
 assert.equal(h.render('a')[0],true);
 read=deferred();window.dispatchEvent(new CustomEvent('preferences:changed',{detail:{uid:'a'}}));read.reject(Error('offline'));await Promise.resolve();await Promise.resolve();
 assert.equal(h.render('a')[0],true);
});
test('pending old account write cannot block new account or apply stale results',async()=>{
 const old=deferred(),next=deferred();let saved=[];
 const h=harness('src/hooks/useAutoplayPreference.js',{getUserMusicPreferences:async()=>({autoplay_enabled:false}),saveUserMusicPreferences:(patch,uid)=>{saved.push(uid);return uid==='a'?old.promise:next.promise;}});
 h.render('a');await Promise.resolve();const ctlA=h.render('a');const a=ctlA[1](true);await Promise.resolve();
 h.render('b');await Promise.resolve();const ctlB=h.render('b');const b=ctlB[1](true);await Promise.resolve();
 assert.deepEqual(saved,['a','b']);old.resolve({autoplay_enabled:true});await a;
 assert.equal(h.render('b')[2],true,'old write must not clear new pending state');
 next.resolve({autoplay_enabled:true});await b;assert.deepEqual(h.render('b').filter((_,i)=>i!==1),[true,false]);
 await assert.rejects(ctlA[1](false),/Account changed/);assert.deepEqual(saved,['a','b']);
});
test('autoplay events for a different account are ignored',async()=>{
 let reads=0;let h=harness('src/hooks/useAutoplayPreference.js',{getUserMusicPreferences:async()=>{reads++;return {autoplay_enabled:true}},saveUserMusicPreferences:async p=>p});
 h.render('x');await Promise.resolve();assert.equal(h.render('x')[0],true);
 window.dispatchEvent(new CustomEvent('preferences:changed',{detail:{uid:'y'}}));await Promise.resolve();
 assert.equal(reads,1);
});
function extractSlider(){
 const source=read('src/pages/SongTransitions.jsx');
 const raw=source.slice(source.indexOf('function CrossfadeSlider'),source.indexOf('export default function SongTransitions'))+'\nexport default CrossfadeSlider;'
 const code=ts.transpileModule(raw,{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const refs=[],state=[];let ri,si; const hooks={useRef:v=>refs[ri++]??(refs[ri-1]={current:v}),useState(v){const i=si++;if(!(i in state))state[i]=v;return [state[i],next=>state[i]=next];},useEffect:fn=>fn()};
 const m={exports:{}};new Function('module','exports','React','useRef','useState','useEffect','CROSSFADE_MIN','CROSSFADE_MAX',code)(m,m.exports,React,hooks.useRef,hooks.useState,hooks.useEffect,1,12);
 const find=n=>!React.isValidElement(n)?null:n.type==='input'?n:React.Children.toArray(n.props.children).map(find).find(Boolean);
 return props=>{ri=si=0;return find(m.exports.default(props)).props;};
}
const pointer=(data={})=>({isPrimary:true,button:0,pointerId:1,preventDefault(){},currentTarget:{setPointerCapture(){}},...data});
test('crossfade slider previews per movement and commits exactly once, cancellation never writes',()=>{
 const render=extractSlider(),writes=[],props={value:4,onChange:v=>writes.push(v),disabled:false};let i=render(props);
 i.onPointerDown(pointer());i.onChange({target:{value:'5'}});i.onChange({target:{value:'8'}});assert.deepEqual(writes,[]);assert.equal(render(props).value,8);
 i.onPointerCancel(pointer({pointerId:2}));assert.equal(render(props).value,8);
 i.onPointerUp(pointer());i.onLostPointerCapture(pointer());assert.deepEqual(writes,[8]);assert.equal(render(props).value,4);
 i.onPointerDown(pointer());i.onChange({target:{value:'10'}});i.onPointerCancel(pointer());i.onPointerUp(pointer());assert.deepEqual(writes,[8]);assert.equal(render(props).value,4);
 i.onChange({target:{value:'5'}});assert.deepEqual(writes,[8,5]);
});
