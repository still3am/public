import {nativeNoteKey,requestNativeNoteSocial} from './nativeNoteSocial.js';
import {withMomentClock} from './momentStories';
import {visiblePublicMomentDates} from './homeUpdateShelf.js';
import {base44,playlistDatabase} from '@/api/base44Client';
const statusOf = (error) => Number(error?.response?.status ?? error?.status);
const rows = (result) => Array.isArray(result) ? result : result?.items || [];

async function readAll(entity, query) {
 const result = [];
 let cursor;
 do {
  const page = await entity.filter(query, { limit: 500, ...(cursor ? { cursor } : {}) });
  result.push(...rows(page));
  if (Array.isArray(page) || !page?.has_more) return result;
  if (!page.next_cursor || page.next_cursor === cursor) throw Error('Moments could not finish loading.');
  cursor = page.next_cursor;
 } while (cursor);
}

const READ_ACTIONS = new Set(['feed', 'get', 'bubbles']);
export const MOMENTS_PAUSED_NOTICE = 'Refreshing Moments is paused while the workspace is out of integration credits. Showing what loaded earlier in this session.';
export const momentsCreditError = error => {
 const detail = error?.response?.data;
 if ([401,403].includes(statusOf(error))) return false;
 return statusOf(error) === 402 || [detail?.error,detail?.message,detail?.code,error?.code,error?.message]
  .some(value => /integration[ _-]credits?|Not available for the User entity/i.test(String(value || '')));
};

// Last authorized read, kept in memory only and only for the same signed-in viewer.
const snapshots = new Map();
let generation = 0;
let viewerPromise = null;
const viewerId = () => (viewerPromise ??= base44.auth.me().then(user => user?.id || '').catch(() => ''));
export function clearMomentsSnapshots() {
 generation++;
 snapshots.clear();
 viewerPromise = null;
}
if (typeof window !== 'undefined') {
 for (const event of ['account:cleared','moments:changed','follows:changed','blocks:changed'])
  window.addEventListener(event, clearMomentsSnapshots);
}

async function snapshotKey(action, data) {
 const viewer = await viewerId();
 if (!viewer) return null;
 return JSON.stringify([viewer, action, data.scope || '', data.feed_scope || '', data.user_id || '', data.track_id || '', data.recent === true, data.offset || 0, data.start_id || '', data.id || '']);
}
const activeNow = post => !!post && (post.lifetime || 'keep') !== '24h' && (!post.expires_at || Date.parse(post.expires_at) > Date.now());
const viewable = post => activeNow(post) && !(post.media || []).some(item => item.file_uri);
function keepPermanent(result) {
 if (Array.isArray(result?.items)) {
  const items = result.items
   .map(item => item.posts ? { ...item, posts: item.posts.filter(viewable) } : item)
   .filter(item => item.posts ? item.posts.length : viewable(item));
  return items.length ? { ...result, items } : null;
 }
 return viewable(result?.post) ? result : null;
}
function remember(key, result) {
 const kept = keepPermanent(result);
 if (!kept) { snapshots.delete(key); return; }
 snapshots.set(key, kept);
 while (snapshots.size > 24) snapshots.delete(snapshots.keys().next().value);
}

// Reads the same published Moments the Moments service serves, through the app's
// own access rules, so the shelf still renders while the service cannot run.
async function viewerContext(needFollows = true) {
 const user = await base44.auth.me().catch(error => {
  if (statusOf(error) === 401) return null;
  throw error;
 });
 if (user?.disabled || user?.is_blocked) throw Object.assign(Error('Account unavailable.'), {status:403});
 const viewer = user && !user.disabled && !user.is_blocked ? user : null;
 const { Block, Follow } = base44.entities;
 const [blocks,following] = await Promise.all([viewer ? readAll(Block,{ $or:[{user_id:viewer.id},{blocked_user_id:viewer.id}] }) : [],viewer&&needFollows ? readAll(Follow,{follower_id:viewer.id}) : []]);
 const blocked = new Set(blocks.map(row => row.user_id === viewer.id ? row.blocked_user_id : row.user_id));
 const follows = new Set(following.map(row=>row.following_id));
 return { viewer, blocked, follows };
}

