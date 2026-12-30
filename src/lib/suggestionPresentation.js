// Pure view helpers. Never keep a suggestion/vote response from a previous
// authenticated workspace, or permit late list reads to replace newer writes.
export function createSuggestionEpoch(){
 let epoch=0;return {start(){return ++epoch;},invalidate(){epoch++;},current(value){return value===epoch;}};
}
const validId=value=>typeof value==="string"&&value.length>0;
const correlation=row=>validId(row?.user_id)&&typeof row?.submission_key==="string"&&/^[a-f0-9-]{36}$/i.test(row.submission_key)?row.user_id+":"+row.submission_key:null;
const older=(a,b)=>String(a.created_date||"").localeCompare(String(b.created_date||""))||String(a.id).localeCompare(String(b.id));
const voteIds=row=>new Set((Array.isArray(row?.voter_ids)?row.voter_ids:[]).filter(validId));
export function normalizeSuggestions(rows,uid){
 const unique=new Map(),keys=new Map();
 for(const row of rows||[]){
  if(!validId(row?.id)||unique.has(row.id))continue;
  const ids=voteIds(row);
  const key=correlation(row),previous=key&&keys.get(key);
  if(previous&&older(previous,row)<=0)continue;
  if(previous)unique.delete(previous.id);
  if(key)keys.set(key,row);
  unique.set(row.id,{...row,voted:!!uid&&ids.has(uid),vote_count:ids.size});
 }
 return [...unique.values()];
}
export function reconcileVote(row,uid,id){
 if(!uid||row?.id!==id||!Array.isArray(row.voter_ids))return null;
 const ids=voteIds(row);return {voted:ids.has(uid),vote_count:ids.size};
}
export function mergeSuggestion(rows,row){
 const key=correlation(row),same=rows.filter(x=>x.id===row.id||key&&correlation(x)===key);
 const canonical=same.reduce((best,x)=>x.id!==row.id&&older(x,best)<0?x:best,row);
 return [canonical,...rows.filter(x=>x.id!==row.id&&(!key||correlation(x)!==key))];
}
export function matchingSubmission(rows,uid,payload){
 if(!Array.isArray(rows))throw Error("Submission check unavailable");
 const candidates=rows.filter(row=>row?.user_id===uid&&row?.submission_key===payload.submission_key);
 if(candidates.some(row=>!validId(row.id)||row.title!==payload.title||String(row.details||"")!==payload.details||row.category!==payload.category))throw Error("Submission differs");
 return candidates[0]||null;
}
const fold=value=>String(value??"").normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().trim().replace(/\s+/g," ");
export function filterSuggestions(rows,{blocked=new Set(),sort="recent",statusFilter="all",filter="all",query=""}={}){
 const q=fold(query);
 const visible=rows.filter(row=>!blocked.has(row.user_id)&&(statusFilter==="all"||row.status===statusFilter)&&(filter==="all"||row.category===filter)&&(!q||[row.title,row.details,row.user_name].some(value=>fold(value).includes(q))));
 if(sort==="top")visible.sort((a,b)=>(b.vote_count||0)-(a.vote_count||0)||String(b.created_date||"").localeCompare(String(a.created_date||""))||String(a.id).localeCompare(String(b.id)));
 else visible.sort((a,b)=>String(b.created_date||"").localeCompare(String(a.created_date||""))||String(a.id).localeCompare(String(b.id)));
 return visible;
}
