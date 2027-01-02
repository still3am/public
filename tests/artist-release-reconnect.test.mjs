import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../src/hooks/useArtistReleases.js',import.meta.url),'utf8');
function fixture({hidden=false,online=true}={}){
 const window=new EventTarget(),document=new EventTarget(), navigator={onLine:online};document.visibilityState=hidden?'hidden':'visible';
 const reads=[],updates=[],errors=[];const account={current:'alice'},readVersion={current:0};
 const sandbox={window,document,navigator,user:{id:'alice'},account,readVersion,
   load:uid=>new Promise((resolve,reject)=>reads.push({uid,resolve,reject})),setError:e=>errors.push(e),
   setState:s=>updates.push(s),refresh:()=>{},setInterval:()=>1,clearInterval:()=>{}};
 const start=source.indexOf('setError(false);if(!user?.id)return;let alive=true;');
 const end=source.indexOf('\n },[user?.id,version,refresh]);',start);assert.ok(start>0&&end>start);
 const dispose=runInNewContext('(function(){'+source.slice(start,end)+'})()',sandbox);
 return {window,document,navigator,reads,updates,errors,account,dispose};
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));
test('offline feed skips initial reads and resumes at reconnect',async()=>{
 const f=fixture({online:false});assert.equal(f.reads.length,0);
 f.window.dispatchEvent(new Event('focus'));assert.equal(f.reads.length,0);
 f.navigator.onLine=true;f.window.dispatchEvent(new Event('online'));assert.equal(f.reads.length,1);
 f.reads[0].resolve({items:['new'],feed:[]});await flush();assert.equal(f.updates[0].uid,'alice');assert.equal(f.updates[0].items[0],'new');f.dispose();
});
test('hidden route only refreshes when visible and cleanup removes observers',()=>{
 const f=fixture({hidden:true});assert.equal(f.reads.length,0);
 f.window.dispatchEvent(new Event('online'));assert.equal(f.reads.length,0);
 f.document.visibilityState='visible';f.document.dispatchEvent(new Event('visibilitychange'));assert.equal(f.reads.length,1);
 f.dispose();f.window.dispatchEvent(new Event('online'));f.document.dispatchEvent(new Event('visibilitychange'));assert.equal(f.reads.length,1);
});
test('superseded or account-switched responses never replace current state or error',async()=>{
 const f=fixture();f.window.dispatchEvent(new Event('focus'));assert.equal(f.reads.length,2);
 f.reads[0].resolve({items:['stale'],feed:[]});await flush();assert.equal(f.updates.length,0);
 f.account.current='bob';f.reads[1].reject(Error('old account error'));await flush();assert.equal(f.errors.includes(true),false);
 f.dispose();
});
test('failed foreground read can recover from a real visibility event',async()=>{
 const f=fixture();f.reads[0].reject(Error('temporary'));await flush();assert.equal(f.errors.at(-1),true);
 f.document.visibilityState='hidden';f.document.dispatchEvent(new Event('visibilitychange'));assert.equal(f.reads.length,1);
 f.document.visibilityState='visible';f.document.dispatchEvent(new Event('visibilitychange'));assert.equal(f.reads.length,2);
 f.reads[1].resolve({items:[],feed:[]});await flush();assert.equal(f.errors.at(-1),false);assert.equal(f.updates.length,1);f.dispose();
});
