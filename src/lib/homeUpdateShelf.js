// Home is ordered by public updates, never login or listening activity.
const DAY=86400000;
const date=value=>typeof value==="string"?Date.parse(value):NaN;
const validTime=(value,now)=>Number.isFinite(value)&&value>0&&value<=now+60000?Math.min(value,now):0;
export function latestHomeUpdate(person,now=Date.now()){
 const post=Math.max(0,...(Array.isArray(person?.posts)?person.posts:[]).map(row=>validTime(date(row.created_date),now)));
 const note=person?.note,expires=date(note?.expires_at);
 // Notes have a fixed 24h lifetime, and the actor's expiration is authoritative.
 const noteTime=note&&expires>now?validTime(expires-DAY,now):0;
 return Math.max(post,noteTime);
}
export function orderHomeUpdatePeople(people,viewerId,now=Date.now()){
 return people.map((person,index)=>{const time=latestHomeUpdate(person,now);return {person,index,time,active:time>0||!!person.posts?.length};})
  .sort((a,b)=>Number(b.person.user_id===viewerId)-Number(a.person.user_id===viewerId)||Number(b.active)-Number(a.active)||b.time-a.time||Number(!!b.person.has_unseen)-Number(!!a.person.has_unseen)||a.index-b.index)
  .map(row=>row.person);
}
// Only existing, visible *permanent public posts* establish a displayable age.
// Unknown or expired/private activity must never be treated as an absence.
export function visiblePublicMomentDates(records,allowedIds,now=Date.now()){
 const allowed=new Set(allowedIds),seen=new Set(),dates=Object.create(null);
 const sorted=[...records].sort((a,b)=>(date(b.created_date)||0)-(date(a.created_date)||0));
 for(const row of sorted){
  if(!allowed.has(row.user_id)||seen.has(row.user_id))continue;
  seen.add(row.user_id);
  const posted=validTime(date(row.created_date),now),expiry=row.expires_at?date(row.expires_at):Infinity;
  if(row.status!=="published"||row.lifetime!=="keep"||!posted||!(expiry>now)||row.sample_author_name||(row.media||[]).some(item=>item?.file_uri)||row.visibility&&row.visibility!=="public"||row.audience&&row.audience!=="public")continue;
  dates[row.user_id]=posted;
 }
 return dates;
}
export function homeMomentAge(person,dates,now=Date.now(),historyComplete=true){
 if(!historyComplete||!person?.user_id||person.note||person.posts?.length||!(dates&&Object.hasOwn(dates,person.user_id)))return null;
 const time=dates[person.user_id];
 if(!Number.isFinite(time)||time<=0||time>now)return null;
 const days=Math.floor((now-time)/DAY);
 return days>=7?days:null;
}

// Require an authenticated viewer and matching visibility scope before rendering any retained response.
export function homeViewerSnapshot(snapshot,viewer,key){
 return viewer&&snapshot?.viewer===viewer&&(key===undefined||snapshot.key===key)?snapshot:null;
}
