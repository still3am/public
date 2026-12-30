// Only compare the public profile rotation with the viewer's own selections.
export function rankDiscoverPeople(people,viewer){
 const ids=new Set(Array.isArray(viewer?.top_track_ids)?viewer.top_track_ids:[]);
 if(viewer?.featured_track_id)ids.add(viewer.featured_track_id);
 return people.map(person=>{
  const favorites=new Set(Array.isArray(person.top_track_ids)?person.top_track_ids:[]);
  if(person.featured_track_id)favorites.add(person.featured_track_id);
  const shared=[...favorites].filter(id=>ids.has(id)).length;
  return {...person,shared,reason:shared===1?"1 song in common":shared>1?shared+" songs in common":person.username?"@"+person.username:person.is_artist?"Artist on PUBLIC":"Listener on PUBLIC"};
 }).sort((a,b)=>b.shared-a.shared);
}

// A discovery preview is never a substitute for private-profile access.
export function publicDiscoverCandidates(profiles,{uid,profileId,blocked,followed}){
 const seen=new Set(),privateIds=new Set(profiles.filter(row=>row?.profile_private===true).map(row=>row.user_id));
 return profiles.filter(person=>{
  const id=person?.user_id;
  if(!id||id===uid||id===profileId||person.visible!==true||privateIds.has(id)||blocked.has(id)||followed.has(id)||seen.has(id))return false;
  seen.add(id);return true;
 }).map(person=>({...person,id:person.user_id}));
}
export function discoverPosition(people,selection,scope){
 if(!people.length||selection.scope!==scope)return 0;
 const exact=people.findIndex(person=>person.id===selection.id);
 return exact>=0?exact:Math.max(0,Math.min(people.length-1,selection.index||0));
}
export function visibleDiscoverSongs(ids,rows,blocked){
 const approved=new Map(rows.filter(row=>row?.id&&row.is_published!==false&&(!row.approval_status||row.approval_status==="approved")&&!blocked.has(row.uploader_id)).map(row=>[row.id,row]));
 return [...new Set(ids)].map(id=>approved.get(id)).filter(Boolean);
}
export function discoverSwipeIntent(dx,dy){
 if(Math.abs(dy)>14&&Math.abs(dy)>Math.abs(dx))return "vertical";
 if(Math.abs(dx)>12&&Math.abs(dx)>Math.abs(dy)*1.3)return "horizontal";
 return "pending";
}
