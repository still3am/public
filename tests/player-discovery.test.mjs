import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import {recordingKey} from '../src/lib/recommendationTaste.js';
function harness(path,env){
 const state=[],refs=[],effects=[];let si,ri,ei,pending=[];
 const hooks={useState(initial){const i=si++;if(!(i in state))state[i]=initial;return [state[i],v=>state[i]=typeof v==='function'?v(state[i]):v];},useRef(v){const i=ri++;return refs[i]??(refs[i]={current:v});},useCallback:f=>f,useEffect(fn,deps){const i=ei++,old=effects[i];if(!old||deps.some((x,j)=>x!==old.deps[j]))pending.push(()=>{old?.cleanup?.();effects[i]={deps,cleanup:fn()};});}};
 const source=fs.readFileSync(path,'utf8').replace(/^import[^;]+;/gm,'');
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,module={exports:{}};
 const vars={...hooks,...env};new Function('module','exports',...Object.keys(vars),js)(module,module.exports,...Object.values(vars));
 return (...args)=>{si=ri=ei=0;pending=[];const value=module.exports.default(...args);pending.forEach(f=>f());return value;};
}
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return{promise,resolve};};
let pending,uid='a';
const render=harness('src/hooks/usePlaySimilar.js',{recordingKey,useAuth:()=>({user:{id:uid}}),buildAutoQueue:()=>pending.promise});
const current={id:'seed'},manual={id:'manual'};let p={queue:[current,manual],currentIndex:0,currentTrack:current,addManyToQueue:rows=>{p.queue.push(...rows);}};
render(p);let result=render(p);pending=deferred();const request=result.start();
const late={id:'late'};p={...p,queue:[current,manual,late]};render(p);pending.resolve([{id:'late'},{id:'new'}]);await request;
assert.deepEqual(p.queue.map(t=>t.id),['seed','manual','late','new']);assert.equal(p.queue[0],current);assert(p.queue[3]._publicSimilar);
result=render(p);assert.match(result.message,/1 similar/);
pending=deferred();const stale=result.start();p={...p,currentTrack:{id:'other'}};render(p);pending.resolve([{id:'stale'}]);await stale;assert(!p.queue.some(t=>t.id==='stale'));
result=render(p);pending=deferred();const switched=result.start();uid='b';render(p);pending.resolve([{id:'old-account'}]);await switched;assert(!p.queue.some(t=>t.id==='old-account'));
console.log('PASS Play Similar preserves current playback and late manual additions, tags its boundary, and cancels stale song/account requests');
const accountPreferences=new Map([['a',{autoplay_enabled:false}],['b',{autoplay_enabled:true}]]);let saveCount=0;
globalThis.window=new EventTarget();globalThis.CustomEvent=class extends Event{constructor(name,options){super(name);this.detail=options?.detail;}};
const autoplay=harness('src/hooks/useAutoplayPreference.js',{getUserMusicPreferences:async id=>accountPreferences.get(id),saveUserMusicPreferences:async(patch,id)=>{saveCount++;accountPreferences.set(id,patch);}});
autoplay('a');await Promise.resolve();let control=autoplay('a');assert.equal(control[0],false);await control[1](true);assert.equal(accountPreferences.get('a').autoplay_enabled,true);assert.equal(saveCount,1);
autoplay('b');await Promise.resolve();control=autoplay('b');assert.equal(control[0],true);await control[1](false);assert.equal(accountPreferences.get('a').autoplay_enabled,true);assert.equal(accountPreferences.get('b').autoplay_enabled,false);
console.log('PASS autoplay loads and saves independently per account');
