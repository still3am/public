import assert from 'node:assert/strict';
import {readMusicRequestBoard,setMusicRequestSupport} from '../base44/shared/musicRequestBoard.js';
const key='a'.repeat(64),playlistKey='b'.repeat(64),closedKey='c'.repeat(64);
const users=new Map([['viewer',{id:'viewer',role:'user'}],['creator',{id:'creator',role:'user',creator_role:'uploader'}],['other',{id:'other',role:'user'}],['blocked',{id:'blocked',role:'user'}]]);
const requests=[{id:'req1',request_key:key,title:'Blue Sky',artist:'A',requester_id:'other',supporter_ids:['other'],status:'available',available_track_id:'song1',source_url:'https://music.apple.com/song/1?i=1&secret=remove',artwork_url:'https://bad.example/a.png'},{id:'req2',request_key:key,title:'Blue Sky',artist:'A',requester_id:'other',supporter_ids:['other','viewer'],status:'open'},{id:'req3',request_key:playlistKey,title:'Mix',artist:'A',request_kind:'playlist',requester_id:'other',supporter_ids:[],status:'open',playlist_total:2,playlist_complete:true,playlist_tracks:[{title:'Blue Sky',artist:'A'},{title:'Red Sun',artist:'B'}]},{id:'req4',request_key:closedKey,title:'Closed',artist:'A',requester_id:'other',supporter_ids:[],status:'closed'}];
const tracks=[{id:'song1',title:'Blue Sky',artist:'A',uploader_id:'creator',is_published:true,approval_status:'approved',duration_seconds:200},{id:'song2',title:'Red Sun',artist:'B',uploader_id:'blocked',is_published:true,approval_status:'approved',duration_seconds:200}];
const blocks=[{id:'b1',user_id:'viewer',blocked_user_id:'blocked'}];
const match=(row,query)=>Object.entries(query).every(([key,value])=>{
 if(key==='$or')return value.some(part=>match(row,part));
 if(value&&typeof value==='object')return Object.entries(value).every(([op,v])=>op==='$in'?v.includes(row[key]):op==='$regex'?new RegExp(v,value.$options||'').test(row[key]):op==='$options'?true:false);
 return row[key]===value;
});
function entity(list){return {filter:async query=>({items:list.filter(row=>match(row,query)),has_more:false}),updateMany:async(query,change)=>{for(const row of list.filter(r=>match(r,query))){if(change.$addToSet)row.supporter_ids=[...new Set([...row.supporter_ids,change.$addToSet.supporter_ids])];if(change.$pull)row.supporter_ids=row.supporter_ids.filter(id=>id!==change.$pull.supporter_ids);}}};}
const service={MusicRequest:entity(requests),Track:entity(tracks),Block:entity(blocks),User:{get:async id=>users.get(id)}};
const scoped={auth:{me:async()=>users.get('viewer')}};
let result=await readMusicRequestBoard(scoped,service,'viewer');
assert.equal(result.requests.length,2,'closed requests are not shown to ordinary users');
let song=result.requests.find(row=>row.request_key===key);assert.equal(song.status,'available');assert.equal(song.support_count,2);assert.equal(song.supported,true);
assert.equal(song.requester_id,undefined);assert.equal(song.supporter_ids,undefined);assert.equal(song.artwork_url,'');assert.ok(!song.source_url.includes('secret'));
const playlist=result.requests.find(row=>row.request_key===playlistKey);assert.equal(playlist.playlist_available,1);assert.equal(playlist.status,'open');assert.equal(playlist.playlist_tracks[1].available_track_id,'','blocked uploader never becomes playable');
assert.equal((await setMusicRequestSupport(scoped,service,'viewer',key,false)).supported,false);
result=await readMusicRequestBoard(scoped,service,'viewer');song=result.requests.find(row=>row.request_key===key);assert.equal(song.support_count,1);assert.equal(song.supported,false);
assert.equal((await setMusicRequestSupport(scoped,service,'viewer',key,true)).support_count,2);
assert.equal((await setMusicRequestSupport(scoped,service,'viewer',key,true)).support_count,2,'idempotent support');
await assert.rejects(setMusicRequestSupport(scoped,service,'viewer',closedKey,true),e=>e.status===409);
await assert.rejects(setMusicRequestSupport(scoped,service,'creator',key,true),e=>e.status===403);
assert.ok(requests.filter(r=>r.request_key===key).every(r=>!r.supporter_ids.includes('creator')));
console.log('PASS authenticated request projection, private supporter identities, blocked playback, closed request protection, idempotent support');