async function readMomentsDirectly(action, data) {
 const scope = action === 'get' ? data.feed_scope : data.scope;
 const { viewer, blocked, follows } = await viewerContext(scope === 'following');
 const { Moment, PublicProfile } = base44.entities;
 const Track=playlistDatabase.entities.Track;
 const query = { status: 'published', lifetime: { $ne: '24h' } };
 if (data.recent) query.created_date = { $gte: new Date(Date.now() - 86400000).toISOString() };
 if (action === 'get') query.id = data.id;
 if (scope === 'author') {
  if (typeof data.user_id !== 'string' || blocked.has(data.user_id)) throw Error('Moment unavailable.');
  query.user_id = data.user_id;
 }
 if (scope === 'mine') {
  if (!viewer) throw Error('Sign in to join Moments.');
  query.user_id = viewer.id;
 }
 if (scope === 'following') {
  if (!viewer) throw Error('Sign in to join Moments.');
  const ids = [...follows].filter(id => !blocked.has(id));
  if (!ids.length && action === 'feed') return {items:[], next_offset:0, has_more:false};
  query.user_id = { $in: ids };
 }
 if (query.user_id === undefined && blocked.size) query.user_id = { $nin: [...blocked] };
 if (data.track_id) query.track_id = String(data.track_id).slice(0, 100);
 const offset = action === 'get' ? 0 : Math.max(0, Math.min(100000, Math.floor(Number(data.offset) || 0)));
 const page = rows(await Moment.filter(query, { sort: '-created_date', limit: offset + 13 })).slice(offset, offset + 13);
 const posts = page.slice(0, 12).filter(post => !blocked.has(post.user_id) && viewable(post));
 if (action === 'feed' && offset === 0 && typeof data.start_id === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(data.start_id) && !posts.some(post => post.id === data.start_id)) {
  const anchored = rows(await Moment.filter({ ...query, id: data.start_id }, { sort: '-created_date', limit: 1 }))[0];
  if (anchored && !blocked.has(anchored.user_id) && viewable(anchored)) posts.unshift(anchored);
 }
 const authorIds = [...new Set(posts.map(post => post.user_id))];
 const songIds = [...new Set(posts.flatMap(post => [post.track_id, ...(post.media || []).map(item => item.track_id)]).filter(Boolean))];
 const tracks = songIds.length ? await readAll(Track, { id: { $in: songIds }, is_published: true, approval_status: 'approved' }) : [];
 const profileIds = [...new Set([...authorIds, ...tracks.map(track => track.uploader_id)].filter(id => id && !blocked.has(id)))];
 const profiles = profileIds.length ? await readAll(PublicProfile, { user_id: { $in: profileIds }, visible: true }) : [];
 const people = new Map(profiles.map(profile => [profile.user_id, profile]));
 const publicStream=track=>{
  if(track.audio_file_uri||track._private_audio||typeof track.audio_url!=="string")return "";
  try{const url=new URL(track.audio_url);return url.protocol==="https:"&&!url.username&&!url.password?url.href:"";}catch{return "";}
 };
 const songs = new Map(tracks.filter(track => track.is_published===true&&track.approval_status==="approved"&&(track.uploader_id === 'public-catalog-v1' || people.has(track.uploader_id))).map(track => [track.id, {
  id: track.id, title: track.title, artist: track.artist || track.uploader_name || '',
  uploader_id: track.uploader_id, cover_art_url: track.cover_art_url || '', duration_seconds: track.duration_seconds || 0,
  ...(publicStream(track)?{audio_url:publicStream(track)}:{}),is_published:true,approval_status:'approved',
 }]));

 const items = posts.filter(post => people.has(post.user_id)).map(post => {
  const profile = people.get(post.user_id);
  const badge = profile.is_public_admin ? 'admin' : profile.is_artist || profile.creator_role === 'artist' ? 'artist' : profile.creator_role === 'uploader' ? 'uploader' : null;
  const demo = post.sample_author_name?.trim() && /^public-moments-demo-feed-/.test(post.request_id || '');
  const author = demo ? {
   user_id: profile.user_id, display_name: post.sample_author_name.trim().slice(0, 45) + ' · Demo', avatar_url: '',
  } : {
   user_id: profile.user_id,
   display_name: profile.display_name?.trim() || profile.username?.trim() || profile.full_name?.trim() || 'PUBLIC listener',
   username: profile.username, avatar_url: profile.avatar_url, avatar_preset: profile.avatar_preset,
   avatar_video_url: profile.avatar_video_url, avatar_gif_url: profile.avatar_gif_url,
   profile_background_mode: profile.profile_background_mode, featured_track_id: profile.featured_track_id,
   profile_background_colors: profile.profile_background_colors, profile_background_speed: profile.profile_background_speed,
   profile_background_motion: profile.profile_background_motion, is_artist: badge === 'artist',
   friends_family_badge: profile.friends_family_badge, profile_badge: badge,
   moment_badge: profile.friends_family_badge ? 'friends_family' : badge,
  };
  return {
   id: post.id, user_id: post.user_id, caption: post.caption, moment_style: post.moment_style || 'media', lyric_excerpt: post.moment_style === 'lyrics' && songs.has(post.track_id) ? post.lyric_excerpt || '' : '', artist_promotion: post.artist_promotion === true,
   ...(typeof post.flow_enabled === 'boolean' ? { flow_enabled: post.flow_enabled } : {}),
   ...(post.moment_style === 'lyrics' && ['bold', 'classic', 'minimal'].includes(post.lyric_style) ? { lyric_style: post.lyric_style } : {}),
   lifetime: post.lifetime || 'keep', expires_at: post.expires_at || '', server_time: new Date().toISOString(), track_id: post.track_id, track: songs.get(post.track_id) || null, author, created_date: post.created_date,
   media: (post.media || []).map(item => {
    const track = item.type === 'image' && item.track_id !== post.track_id && songs.get(item.track_id);
    return track ? { ...item, track } : item;
   }),
   photo_autoplay: post.photo_autoplay || 'normal', clip_start: post.clip_start, clip_duration: post.clip_duration,
   music_volume: post.music_volume, original_volume: post.original_volume,
   ...directReactionState(post,viewer,blocked), can_delete: !!viewer && post.user_id === viewer.id,
  };
 });
 if (action === 'get') {
  if (!items.length) throw Error('Moment unavailable.');
  return { post: items[0] };
 }
 return { items, next_offset: offset + Math.min(12, page.length), has_more: page.length > 12 };
}


