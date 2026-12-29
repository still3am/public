import test from 'node:test';
import assert from 'node:assert/strict';
import {clearNegativePreference,serializePreferenceWrite} from '../src/lib/preferenceFeedback.js';
function fixture(start,user={id:'u'}){
 let record={id:'prefs',user_id:'u',...start},patches=[],events=[];
 globalThis.window={dispatchEvent:e=>events.push(e.detail)}
 const state={user};
 const client={auth:{me:async()=>state.user},entities:{UserGenre:{
  filter:async(query)=>{assert.equal(query.user_id,'u');return record?[{...record}]:[];},
  update:async(id,patch)=>{assert.equal(id,'prefs');patches.push(patch);record={...record,...patch};return record;}
 }}};
 return {client,state,patches,events,record:()=>record};
}
test('explicit like removes skip-only exclusion, not unrelated signals',async()=>{
 const f=fixture({recent_skip_ids:['a','b','c'],disliked_track_ids:['d'],favorite_track_ids:['z']});
 await clearNegativePreference(f.client,'u','b');
 assert.deepEqual(f.patches,[{recent_skip_ids:['a','c']}]);
 assert.deepEqual(f.record().favorite_track_ids,['z']);
 assert.deepEqual(f.events,[{uid:'u'}]);
});
test('clear both negatives and skip no-op; shared writes serialize',async()=>{
 const f=fixture({recent_skip_ids:['a','b'],disliked_track_ids:['a','x']});
 let finish,active=false;const gate=new Promise(r=>finish=r);
 const before=serializePreferenceWrite(async()=>{active=true;await gate;await f.client.entities.UserGenre.update('prefs',{recent_skip_ids:['a','b','c']});});
 const a=clearNegativePreference(f.client,'u','a');const b=clearNegativePreference(f.client,'u','b');
 await new Promise(r=>setImmediate(r));assert.equal(active,true);assert.equal(f.patches.length,0);finish();
 await Promise.all([before,a,b]);assert.deepEqual(f.record().recent_skip_ids,['c']);assert.deepEqual(f.record().disliked_track_ids,['x']);
 await clearNegativePreference(f.client,'u','missing');assert.equal(f.patches.length,3);
});
test('account changed or blocked cannot edit preferences',async()=>{
 const f=fixture({recent_skip_ids:['a']},{id:'different'});
 await assert.rejects(clearNegativePreference(f.client,'u','a'),/Account changed/);assert.equal(f.patches.length,0);
 f.state.user={id:'u',is_blocked:true};await assert.rejects(clearNegativePreference(f.client,'u','a'),/Account changed/);assert.equal(f.patches.length,0);
});
