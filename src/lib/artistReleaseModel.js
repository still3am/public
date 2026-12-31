export const artistKey=value=>String(value||"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").trim().replace(/\s+/g," ").toLowerCase();
export function artistReleaseNames(value){
 const credit=String(value||""),featured=/\b(?:feat(?:uring)?\.?|ft\.?)\s+/i.test(credit);
 const normalized=credit.replace(/\s*[\[(]?\b(?:feat(?:uring)?\.?|ft\.?)\s+/gi,", ");
 const names=normalized.split(/\s*(?:,|&|;|\/| x )\s*/i).map(name=>name.trim().replace(/\s+/g," ")).map(name=>featured?name.replace(/[)\]]\s*$/,"").trim():name).filter(Boolean);
 return [...new Map(names.map(name=>[artistKey(name),name])).values()];
}
// Build the notification view and the full release feed together. Match each
// catalog recording once instead of normalizing credits for every subscription.
function timestamp(value){
 if(typeof value!=="string"||!value.trim())return NaN;
 return Date.parse(value);
}
export function buildArtistReleaseViews(subscriptions,tracks){
 const byArtist=new Map(),seen=new Set(),matches=[];
 subscriptions.forEach((s,index)=>{
  if(!s?.id||!s.artist_key)return;
  let list=byArtist.get(s.artist_key);if(!list)byArtist.set(s.artist_key,list=[]);
  list.push({s,index,followed:timestamp(s.created_date),read:new Set(Array.isArray(s.read_track_ids)?s.read_track_ids:[])});
 });
 if(!byArtist.size)return {items:[],feed:[]};
 tracks.forEach((t,trackIndex)=>{
  if(!t?.id||!t.is_published||t.approval_status!=="approved")return;
  const released=t.published_at||t.created_date,when=timestamp(released);
  if(!Number.isFinite(when))return;
  const artist=t.artist,credits=new Set([artistKey(artist),...artistReleaseNames(artist).map(artistKey)]);
  for(const credit of credits)for(const entry of byArtist.get(credit)||[]){
   const {s,index,followed,read}=entry,key=s.id+":"+t.id;
   if(seen.has(key))continue;seen.add(key);
   const row={id:"release:"+key,subscription_id:s.id,user_id:s.created_by_id,type:"new_upload_from_followed",actor_id:t.uploader_id,actor_name:s.artist_name,actor:{id:t.uploader_id,display_name:s.artist_name},track_id:t.id,track:t,read:read.has(t.id),created_date:released};
   matches.push({row,when,index,trackIndex,isNew:Number.isFinite(followed)&&when>followed});
  }
 });
 // Preserve previous tie ordering (subscription order, then catalog order).
 matches.sort((a,b)=>b.when-a.when||a.index-b.index||a.trackIndex-b.trackIndex);
 return {items:matches.filter(match=>match.isNew).map(match=>match.row),feed:matches.map(match=>match.row)};
}
export function releaseNotifications(subscriptions,tracks,{includeEarlier=false}={}){
 const views=buildArtistReleaseViews(subscriptions,tracks);
 return includeEarlier?views.feed:views.items;
}