// Bounded native read of public permanent Moments only. No last-login field,
// expired Notes or private listening history enters the response.
export async function readHomePublicMomentDates(viewerId,requestedIds){
 const epoch=generation;
 const {viewer,blocked,follows}=await viewerContext();
 if(!viewer||viewer.id!==viewerId||epoch!==generation)return {};
 const ids=[...new Set(requestedIds)].filter(id=>typeof id==="string"&&follows.has(id)&&!blocked.has(id)&&id!==viewerId).slice(0,100);
 if(!ids.length)return {};
 const {Moment,PublicProfile}=base44.entities;
 const profiles=await readAll(PublicProfile,{user_id:{$in:ids},visible:true});
 const allowed=profiles.filter(profile=>profile.visible===true&&ids.includes(profile.user_id)).map(profile=>profile.user_id);
 if(!allowed.length||epoch!==generation)return {};
 const page=rows(await Moment.filter({status:"published",lifetime:"keep",user_id:{$in:allowed}},{sort:"-created_date",limit:300}));
 if(epoch!==generation||(await base44.auth.me())?.id!==viewerId)return {};
 return visiblePublicMomentDates(page,allowed);
}

async function readBubblesDirectly() {
 const { viewer, blocked, follows } = await viewerContext();
 const { Moment, PublicProfile, MomentView } = base44.entities;
 const cutoff = new Date(Date.now() - 86400000).toISOString();
 const recent = (await readAll(Moment, { status: 'published', lifetime: { $ne: '24h' }, created_date: { $gte: cutoff } }))
  .filter(post => !blocked.has(post.user_id) && viewable(post));
 const profileIds = [...new Set(recent.map(post => post.user_id))];
 const profiles = profileIds.length ? await readAll(PublicProfile, { user_id: { $in: profileIds }, visible: true }) : [];
 const people = new Map(profiles.map(profile => [profile.user_id, profile]));
 const viewed = viewer ? new Set((await readAll(MomentView, { user_id: viewer.id })).map(row => row.moment_id)) : new Set();
 const groups = new Map();
 for (const post of recent) {
  const author = people.get(post.user_id);
  if (!author || post.sample_author_name) continue;
  if (!groups.has(post.user_id)) groups.set(post.user_id, { user_id: post.user_id, author, is_following: follows.has(post.user_id), posts: [] });
  groups.get(post.user_id).posts.push({ id: post.id, created_date: post.created_date, lifetime: post.lifetime || 'keep', expires_at: post.expires_at || '', seen: viewed.has(post.id) });
 }
 const items = [...groups.values()].sort((a, b) => Number(b.user_id === viewer?.id) - Number(a.user_id === viewer?.id) || Number(b.is_following) - Number(a.is_following) || Date.parse(b.posts[0].created_date) - Date.parse(a.posts[0].created_date)).slice(0, 40);
 return { items, server_time: new Date().toISOString(), nativePartial:true };
}

async function readDirect(action, data) {
 if (action === 'bubbles') return readBubblesDirectly();
 return readMomentsDirectly(action, data);
}

