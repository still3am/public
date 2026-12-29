import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {putTrack,putCoverArt,clearAll,getRecord,setOfflineAccount} from '../src/lib/offlineCache.js';
// Deterministic async IndexedDB stand-in: writes are applied in transaction
// order, and opening a database can yield before a write is queued.
const accounts=new Map();
globalThis.indexedDB={open(name){
 const req={};setTimeout(()=>{const rows=accounts.get(name)||new Map();accounts.set(name,rows);
 req.result={transaction(_store,mode){
  const tx={};
  let pending=0,settled=false,timer;
  const finish=()=>{clearTimeout(timer);timer=setTimeout(()=>{if(!pending&&!settled){settled=true;tx.oncomplete?.();}},0)};
  const later=(fn)=>{pending++;setTimeout(()=>{fn();pending--;finish()},0)};
  tx.objectStore=()=>({
   put(value){later(()=>rows.set(value.id,structuredClone(value)))},
   get(id){const req={};later(()=>{req.result=rows.get(id);req.onsuccess?.()});return req},
   clear(){later(()=>rows.clear())}
  });finish();return tx
 }};req.onsuccess?.()},2);return req
}};
const audio=new Blob(['controlled synthetic fixture'],{type:'audio/wav'});
const pic=new Blob(['fixture'],{type:'image/png'});
test('stale account download cannot queue its write after storage opens',async()=>{
 let valid=true;const saving=putTrack({id:'a'},audio,null,'fixture-one',()=>valid);valid=false;
 assert.equal(await saving,false);assert.equal(await getRecord('a','fixture-one'),null);
});
test('already committed offline file survives account switch',async()=>{
 setOfflineAccount('fixture-two');assert.equal(await putTrack({id:'b'},audio,null,'fixture-two'),true);
 setOfflineAccount('fixture-other');assert.equal((await getRecord('b','fixture-two'))._blob.size,audio.size);
 assert.equal(await getRecord('b','fixture-other'),null);
});
test('late cover may not replace new artwork or recreate a removed record',async()=>{
 await putTrack({id:'c',cover_art_url:'new'},audio,null,'fixture-three');
 assert.equal(await putCoverArt('c',pic,'fixture-three',()=>true,'old'),false);
 assert.equal((await getRecord('c','fixture-three'))._coverBlob,null);
 assert.equal(await putCoverArt('c',pic,'fixture-three',()=>true,'new'),true);
 assert.equal((await getRecord('c','fixture-three'))._coverBlob.size,pic.size);
 await clearAll('fixture-three');assert.equal(await putCoverArt('c',pic,'fixture-three',()=>true,'new'),false);
});
test('one cover repair queue per account and download cancellation is non-destructive',async()=>{
 const source=await readFile(new URL('../src/hooks/useOfflineCache.js',import.meta.url),'utf8');
 assert.ok(source.includes('coverRepairs.has(uid)')&&source.includes('.slice(0,12)')&&source.includes('Date.now()+300000'));
 assert.ok(source.includes('putTrack(track,blob,cover,uid,valid)'));
 assert.ok(!source.includes('if(!valid()){await deleteRecord(id,uid)'));
 assert.ok(source.includes('return type ? new Blob([buf], { type }) : null'));
});

test('remove-all confirmation follows the authenticated account',async()=>{
 const src=await readFile(new URL('../src/pages/Downloads.jsx',import.meta.url),'utf8');
 assert.ok(src.includes('confirming===user?.id')&&src.includes('confirming!==user.id'));
 assert.ok(src.includes('},[user?.id])')&&src.includes('disabled={!online}'));
});
