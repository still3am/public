import {withReadTimeout} from './readTimeout.js';

const unique=values=>[...new Set(values)];
const tagKey=value=>String(value).toLocaleLowerCase();
export function organizationPatch(row,{applyFolder,folder,applyTags,tags,tagMode}){
 const patch={id:row.id};
 if(applyFolder)patch.folder=String(folder||'').trim().slice(0,80);
 if(applyTags){
  const names=[...new Map(String(tags||'').split(',').map(v=>v.trim()).filter(Boolean).map(v=>[tagKey(v),v])).values()].slice(0,20);
  const previous=Array.isArray(row.tags)?row.tags.filter(v=>typeof v==='string'):[];
  const keys=new Set(names.map(tagKey));
  patch.tags=tagMode==='replace'?names:tagMode==='remove'?previous.filter(v=>!keys.has(tagKey(v))):[...new Map([...previous,...names].map(v=>[tagKey(v),v])).values()];
 }
 return patch;
}
function hasPatch(row,patch){
 return !!row&&(!('folder'in patch)||(row.folder||'')===patch.folder)&&(!('tags'in patch)||JSON.stringify(row.tags||[])===JSON.stringify(patch.tags));
}
// Native entity API; no broader playlist or Track permissions are involved.
async function readOwnedRows(handler,uid,ids,current){
 const filter={user_id:uid,track_id:{$in:ids}},set=new Set(ids),rows=[],seen=new Set(),limit=500;
 for(let page=0;page<200;page++){
  if(!current())throw Error('Library changed');
  const result=await withReadTimeout(handler.filter(filter,'id',limit,page*limit,['id','user_id','track_id','folder','tags']),15000);
  if(!current())throw Error('Library changed');
  const data=Array.isArray(result)?result:result?.items;
  if(!Array.isArray(data)||data.some(row=>!row?.id||row.user_id!==uid||!set.has(row.track_id)||seen.has(row.id))||new Set(data.map(row=>row.id)).size!==data.length||(result?.has_more&&data.length<limit))throw Error('Could not verify saved songs');
  for(const row of data){seen.add(row.id);rows.push(row);}
  if(data.length<limit)return rows;
 }
 throw Error('Saved-song list is too large to verify');
}
export async function organizeSavedSongs(handler,uid,trackIds,options,current=()=>true){
 if(typeof uid!=='string'||!uid||!Array.isArray(trackIds)||!trackIds.length||trackIds.some(id=>typeof id!=='string'||!id)||(!options.applyFolder&&!options.applyTags)||!['add','remove','replace'].includes(options.tagMode))throw Error('Choose saved songs and what to change');
 const ids=unique(trackIds),completed=[],unconfirmed=[];
 for(let start=0;start<ids.length;start+=100){
  if(!current())throw Error('Library changed');
  const batch=ids.slice(start,start+100);let before;
  try{before=await readOwnedRows(handler,uid,batch,current);}catch(error){if(!current())throw error;unconfirmed.push(...ids.slice(start));break;}
  const patches=before.map(row=>organizationPatch(row,options)),changed=patches.filter((patch,index)=>!hasPatch(before[index],patch));
  // A lost acknowledgement is not proof of failure, nor of success.
  for(let i=0;i<changed.length;i+=100){
   if(!current())throw Error('Library changed');
   try{await handler.bulkUpdate(changed.slice(i,i+100));}catch{break;}
  }
  if(!current())throw Error('Library changed');
  let after;
  try{after=changed.length?await readOwnedRows(handler,uid,batch,current):before;}catch(error){if(!current())throw error;unconfirmed.push(...ids.slice(start));break;}
  const byId=new Map(after.map(row=>[row.id,row]));
  for(const id of batch){
   const targets=before.filter(row=>row.track_id===id),same=after.filter(row=>row.track_id===id);
   const successful=targets.length>0&&same.length===targets.length&&targets.every(row=>hasPatch(byId.get(row.id),patches.find(p=>p.id===row.id)));
   (successful?completed:unconfirmed).push(id);
  }
 }
 return {completed,unconfirmed};
}
