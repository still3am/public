import { base44, playlistDatabase } from '@/api/base44Client';
import { queryClientInstance as cache } from '@/lib/query-client';
import { readAllPages } from '@/lib/readPages';
import { withReadTimeout } from '@/lib/readTimeout';

const STALE_TIME = 30_000;
const key = (viewerId, targetId, field) => ['profile-summary', viewerId, targetId, field];

window.addEventListener('account:cleared', () => cache.removeQueries({ queryKey: ['profile-summary'] }));
window.addEventListener('catalog:invalidate',()=>{
 const query={queryKey:['profile-summary'],predicate:({queryKey:[,,,field]})=>field==='tracks'||field==='totals'};
 void cache.cancelQueries(query);
 cache.removeQueries(query);
});
window.addEventListener('follows:changed', (event) => {
  const change = /** @type {CustomEvent} */ (event).detail;
  /** @type {import("@tanstack/react-query").QueryFilters} */
  const filter = {
    queryKey: ['profile-summary'],
    predicate: ({ queryKey: [, viewerId, targetId, field] }) =>
      (field === 'followers' || field === 'following' || field === 'relationship') &&
      (!change?.uid || (viewerId === change.uid && [change.uid, change.followingId].includes(targetId))),
  };
  void cache.cancelQueries(filter);
  void cache.invalidateQueries({ ...filter, refetchType: 'none' });
  if (change?.uid && change.followingId && typeof change.following === 'boolean') {
    cache.setQueryData(key(change.uid, change.followingId, 'relationship'), change.following);
  }
});

// Update only previously fetched, viewer-scoped profile totals from confirmed
// server counters. No global catalog reload or estimated +1 is needed.
window.addEventListener('track-engagement:changed',event=>{
 const change=event.detail;if(!change?.uid||!change.trackId)return;
 const patch=Object.fromEntries(['play_count','like_count'].filter(field=>Number.isSafeInteger(change[field])&&change[field]>=0).map(field=>[field,change[field]]));
 if(!Object.keys(patch).length)return;
 for(const [queryKey,tracks] of cache.getQueriesData({queryKey:['profile-summary',change.uid]})){
  const [,viewerId,targetId,field]=queryKey;
  if(field!=='tracks'||!Array.isArray(tracks)||!tracks.some(track=>track.id===change.trackId))continue;
  const updated=tracks.map(track=>track.id===change.trackId?{...track,...patch}:track);
  cache.setQueryData(queryKey,updated);
  const totals=updated.reduce((total,track)=>({plays:total.plays+(Number(track.play_count)||0),likes:total.likes+(Number(track.like_count)||0)}),{plays:0,likes:0});
  cache.setQueryData(key(viewerId,targetId,'totals'),totals);
  window.dispatchEvent(new CustomEvent('profile-engagement:changed',{detail:{uid:viewerId,targetId,totals}}));
 }
});
export function cachedProfileSummary(viewerId, targetId) {
  const read = (field) => cache.getQueryData(key(viewerId, targetId, field));
  const totals = /** @type {{plays:number, likes:number}|undefined} */ (read('totals'));
  const count = field => {
    const value = read(field);
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  };
  return {
    followers: count('followers'),
    following: count('following'),
    plays: totals?.plays ?? null,
    likes: totals?.likes ?? null,
    relationship: read('relationship') ?? null,
  };
}

function readSummary(viewerId, targetId, field, queryFn, fresh) {
  return cache.fetchQuery({
    queryKey: key(viewerId, targetId, field),
    queryFn,
    staleTime: fresh ? 0 : STALE_TIME,
    retry: false,
    networkMode: 'always',
  });
}

export function readProfileFollowCount(viewerId, targetId, field, fresh = false) {
  const filter = field === 'followers' ? { following_id: targetId } : { follower_id: targetId };
  return readSummary(viewerId, targetId, field, async () => {
    try {
      const count = await withReadTimeout(base44.entities.Follow.count(filter), 5000);
      if (Number.isInteger(count) && count >= 0) return count;
    } catch {
      // Fall back to the same paginated read used by the follow lists.
    }
    const rows = await readAllPages((options) => base44.entities.Follow.filter(filter, {
      ...options, fields: ['id'],
    }));
    return rows.length;
  }, fresh);
}

