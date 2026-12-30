import test from 'node:test';
import assert from 'node:assert/strict';
import {createUnreadBadgeStore,notificationBubblePosition} from '../src/lib/unreadBadgeStore.js';
const flush=()=>new Promise(r=>setImmediate(r));
function harness(){
 const tasks=new Map(),watches=new Map(),calls=[],pending=[];let next=0,now=0,stopped=0,visible=true;
 const timers={setTimeout(fn,ms){const id=++next;tasks.set(id,{fn,at:now+ms});return id},clearTimeout(id){tasks.delete(id)}};
 const advance=async ms=>{const end=now+ms;while(true){const task=[...tasks].filter(([,v])=>v.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!task)break;now=task[1].at;tasks.delete(task[0]);task[1].fn();await flush();}now=end;await flush();};
 const store=createUnreadBadgeStore({readCount:uid=>{calls.push(uid);return new Promise((resolve,reject)=>pending.push({resolve,reject}));},watch(uid,reload){watches.set(uid,reload);return ()=>{watches.delete(uid);stopped++;}},visible:()=>visible,timers,delay:15,deadline:120});
 return {store,calls,pending,watches,advance,tasks,hide:()=>visible=false,show:()=>visible=true,stopped:()=>stopped};
}
test('three nav consumers share one watch and one unread read',async()=>{
 const h=harness(),a=[],b=[],c=[];
 const sa=h.store.subscribe('A',n=>a.push(n)),sb=h.store.subscribe('A',n=>b.push(n)),sc=h.store.subscribe('A',n=>c.push(n));
 await flush();assert.deepEqual(h.calls,['A']);assert.equal(h.watches.size,1);h.pending.shift().resolve(7);await flush();
 assert.deepEqual(a,[0,7]);assert.deepEqual(b,a);assert.deepEqual(c,a);
 h.watches.get('A')();h.watches.get('A')();await h.advance(15);assert.deepEqual(h.calls,['A','A']);h.pending.shift().resolve(4);await flush();assert.equal(c.at(-1),4);
 sa();sb();assert.equal(h.stopped(),0);sc();assert.equal(h.stopped(),1);assert.equal(h.tasks.size,0);
});
test('account changes discard late count, hidden refresh is skipped, online recovery retains last confirmed count',async()=>{
 const h=harness(),a=[],b=[];
 const sa=h.store.subscribe('A',n=>a.push(n));await flush();sa();const sb=h.store.subscribe('B',n=>b.push(n));await flush();
 h.pending.shift().resolve(100);h.pending.shift().resolve(3);await flush();assert.deepEqual(a,[0]);assert.deepEqual(b,[0,3]);
 h.hide();h.watches.get('B')();await h.advance(500);assert.equal(h.calls.length,2);h.show();
 h.watches.get('B')();await h.advance(15);h.pending.shift().reject(Error('offline'));await flush();assert.equal(b.at(-1),3);
 h.watches.get('B')();await h.advance(15);h.pending.shift().resolve(0);await flush();assert.equal(b.at(-1),0);sb();
});
test('a stalled count cannot block subsequent refresh and late resolution is ignored',async()=>{
 const h=harness(),counts=[],stop=h.store.subscribe('A',n=>counts.push(n));await flush();
 const stale=h.pending.shift();h.watches.get('A')();await h.advance(15);assert.equal(h.calls.length,1);await h.advance(120);assert.equal(h.calls.length,2);
 h.pending.shift().resolve(5);await flush();stale.resolve(99);await flush();assert.deepEqual(counts,[0,5]);stop();assert.equal(h.tasks.size,0);
});
const rect=(left,top,width,height)=>({left,top,width,height,right:left+width,bottom:top+height});
test('notification bubble remains inside four docking directions at rail ends',()=>{
 const width=390,height=844;
 assert.deepEqual(notificationBubblePosition(rect(350,790,23,23),rect(8,770,374,58),'top',width,height),{x:344,y:742,side:'top'});
 assert.deepEqual(notificationBubblePosition(rect(5,0,23,23),rect(0,0,390,50),'bottom',width,height),{x:46,y:78,side:'bottom'});
 assert.deepEqual(notificationBubblePosition(rect(8,810,23,23),rect(0,0,56,844),'right',width,height),{x:100,y:821.5,side:'right'});
 assert.deepEqual(notificationBubblePosition(rect(350,0,23,23),rect(334,0,56,844),'left',width,height),{x:290,y:22,side:'left'});
 assert.equal(notificationBubblePosition(rect(350,850,23,23),null,'top',width,height),null);
 assert.equal(notificationBubblePosition(rect(10,10,23,23),null,'top',width,height),null);
});