// Native song-only publishing keeps ordinary feed activity independent of
// AI moderation and file upload services. Client selection is UX only; the
// authenticated actor repeats all validation before creating anything.
const nativeCaptions=new Set(['','On repeat','Current mood','Tonight’s soundtrack','A favorite']);
export const isNativeSongMoment=d=>!!d&&d.lifetime==='keep'&&['artwork','card'].includes(d.moment_style)&&Array.isArray(d.media)&&d.media.length===0&&d.lyric_excerpt===''&&d.artist_promotion===false&&d.rights_confirmed===true&&typeof d.caption==='string'&&nativeCaptions.has(d.caption.trim());
async function publishNativeSongMoment(data){
 if(!isNativeSongMoment(data)||typeof base44.actors?.PublicMomentFeed!=='function')return null;
 const user=await base44.auth.me();
 if(!user?.id||user.disabled||user.is_blocked)throw Object.assign(Error('Account unavailable.'),{status:403});
 try{
  const result=await base44.actors.PublicMomentFeed(user.id).publishSongMoment(data);
  if((await base44.auth.me())?.id!==user.id||result?.post?.user_id!==user.id||typeof result?.post?.id!=='string')throw Error('Your Moment was not confirmed. Reopen the composer.');
  return result;
 }catch(error){
  // Do not reroute permission failures or uncertain writes.
  if([404,501].includes(statusOf(error)))return null;
  const message=String(error?.response?.data?.error||error?.response?.data?.message||error?.message||'');
  if(statusOf(error)===422&&message.includes('Choose a song with available public playback.'))return null;
  throw error;
 }
}

// Aggregate the already-authorized feed data. Never return reactor identities.
function directReactionState(post,viewer,blocked){
 const selected=new Map((post.liker_ids||[]).filter(id=>!blocked.has(id)).map(id=>[id,'❤️']));
 for(const row of post.emoji_reactions||[])if(row?.user_id&&!blocked.has(row.user_id)&&typeof row.emoji==='string'&&row.emoji)selected.set(row.user_id,row.emoji);
 const counts=new Map();for(const choice of selected.values())counts.set(choice,(counts.get(choice)||0)+1);
 const mine=viewer?selected.get(viewer.id)||'':'';
 return {liked:mine==='❤️',like_count:counts.get('❤️')||0,reactions:{mine,total:selected.size,counts:[...counts].map(([emoji,count])=>({emoji,count}))}};
}

const nativeDiscussionActions=new Set(['react','comments','replies','comment','delete_comment']);
const nativeEmojiPattern=/^(?:\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3|\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?(?:\u200D\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?)*|[\u{1F3F4}][\u{E0020}-\u{E007E}]+\u{E007F})$/u;
export function isNativeDiscussion(action,data){
 if(!nativeDiscussionActions.has(action)||!data)return false;
 const note=data.note_owner!==undefined||data.note_key!==undefined;
 if(note){if(action==='react'||!nativeNoteKey(data.note_owner,data.note_key)||JSON.parse(data.note_key)[0]!==data.id)return false;}
 else if(!(/^[A-Za-z0-9_-]{1,100}$/.test(data.id||'')))return false;
 if(action!=='comment')return true;
 return !data.gif_id&&typeof data.body==='string'&&data.body.length<=1000&&!!data.body.trim()&&typeof Intl.Segmenter==='function'&&[...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(data.body)].every(({segment})=>/^\s+$/u.test(segment)||nativeEmojiPattern.test(segment));
}
async function nativeDiscussion(action,data){
 if(!isNativeDiscussion(action,data))return null;
 if(data.note_owner!==undefined)return requestNativeNoteSocial(base44,action,data.note_owner,data.note_key,data);
 if(typeof base44.actors?.PublicMomentDiscussion!=='function')return null;
 const user=await base44.auth.me().catch(error=>{if(statusOf(error)===401)return null;throw error;});
 if(!user?.id)return null;
 if(user.disabled||user.is_blocked)throw Object.assign(Error('Account unavailable.'),{status:403});
 const payload={action,id:data.id};
 for(const name of ['emoji','offset','parent_id','body','request_id','comment_id'])if(data[name]!==undefined)payload[name]=data[name];
 try{
  const result=await base44.actors.PublicMomentDiscussion(data.id).interact(payload);
  if(result?.nativeUnsupported===true)return null;
  if((await base44.auth.me())?.id!==user.id)throw Object.assign(Error('Account changed.'),{status:401});
  if(action==='react'&&(!result?.reactions||result.reactions.mine!==data.emoji||!Array.isArray(result.reactions.counts)||!Number.isFinite(result.reactions.total)))throw Error('Your reaction was not confirmed.');
  if(['comment','delete_comment'].includes(action)&&result?.success!==true)throw Error('Your comment was not confirmed.');
  if(['comments','replies'].includes(action)&&(!Array.isArray(result?.items)||!Number.isSafeInteger(result.next_offset)))throw Error('Discussion could not be confirmed.');
  return result;
 }catch(error){
  const message=String(error?.response?.data?.error||error?.response?.data?.message||error?.message||'');
  // Only an explicit unsupported scope routes to the existing moderated
  // service. Permission denials and uncertain writes are never retried.
  if(statusOf(error)===422&&message.includes('Use the regular Moments discussion service for this content.'))return null;
  if([404,501].includes(statusOf(error))&&/actor.*(?:not found|not available|unsupported)/i.test(message))return null;
  throw error;
 }
}

