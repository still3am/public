import assert from 'node:assert/strict';
import {performTrackEngagement} from '../base44/shared/trackEngagement.js';
let now=1000000,sequence=0,failCount=false,failFinish=false,block=false;
const track={id:'song',uploader_id:'artist',is_published:true,approval_status:'approved',play_count:50,like_count:9};
const users=new Map([['listener',{id:'listener',role:'user'}],['second',{id:'second',role:'user'}],['artist',{id:'artist',role:'user'}]]);
const events=[{id:'old',user_id:'second',track_id:'song',created_date:new Date(now-100000).toISOString()}];
const likes=[{id:'like1',user_id:'listener',track_id:'song'},{id:'like2',user_id:'listener',track_id:'song'},{id:'like3',user_id:'second',track_id:'song'}];
const match=(record,query)=>Object.entries(query).every(([key,value])=>{
 if(key==='$or')return value.some(part=>match(record,part));
 if(key==='$and')return value.every(part=>match(record,part));
 const current=record[key];
 if(value&&typeof value==='object'){
  return Object.entries(value).every(([op,v])=>op==='$exists'?(current!==undefined)===v:op==='$lte'?current<=v:op==='$gt'?current>v:op==='$gte'?current>=v:false);
 }
 return current===value;
});
const table=list=>({
 filter:async(query,opts,limit)=>{const found=list.filter(row=>match(row,query));return typeof opts==='object'?{items:found,has_more:false}:found.slice(0,limit||found.length);},
 count:async query=>{if(failCount)throw {status:503};return list.filter(row=>match(row,query)).length;},
 create:async data=>{const row={id:'id-'+(++sequence),created_date:new Date(now).toISOString(),...data};list.push(row);return {...row};},
 delete:async id=>{const index=list.findIndex(row=>row.id===id);if(index>=0)list.splice(index,1);},
 deleteMany:async query=>{for(let i=list.length-1;i>=0;i--)if(match(list[i],query))list.splice(i,1);}
});
const service={Track:{get:async id=>id===track.id?{...track}:null,updateMany:async(query,change)=>{
 if(match(track,query)&&failFinish&&change.$set.play_count!==undefined){failFinish=false;throw {status:503};}
 if(match(track,query))Object.assign(track,change.$set);
}},Like:table(likes),PlayEvent:table(events),Block:{filter:async()=>block?[{user_id:'listener',blocked_user_id:'artist'}]:[]},User:{get:async id=>users.get(id)}};
const run=(uid,action,requestKey,liked,extra={})=>performTrackEngagement({uid,action,requestKey,liked,trackId:'song',service,scoped:{auth:{me:async()=>users.get(uid)},entities:{Track:{get:async id=>id==='song'?{...track}:null}}},now:()=>now,sleep:async()=>{},random:()=>('token-'+(++sequence)),...extra});
let result=await run('listener','recountLike');
assert.equal(result.like_count,2,'unique users, not duplicated rows');assert.equal(track.like_count,2);assert.equal(likes.length,3,'recount does not modify recommendation records');
result=await run('listener','recordPlay','request-one');assert.equal(result.counted,true);assert.equal(track.play_count,51);assert.equal(track.engagement_play_offset,49);
result=await run('listener','recordPlay','request-one');assert.equal(result.counted,false);assert.equal(track.play_count,51);
result=await run('listener','recordPlay','request-two');assert.equal(result.counted,false,'one count per listener/track in 60 seconds');assert.equal(track.play_count,51);
now+=61000;failFinish=true;await assert.rejects(run('listener','recordPlay','request-three'),e=>e.status===503);
assert.equal(track.play_count,51);assert.equal(events.length,3,'the event is durable even when count confirmation failed');
result=await run('listener','recordPlay','request-three');assert.equal(result.counted,false);assert.equal(track.play_count,52,'reconciles durable event without double increment');
const [a,b]=await Promise.allSettled([run('listener','recordPlay','request-four'),run('second','recordPlay','request-five')]);
assert.ok([a,b].some(value=>value.status==='fulfilled'));if(b.status==='rejected'){assert.equal(b.reason.status,409);await run('second','recordPlay','request-five');}
assert.equal(track.play_count,53);
block=true;await assert.rejects(run('listener','recordPlay','blocked-play'),e=>e.status===403);assert.equal(track.play_count,53);block=false;
await assert.rejects(run('listener','recordPlay','bad'),e=>e.status===422);
const before=events.length;await assert.rejects(run('foreign','recordPlay','foreigner-request'),e=>e.status===403);assert.equal(events.length,before);
track.is_published=false;track.approval_status='pending';await assert.rejects(run('listener','recountLike'),e=>e.status===404);
assert.equal(track.engagement_lock_token,'','lock always releases or expires');
console.log('PASS distinct likes, preserved historical counts, rolling play limit, idempotent event recovery, concurrent writers and authorization');
