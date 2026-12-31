import assert from 'node:assert/strict';
import {organizeSavedSongs,organizationPatch} from '../src/lib/libraryOrganization.js';
const options={applyFolder:true,folder:'  Mix  ',applyTags:true,tags:'New, new, Warm',tagMode:'add'};
let rows,current,mode,writes,reads;
function reset(){rows=[{id:'1',user_id:'owner',track_id:'a',folder:'Old',tags:['Original']},{id:'2',user_id:'owner',track_id:'b',folder:'Old',tags:['Keep']},{id:'3',user_id:'other',track_id:'c',folder:'Hidden',tags:[]}];current=true;mode='normal';writes=0;reads=0;}
const handler={
 filter:async(q,sort,limit,skip,fields)=>{reads++;assert.equal(q.user_id,'owner');assert(q.track_id.$in.length<=100);assert(fields.includes('user_id'));if(mode==='read-error'&&reads>1)throw Error('read');if(mode==='bad-owner')return [rows[2]];return rows.filter(r=>r.user_id===q.user_id&&q.track_id.$in.includes(r.track_id)).slice(skip,skip+limit).map(r=>({...r,tags:[...r.tags]}));},
 bulkUpdate:async patches=>{writes++;assert(patches.every(p=>p.id!=='3'));const applied=mode==='partial'?patches.slice(0,1):patches;for(const p of applied){let r=rows.find(r=>r.id===p.id);Object.assign(r,p);}if(mode==='switch')current=false;if(mode==='lost')throw Error('Lost response');}
};
const run=(ids,opts=options)=>organizeSavedSongs(handler,'owner',ids,opts,()=>current);
reset();assert.deepEqual(await run(['a','b']),{completed:['a','b'],unconfirmed:[]});assert.deepEqual(rows[0].tags,['Original','new','Warm']);assert.equal(rows[1].folder,'Mix');assert.equal(rows[2].folder,'Hidden');
reset();mode='partial';assert.deepEqual(await run(['a','b']),{completed:['a'],unconfirmed:['b']});
reset();mode='lost';assert.deepEqual(await run(['a','b']),{completed:['a','b'],unconfirmed:[]});
reset();mode='switch';await assert.rejects(run(['a','b']),/Library changed/);assert.equal(reads,1);
reset();mode='bad-owner';assert.deepEqual(await run(['a','b']),{completed:[],unconfirmed:['a','b']});assert.equal(writes,0);
reset();mode='read-error';assert.deepEqual(await run(['a','b']),{completed:[],unconfirmed:['a','b']});
reset();assert.deepEqual(await run(['a','missing']),{completed:['a'],unconfirmed:['missing']});
reset();assert.deepEqual(await run(['a','b'],{...options,applyFolder:false,tagMode:'remove',tags:'Original'}),{completed:['a','b'],unconfirmed:[]});assert.deepEqual(rows[0].tags,[]);assert.equal(rows[0].folder,'Old');assert.equal(writes,1);
reset();await run(['a','b']);const before=writes;assert.deepEqual(await run(['a','b']),{completed:['a','b'],unconfirmed:[]});assert.equal(writes,before);
assert.deepEqual(organizationPatch({id:'x',folder:'Saved',tags:['a','b']},{...options,applyFolder:false,tags:'',tagMode:'replace'}),{id:'x',tags:[]});
console.log('PASS native organization confirmation and account safety');
