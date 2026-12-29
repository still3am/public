const idOf=event=>event?.data?.id||event?.id;
const publicTrack=row=>row?.is_published===true&&row.approval_status==='approved';
const signature=row=>JSON.stringify([row?.is_published===true,row?.approval_status||'',row?.published_at||'',row?.title||'',row?.artist||'',row?.album_name||'']);
function remember(map,id,value){map.set(id,value);if(map.size>1200)map.delete(map.keys().next().value);}
export function createPublicationTracker({now=Date.now}={}){
 const seen=new Map();
 return event=>{
  const id=idOf(event),row=event?.data;
  if(!id)return false;
  if(event.type==='delete'){remember(seen,id,{published:false,signature:''});return false;}
  if(!row||typeof row.is_published!=='boolean'||row.is_published===true&&row.approval_status===undefined)return false;
  const next={published:publicTrack(row),signature:signature(row)},before=seen.get(id);
  remember(seen,id,next);
  if(!next.published)return false;
  if(before)return !before.published||before.signature!==next.signature;
  const released=Date.parse(row.published_at||'');
  return event.type==='create'||Number.isFinite(released)&&released<=now()&&now()-released<120000;
 };
}
export function createTakedownTracker(isKnownPublished=()=>false){
 const state=new Map();
 const clear=()=>state.clear();
 const receive=event=>{
  const id=idOf(event),row=event?.data;if(!id)return null;
  const prior=state.get(id);
  if(event.type==='delete'){
   if(prior==='deleted')return null;
   remember(state,id,'deleted');return {id,notify:true,invalidate:prior==='public'||isKnownPublished(id)||prior===undefined};
  }
  if(event.type!=='update'&&event.type!=='create'||!row)return null;
  if(publicTrack(row)||row.is_published===true&&row.approval_status===undefined){if(publicTrack(row))remember(state,id,'public');return null;}
  if(row.is_published!==false&&(!['rejected','pending','private'].includes(row.approval_status)||row.is_published===true&&row.approval_status===undefined))return null;
  if(prior==='private'||prior==='deleted')return null;
  const wasPublished=prior==='public'||isKnownPublished(id)||!!row.published_at;
  remember(state,id,'private');
  // A newly seen private song can never clear the entire public catalog.
  // Notify mounted discovery views to remove it, but only invalidate the
  // shared catalog if there is evidence it used to be public.
  return {id,notify:true,invalidate:wasPublished};
 };
 return {receive,clear};
}
