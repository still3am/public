import {withReadTimeout} from './readTimeout.js';
// Private saves use the entity API's established array endpoint. Keep every
// request under the caller's own permissions; no service role or integration.
export async function readLibraryRows(handler,query,{one=false,sort="id",isCurrent=()=>true}={}){
 const limit=one?1:500,out=[],seen=new Set();
 for(let page=0;page<200;page++){
  if(!isCurrent())throw Error("Library changed");
  const result=await withReadTimeout(handler.filter(query,sort,limit,page*limit,['id','track_id']),15000,'Saved songs took too long to load. Please retry.');
  if(!isCurrent())throw Error("Library changed");
  const rows=Array.isArray(result)?result:result?.items;
  if(!Array.isArray(rows))throw Error("Saved songs could not be read");
  let added=0;
  for(const row of rows)if(row?.id&&!seen.has(row.id)){seen.add(row.id);out.push(row);added++;}
  if(one||rows.length<limit)return out;
  if(!added)throw Error('Your library pagination stalled. Please retry.');
 }
 throw Error("Your library could not finish loading. Please try again.");
}

// The remove request may reach the server even if its acknowledgement is lost.
// Only report success after a fresh owner-scoped read proves the row is gone.
export async function removeVerifiedLibraryItem(handler,uid,trackId,isCurrent=()=>true){
 if(typeof uid!=='string'||!uid||typeof trackId!=='string'||!trackId)throw Error('Select a saved song first.');
 if(!isCurrent())throw Error('Library changed');
 const query={user_id:uid,track_id:trackId};
 let failure;
 try{
  const result=await handler.deleteMany(query);
  if(result?.success===false)failure=Error('Library removal was not confirmed.');
 }catch(error){failure=error;}
 if(!isCurrent())throw Error('Library changed');
 let remaining;
 try{remaining=await readLibraryRows(handler,query,{one:true,isCurrent});}
 catch(error){throw failure||error;}
 if(remaining.length)throw failure||Error('The song is still saved in your library.');
 return true;
}
