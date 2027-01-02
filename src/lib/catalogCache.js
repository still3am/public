import { base44, playlistDatabase } from "@/api/base44Client";
import { readAllPages } from "@/lib/readPages";

// The public catalog is read by several discovery screens (Home, Search, Public
// Records, Recently Added, Top Charts). Reading it on each visit is the app's
// heaviest source of entity read traffic, so these helpers read it once — in
// full, following the server's cursor so the list is never cut off at one page —
// and share the result for a short window, collapsing simultaneous calls into a
// single request.
import recovered from "@/data/recoveredAlbumIndex.json";
import {withRecoveredAlbumMetadata} from "@/lib/recoveredAlbums";
const published={is_published:true,approval_status:"approved"};
const failureStatus=error=>Number(error?.response?.status??error?.status??error?.statusCode);
const permissionDenied=error=>[401,403].includes(failureStatus(error));
export async function audience(){
 const user=await base44.auth.me().catch(error=>{
  if((error.status??error.response?.status)===401)return null;
  throw error;
 });
 if(user?.disabled||user?.is_blocked)throw Object.assign(Error("Account unavailable"),{status:403});
 if(!user?.id)return [];
 const blocks=await readAllPages(opts=>base44.entities.Block.filter({$or:[{user_id:user.id},{blocked_user_id:user.id}]},opts));
 return [...new Set(blocks.map(b=>b.user_id===user.id?b.blocked_user_id:b.user_id).filter(Boolean))];
}
const allowed=ids=>ids.length?{uploader_id:{$nin:ids}}:{};
export async function publishedPage(query,options,hidden){
 const ids=hidden??await audience();
 const page=await playlistDatabase.entities.Track.filter({$and:[published,query,allowed(ids)]},options);
 const format=t=>{
  const track=withRecoveredAlbumMetadata(t,recovered);
  return !track.audio_url?{...track,_private_audio:true}:track;
 };
 return Array.isArray(page)?page.map(format):{...page,items:page.items.map(format)};
}
const resets=[];
let catalogGeneration=0;
const resetCaches=()=>{catalogGeneration++;resets.forEach(reset=>reset());};
window.addEventListener("catalog:invalidate",resetCaches);
window.addEventListener("account:cleared",resetCaches);
const TTL = 2 * 60 * 1000;
const RETRY_AFTER_ERROR = 30 * 1000;

function makeCache(fetcher, ttl = TTL) {
  let hasValue=false,value=null,expiresAt=0,inflight=null,version=0,retryAt=0,lastFailure=null;
  resets.push(()=>{version++;hasValue=false;value=null;expiresAt=0;inflight=null;retryAt=0;lastFailure=null;});
  const read=async(fresh=false)=>{
    if(inflight)return inflight;
    // A missing initial snapshot used to bypass the error cooldown entirely.
    // Do not fire another request in a cold failure storm, even on focus.
    if(Date.now()<retryAt){if(hasValue)return value;throw lastFailure||Error('The music catalog is temporarily unavailable.');}
    if(fresh)expiresAt=0;
    if(hasValue&&Date.now()<expiresAt)return value;
    const requestVersion=version;
    let request;
    request=fetcher().then(next=>{
      // A read started before a preference/account change cannot repopulate
      // the cache with the previous account's catalogue visibility.
      if(requestVersion!==version)return read();
      value=next;hasValue=true;expiresAt=Date.now()+ttl;retryAt=0;lastFailure=null;return next;
    }).catch(error=>{
      if(requestVersion!==version)return read();
      retryAt=Date.now()+RETRY_AFTER_ERROR;expiresAt=retryAt;
      const denied=permissionDenied(error);
      if(denied){hasValue=false;value=null;}
      lastFailure=Object.assign(new Error(denied?"The music catalog is unavailable for this account.":"The music catalog is temporarily unavailable."),{status:error?.response?.status??error?.status??error?.statusCode});
      if(hasValue)return value;
      throw lastFailure;
    }).finally(()=>{if(inflight===request)inflight=null;});
    inflight=request;return request;
  };
  read.patch=apply=>{if(hasValue)value=apply(value);};
  return read;
}

// Share partial catalog pages with lightweight pickers while the full read continues.
let publishedSnapshot=[],completePublished=[];
const publishedListeners=new Set();
export const peekPublishedTracks=()=>publishedSnapshot;
export const subscribePublishedTracks=listener=>{publishedListeners.add(listener);return()=>publishedListeners.delete(listener);};
const publishSnapshot=rows=>{publishedSnapshot=rows;publishedListeners.forEach(listener=>{try{listener(rows);}catch{}});};
window.addEventListener("catalog:invalidate",()=>{completePublished=[];publishSnapshot([]);});
window.addEventListener("account:cleared",()=>{completePublished=[];publishSnapshot([]);});
export const getPublishedTracks=makeCache(async()=>{
 const partial=[],startedGeneration=catalogGeneration;
 try{
 const denied=await audience();
 const all=await readAllPages(opts=>{
  // Do not continue paging with an audience captured before an account or
  // catalog invalidation. The cache generation handles starting a new read.
  if(startedGeneration!==catalogGeneration)throw Error("Catalog changed");
  return publishedPage({is_published:true},{sort:"-created_date",...opts},denied).then(page=>{
  partial.push(...(Array.isArray(page)?page:page?.items||[]));
  if(startedGeneration===catalogGeneration)publishSnapshot([...new Map(partial.map(t=>[t.id,t])).values()]);
  return page;
  });
 });
 if(startedGeneration===catalogGeneration){completePublished=all;publishSnapshot(all);}return all;
 }catch(error){
  if(startedGeneration===catalogGeneration){
   if(permissionDenied(error)){completePublished=[];publishSnapshot([]);}
   else publishSnapshot(completePublished.length?completePublished:partial.length?[...new Map(partial.map(t=>[t.id,t])).values()]:[]);
  }
  throw error;
 }
});

// Merge authoritative song-count changes into the already-loaded browse
// snapshot without another full-catalog fetch on every qualified listen.
window.addEventListener('track-engagement:changed',event=>{
 const change=event.detail;if(!change?.trackId)return;
 const patch=Object.fromEntries(['play_count','like_count'].filter(field=>Number.isSafeInteger(change[field])&&change[field]>=0).map(field=>[field,change[field]]));
 if(!Object.keys(patch).length)return;
 const apply=rows=>Array.isArray(rows)?rows.map(row=>row.id===change.trackId?{...row,...patch}:row):rows;
 getPublishedTracks.patch(apply);
 completePublished=apply(completePublished);
 if(publishedSnapshot.some(row=>row.id===change.trackId))publishSnapshot(apply(publishedSnapshot));
});
// Most played first — the same complete catalogue, ranked.
export const getTopTracks = async (fresh=false) =>
  [...await getPublishedTracks(fresh)].sort((a,b)=>(b.play_count||0)-(a.play_count||0));


export const getArtists = makeCache(() =>
  readAllPages((opts) =>
    base44.entities.Artist.filter({}, { sort: "-updated_date", ...opts })
  )
);

// Count only the approved catalog this listener can see.
export const getCatalogCount=makeCache(async()=>{
 const hidden=await audience();
 const result=await playlistDatabase.entities.Track.count({...published,...allowed(hidden)});
 const count=typeof result==="number"?result:result?.count;
 if(!Number.isFinite(count))throw Error("Count unavailable");
 return count;
},15*60*1000);