export async function momentsApi(action,data={}){
 const epoch = generation;
 const read = READ_ACTIONS.has(action);
 let direct;
 if(action==='publish')direct=await publishNativeSongMoment(data);
 if(nativeDiscussionActions.has(action))direct=await nativeDiscussion(action,data);
 if(action==="get"){
  try{direct=await readDirect(action,data);}catch(error){
   if ([401,403].includes(statusOf(error))) throw error;
   // Expiring and protected posts require the service.
  }
 }
 const response=direct?{data:direct}:await base44.functions.invoke('moments',{action,...data}).then(reply => {
  if (reply?.data?.error || Number(reply?.status) >= 400) {
   throw Object.assign(Error(reply?.data?.error || reply?.data?.message || 'Moments could not finish this request.'), {response:reply});
  }
  return reply;
 }).catch(async error => {
  if(action==='publish'&&momentsCreditError(error)&&!isNativeSongMoment(data))throw Error('This Moment needs a service that is temporarily limited. To share a song now, choose Keep on Moments with artwork or a song card and leave the caption blank or use On repeat, Current mood, Tonight’s soundtrack, or A favorite.');
  if (!read || !momentsCreditError(error)) throw error;
  if (epoch !== generation) throw error;
  if (action === 'get') throw error;
  try { return { data: await readDirect(action, data) }; }
   catch (failure) { if ([401,403,404].includes(statusOf(failure))) throw failure; }
  const key = await snapshotKey(action, data);
  const saved = key ? snapshots.get(key) : null;
  const available = keepPermanent(saved);
  if (!available || generation !== epoch) throw error;
  return { data: { ...available, stale: true } };
 });
 if(read && generation !== epoch) throw Error("Moments changed. Please refresh.");
 if(!response?.data||response.data.error)throw Error(response?.data?.error||'Moments could not finish this request.');
 const result=response.data,post=value=>value&&typeof value.id==='string'&&typeof value.user_id==='string';
 const valid=action==='bubbles'?Array.isArray(result.items)&&result.items.every(item=>typeof item.user_id==='string'&&item.author&&Array.isArray(item.posts)&&item.posts.every(value=>typeof value?.id==='string'&&typeof value.created_date==='string')):
  action==='feed'?Array.isArray(result.items)&&result.items.every(post):
  action==='get'||action==='publish'?post(result.post):
  ['comments','replies'].includes(action)?Array.isArray(result.items)&&result.items.every(row=>row&&typeof row.id==='string'&&typeof row.author?.user_id==='string')&&(!result.has_more||Number.isSafeInteger(result.next_offset)&&result.next_offset>(data.offset||0)):
  ['comment','delete_comment','delete','share','seen'].includes(action)?result.success===true:
  action==='react'?result.reactions?.mine===data.emoji&&Number.isFinite(result.reactions.total)&&Array.isArray(result.reactions.counts):true;
 if(!valid)throw Error('Moments returned an incomplete response. Please retry.');
 if(['get','publish'].includes(action))result.post=withMomentClock(result.post);
 if(action==='feed')result.items=result.items.map(value=>withMomentClock(value));
 if(action==='bubbles')result.items=result.items.map(item=>({...item,posts:item.posts.map(value=>withMomentClock(value,result.server_time))}));
 if(read && action !== 'get' && !result.stale)snapshotKey(action,data).then(key=>{if(key && generation === epoch)remember(key,result);}).catch(()=>{});
 return result;
}
export const momentError = (error) => {
 const message = error?.response?.data?.error || error?.message;
 if(statusOf(error)===429||/rate limit exceeded/i.test(String(message||'')))return 'PUBLIC is busy right now. Wait a few seconds, then try again.';
 if (momentsCreditError(error)) {
  return 'Moments is temporarily limited. Please try again later.';
 }
 return message || 'Please try again.';
};