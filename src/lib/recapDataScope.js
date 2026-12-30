import {recapBounds} from './recapModel.js';
export function recapTrackIds(sessions=[],events=[],selection){
 if(!selection)return [];
 const {start,end}=recapBounds(selection.period,selection.date);
 const within=value=>typeof value==="string"&&value.length>0&&Number.isFinite(Date.parse(value))&&Date.parse(value)>=start.getTime()&&Date.parse(value)<end.getTime();
 const ids=new Set();
 for(const row of sessions)if(row?.session_key&&row.track_id&&Number.isFinite(row.listened_seconds)&&row.listened_seconds>=5&&within(row.started_at))ids.add(row.track_id);
 for(const row of events)if(row?.track_id&&within(row.created_date))ids.add(row.track_id);
 return [...ids].sort();
}
export const recapCatalogScope=(uid,selection,ids,blocked,revision)=>JSON.stringify([uid,selection?.period,selection?.value,ids,[...blocked].sort(),revision]);
export function publicRecapTracks(rows,ids,blocked){
 const allowed=new Set(ids),seen=new Set();
 return (rows||[]).filter(t=>{if(!t?.id||seen.has(t.id)||!allowed.has(t.id)||t.is_published!==true||t.approval_status!=="approved"||blocked.has(t.uploader_id))return false;seen.add(t.id);return true;});
}
