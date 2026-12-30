// The same ordering rule is used by the UI and by the IndexedDB transaction.
export function offlineOrderRows(rows,ids){
 const newest=(a,b)=>(Number(b._savedAt)||0)-(Number(a._savedAt)||0);
 const all=[...rows];
 if(!Array.isArray(ids)||!ids.length)return all.sort(newest);
 const byId=new Map(all.map(row=>[row.id,row])),ordered=[...new Set(ids)],chosen=new Set(ordered);
 return [...all.filter(row=>!chosen.has(row.id)).sort(newest),...ordered.map(id=>byId.get(id)).filter(Boolean)];
}
export const sameOfflineOrder=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((id,index)=>id===b[index]);
export function validOfflineReorder(expected,next){
 if(!Array.isArray(expected)||!Array.isArray(next)||!expected.length||expected.length!==next.length)return false;
 const set=new Set(expected);
 return set.size===expected.length&&expected.every(id=>typeof id==='string'&&id.length>0)&&new Set(next).size===next.length&&next.every(id=>set.has(id));
}
export function offlineDropOrder(expected,current,result){
 if(!sameOfflineOrder(expected,current)||!result?.source||!result.destination||result.source.droppableId!==result.destination.droppableId)return null;
 const from=result.source.index,to=result.destination.index;
 if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||from>=expected.length||to>=expected.length||from===to||expected[from]!==result.draggableId)return null;
 const next=[...expected];next.splice(to,0,next.splice(from,1)[0]);return validOfflineReorder(expected,next)?next:null;
}
const normalize=value=>String(value??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' ');
export function offlineView(tracks,query,sort){
 const term=normalize(query),rows=tracks.filter(track=>!term||[track.title,track.artist,track.uploader_name].some(v=>normalize(v).includes(term)));
 if(sort==='title')rows.sort((a,b)=>String(a.title??'').localeCompare(String(b.title??'')));
 if(sort==='artist')rows.sort((a,b)=>String(a.artist??'').localeCompare(String(b.artist??''))||String(a.title??'').localeCompare(String(b.title??'')));
 return rows;
}
export const knownOfflineDuration=value=>typeof value==='number'&&Number.isFinite(value)&&value>0;
export function offlineStorageSummary(records){
 let seconds=0,known=0,bytes=0;
 for(const row of records){
  if(knownOfflineDuration(row.duration_seconds)){seconds+=row.duration_seconds;known++;}
  const size=typeof row._size==='number'&&Number.isFinite(row._size)&&row._size>0?row._size:row._blob?.size;
  if(typeof size==='number'&&Number.isFinite(size)&&size>0)bytes+=size;
 }
 const hours=Math.floor(seconds/3600),minutes=Math.floor(seconds%3600/60);
 const duration=known?(hours?hours+' hr '+minutes+' min':minutes?minutes+' min':Math.max(1,Math.floor(seconds))+' sec')+(known<records.length?' known':''):'Duration unavailable';
 return {duration,bytes};
}
