import assert from 'node:assert/strict';
import {removeVerifiedLibraryItem} from '../src/lib/libraryRows.js';
const own={user_id:'owner',track_id:'song'};
let rows,delError,readError,partial,current,reads,deletes;
function reset(){rows=[{id:'a',track_id:'song'},{id:'b',track_id:'song'}];delError=null;readError=null;partial=false;current=true;reads=0;deletes=0;}
const h={deleteMany:async q=>{assert.deepEqual(q,own);deletes++;if(partial)rows=rows.slice(1);else rows=[];if(delError)throw delError;return {success:true};},filter:async(q,sort,limit)=>{assert.deepEqual(q,own);assert.equal(limit,1);reads++;if(readError)throw readError;return rows.slice(0,limit);}};
reset();assert.equal(await removeVerifiedLibraryItem(h,'owner','song',()=>current),true);assert.equal(deletes,1);assert.equal(reads,1);
reset();partial=true;await assert.rejects(removeVerifiedLibraryItem(h,'owner','song',()=>current),/still saved/);
reset();delError=Object.assign(Error('Network failed'),{status:503});assert.equal(await removeVerifiedLibraryItem(h,'owner','song',()=>current),true);
reset();partial=true;delError=Object.assign(Error('Denied'),{status:403});await assert.rejects(removeVerifiedLibraryItem(h,'owner','song',()=>current),/Denied/);
reset();readError=Error('Cannot confirm');await assert.rejects(removeVerifiedLibraryItem(h,'owner','song',()=>current),/Cannot confirm/);
reset();const switched={...h,deleteMany:async q=>{await h.deleteMany(q);current=false;return true;}};await assert.rejects(removeVerifiedLibraryItem(switched,'owner','song',()=>current),/Library changed/);assert.equal(reads,0);
reset();current=false;await assert.rejects(removeVerifiedLibraryItem(h,'owner','song',()=>current),/Library changed/);assert.equal(deletes,0);
reset();await assert.rejects(removeVerifiedLibraryItem(h,'','song',()=>current),/Select a saved song/);
console.log('PASS owner-scoped deletion confirmation: eight scenarios');