export function readProfileRelationship(viewerId, targetId, fresh = false) {
  return readSummary(viewerId, targetId, 'relationship', async () => {
    const page = await withReadTimeout(base44.entities.Follow.filter(
      { follower_id: viewerId, following_id: targetId }, '-created_date', 1
    ));
    const rows = Array.isArray(page) ? page : page?.items;
    if (!Array.isArray(rows)) throw new Error('Could not confirm follow status.');
    return rows.length > 0;
  }, fresh);
}

// Profile summaries do not need private file signing or a backend function.
const profileFields=['id','title','artist','uploader_id','uploader_name','cover_art_url','audio_url','duration_seconds','genre','explicit','is_published','approval_status','play_count','like_count','album_id','album_name','album_artist','track_number','disc_number','release_year','is_downloadable','media_type','hide_from_release_feeds'];
const summaryRows=value=>{
 if(Array.isArray(value))return value;
 if(Array.isArray(value?.items))return value.items;
 throw Error('Profile information could not load.');
};
async function requireProfileViewer(db,viewerId){
 const u=await db.auth.me();
 if(!viewerId||u?.id!==viewerId||u.disabled||u.is_blocked)throw Error('Account unavailable or changed.');
 return u;
}
export async function nativeProfileTrackRows(db,viewerId,targetId){
 await requireProfileViewer(db,viewerId);
 const own=viewerId===targetId;
 if(!own){
  const [profile,blocks]=await Promise.all([
   db.entities.PublicProfile.filter({user_id:targetId,visible:true,profile_private:{$ne:true}},'-updated_date',1,0,['user_id','visible','profile_private']),
   db.entities.Block.filter({$or:[{user_id:viewerId,blocked_user_id:targetId},{user_id:targetId,blocked_user_id:viewerId}]},'-created_date',1,0,['user_id','blocked_user_id'])
  ]);
  const row=summaryRows(profile)[0];
  if(!row||row.user_id!==targetId||row.visible!==true||row.profile_private===true||summaryRows(blocks).length)throw Error('Profile unavailable.');
 }
 const filter=own?{uploader_id:targetId}:{uploader_id:targetId,is_published:true,approval_status:'approved'};
 const tracks=await readAllPages(options=>db.entities.Track.filter(filter,{...options,sort:'-created_date',fields:profileFields}));
 await requireProfileViewer(db,viewerId);
 return tracks.filter(t=>t?.id&&t.uploader_id===targetId&&(own||t.is_published===true&&t.approval_status==='approved')).map(t=>{
  const safe=Object.fromEntries(profileFields.filter(field=>t[field]!==undefined).map(field=>[field,t[field]]));
  return {...safe,_private_audio:!safe.audio_url};
 });
}
export function readProfileTotals(viewerId,targetId,readTracks,fresh=false){
 return readSummary(viewerId,targetId,'totals',async()=>{
  const tracks=await readTracks();
  return tracks.reduce((totals,track)=>({
   plays:totals.plays+(Number(track.play_count)||0),
   likes:totals.likes+(Number(track.like_count)||0)
  }),{plays:0,likes:0});
 },fresh);
}
export function readProfileTracks(viewerId,targetId,fresh=false){
 return readSummary(viewerId,targetId,'tracks',()=>nativeProfileTrackRows(playlistDatabase,viewerId,targetId),fresh);
}

export function preloadProfileSummary(viewerId, profile) {
  const targetId = profile?.id;
  if (!viewerId || !targetId || (viewerId !== targetId && profile.profile_private)) return;
  void Promise.allSettled([
    readProfileFollowCount(viewerId, targetId, 'followers'),
    readProfileFollowCount(viewerId, targetId, 'following'),
    readProfileTotals(viewerId, targetId, () => readProfileTracks(viewerId, targetId)),
    ...(viewerId === targetId ? [] : [readProfileRelationship(viewerId, targetId)]),
  ]);
}
