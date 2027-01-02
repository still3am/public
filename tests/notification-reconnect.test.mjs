import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../src/hooks/useNotifications.js',import.meta.url),'utf8');
test('activity list catches reconnect events and cleans up its listener',()=>{
 assert.match(source,/window\.addEventListener\("online",visible\)/);
 assert.match(source,/window\.removeEventListener\("online",visible\)/);
 assert.match(source,/reload\.cancel\(\)/);
});
test('notification events are coalesced and background or offline polling is suppressed',()=>{
 assert.ok(source.includes('coalesce(()=>{if(!document.hidden&&navigator.onLine!==false)load(true);},1500)'));
 assert.ok(source.includes('const visible=()=>{if(!document.hidden&&navigator.onLine!==false)reload();}'));
 assert.ok(source.includes('setInterval(visible,60000)'));
});
test('queued refresh checks current account, visibility and connectivity again before replay',()=>{
 assert.ok(source.includes('if(mounted.current&&!document.hidden&&navigator.onLine!==false)queueMicrotask'));
 assert.ok(source.includes('if(mounted.current&&account.current===uid&&!document.hidden&&navigator.onLine!==false)load(true)'));
});

test('reconnect listener schedules one visible refresh and cancels on teardown', async()=>{
 const {runInNewContext}=await import('node:vm');
 const coalesceSource=readFileSync(new URL('../src/lib/coalesce.js',import.meta.url),'utf8');
 let calls=0,serial=0;const timers=new Map();
 const window=new EventTarget(),document=new EventTarget(),navigator={onLine:false};
 document.hidden=false;
 const sandbox={window,document,navigator,user:{id:'listener'},load:()=>{calls++;},
   base44:{entities:{Notification:{subscribe:()=>()=>{}}}},
   mounted:{current:true},epoch:{current:0},
   setTimeout:fn=>{const id=++serial;timers.set(id,fn);return id;},
   clearTimeout:id=>timers.delete(id),setInterval:()=>0,clearInterval:()=>{}};
 const start=source.indexOf('const reload=coalesce(()=>{if(!document.hidden&&navigator.onLine!==false)');
 const stop=source.indexOf('\n },[load,user?.id]);',start);
 assert.ok(start>0&&stop>start);
 const cleanup=runInNewContext(coalesceSource.replace('export function','function')+'\n(function(){'+source.slice(start,stop)+'})()',sandbox);
 function flush(){for(const [id,fn] of [...timers]){timers.delete(id);fn();}}
 window.dispatchEvent(new Event('focus'));flush();assert.equal(calls,0);
 navigator.onLine=true;window.dispatchEvent(new Event('online'));window.dispatchEvent(new Event('focus'));flush();assert.equal(calls,1);
 document.hidden=true;window.dispatchEvent(new Event('online'));flush();assert.equal(calls,1);
 document.hidden=false;window.dispatchEvent(new Event('online'));cleanup();flush();assert.equal(calls,1);
 window.dispatchEvent(new Event('online'));flush();assert.equal(calls,1);
});
