import assert from 'node:assert/strict';
import {removeVerifiedLibraryItems} from '../src/lib/libraryRows.js';
let rows, writes, reads, current, mode;
function reset(){rows=[{id:'1',user_id:'owner',track_id:'A'},{id:'2',user_id:'owner',track_id:'B'},{id:'3',user_id:'other',track_id:'A'}];writes=0;reads=0;current=true;mode='normal';}
const handler={
 deleteMany:async q=>{assert.equal(q.user_id,'owner');assert(q.track_id.$in.length<=100);writes++;if(mode==='lost'||mode==='normal'||mode==='switch'||mode==='read-error'||mode==='malformed')rows=rows.filter(r=>r.user_id!==q.user_id||!q.track_id.$in.includes(r.track_id));if(mode==='partial')rows=rows.filter(r=>r.id!=='1');if(mode==='lost')throw Error('Lost acknowledgement');if(mode==='switch')current=false;},
 filter:async(q,sort,limit,skip)=>{reads++;assert.equal(q.user_id,'owner');if(mode==='read-error')throw Error('Read failed');if(mode==='malformed')return [{id:'missing-track'}];return rows.filter(r=>r.user_id===q.user_id&&q.track_id.$in.includes(r.track_id)).slice(skip,skip+limit);}
};
const run=ids=>removeVerifiedLibraryItems(handler,'owner',ids,()=>current);
reset();assert.deepEqual(await run(['A','A','B']),{completed:['A','B'],remaining:[],unconfirmed:[]});assert.equal(writes,1);assert.equal(rows[0].user_id,'other');
reset();mode='partial';assert.deepEqual(await run(['A','B']),{completed:['A'],remaining:['B'],unconfirmed:[]});
reset();mode='lost';assert.deepEqual(await run(['A','B']),{completed:['A','B'],remaining:[],unconfirmed:[]});
reset();mode='read-error';const many=Array.from({length:101},(_,i)=>String(i));assert.deepEqual(await run(many),{completed:[],remaining:[],unconfirmed:many});assert.equal(writes,1);
reset();mode='malformed';assert.deepEqual(await run(['A','B']),{completed:[],remaining:[],unconfirmed:['A','B']});
reset();mode='switch';await assert.rejects(run(['A','B']),/Library changed/);assert.equal(reads,0);
reset();await assert.rejects(run([]),/Select saved songs/);assert.equal(writes,0);
reset();assert.equal((await run(many)).completed.length,101);assert.equal(writes,2);
console.log('PASS bulk library removal: eight scenarios');
