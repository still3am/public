import {withMomentClock} from './momentStories';
import {base44} from '@/api/base44Client';
const statusOf = (error) => Number(error?.response?.status ?? error?.status);
const rows = (result) => Array.isArray(result) ? result : result.items;

async function readAll(entity, query) {
 const result = [];
 let cursor;
 do {
  const page = await entity.filter(query, { limit: 500, ...(cursor ? { cursor } : {}) });
  result.push(...rows(page));
  if (Array.isArray(page) || !page.has_more) return result;
  if (!page.next_cursor || page.next_cursor === cursor) throw Error('Moments could not finish loading.');
  cursor = page.next_cursor;
 } while (cursor);
}

async function readMomentsDirectly(action, data) {
 const user = await base44.auth.me().catch(() => null);
 const viewer = user && !user.disabled && !user.is_blocked ? user : null;

 const { Block, Follow, Moment, PublicProfile, Track } = base44.entities;
 const blocks = viewer ? await readAll(Block, { $or: [{ user_id: viewer.id }, { blocked_user_id: viewer.id }] }) : [];
 const blocked = new Set(blocks.map(row => row.user_id === viewer.id ? row.blocked_user_id : row.user_id));
 const query = { status: 'published',$or:[{lifetime:{$ne:'24h'}},{expires_at:{$gt:new Date().toISOString()}}] };
 const scope=action==='get'?data.feed_scope:data.scope;
 if(scope==='author')query.user_id=data.user_id;
 if(data.recent)query.created_date={$gte:new Date(Date.now()-86400000).toISOString()};
 const offset = action === 'get' ? 0 : Math.max(0, Math.min(100000, Math.floor(Number(data.offset) || 0)));
 if (action === 'get') query.id = data.id;
 if (scope === 'mine') query.user_id = viewer ? viewer.id : 'none';
 if (scope === 'following') {
  const follows = viewer ? await readAll(Follow, { follower_id: viewer.id }) : [];
  query.user_id = { $in: follows.map(row => row.following_id).filter(id => !blocked.has(id)) };
 }
 if (query.user_id === undefined && blocked.size) query.user_id = { $nin: [...blocked] };
 if (data.track_id) query.track_id = String(data.track_id).slice(0, 100);
 const page = rows(await Moment.filter(query, { sort: '-created_date', limit: offset + 13 })).slice(offset, offset + 13);
 const posts = page.slice(0,12).filter(post=>!blocked.has(post.user_id));
 if(action==='feed'&&offset===0&&typeof data.start_id==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(data.start_id)&&!posts.some(post=>post.id===data.start_id)){
  const anchored=rows(await Moment.filter({...query,id:data.start_id}, { sort: '-created_date', limit: 1 }))[0];
  if(anchored&&!blocked.has(anchored.user_id)&&anchored.lifetime!=='24h')posts.unshift(anchored);
 }
 const authorIds = [...new Set(posts.map(post => post.user_id))];
 const songIds = [...new Set(posts.flatMap(post => [post.track_id, ...(post.media || []).map(item => item.track_id)]).filter(Boolean))];
 const tracks = songIds.length ? await readAll(Track, { id: { $in: songIds }, is_published: true, approval_status: 'approved' }) : [];
 const profileIds = [...new Set([...authorIds, ...tracks.map(track => track.uploader_id)].filter(id => id && !blocked.has(id)))];
 const profiles = profileIds.length ? await readAll(PublicProfile, { user_id: { $in: profileIds }, visible: true }) : [];
 const people = new Map(profiles.map(profile => [profile.user_id, profile]));
 const songs = new Map(tracks.filter(track => track.uploader_id==='public-catalog-v1'||people.has(track.uploader_id)).map(track => [track.id, {
  id: track.id, title: track.title, artist: track.artist || track.uploader_name || '',
  uploader_id: track.uploader_id, cover_art_url: track.cover_art_url || '', duration_seconds: track.duration_seconds || 0,
 }]));

 const items = posts.filter(post => people.has(post.user_id) && post.lifetime !== '24h' && !(post.media || []).some(item => item.file_uri)).map(post => {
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
   ...(typeof post.flow_enabled==='boolean'?{flow_enabled:post.flow_enabled}:{}),
   ...(post.moment_style==='lyrics'&&['bold','classic','minimal'].includes(post.lyric_style)?{lyric_style:post.lyric_style}:{}),
   lifetime:post.lifetime||'keep',expires_at:post.expires_at||'',server_time:new Date().toISOString(),track_id: post.track_id, track: songs.get(post.track_id) || null, author, created_date: post.created_date,
   media: (post.media || []).map(item => {
    const track = item.type === 'image' && item.track_id !== post.track_id && songs.get(item.track_id);
    return track ? { ...item, track } : item;
   }),
   photo_autoplay: post.photo_autoplay || 'normal', clip_start: post.clip_start, clip_duration: post.clip_duration,
   music_volume: post.music_volume, original_volume: post.original_volume,
   liked: !!viewer && (post.liker_ids || []).includes(viewer.id), like_count: (post.liker_ids || []).length, can_delete: !!viewer && post.user_id === viewer.id,
  };
 });
 if (action === 'get') {
  if (!items.length) throw Error('Moment unavailable.');
  return { post: items[0] };
 }
 return { items, next_offset: offset + Math.min(12, page.length), has_more: page.length > 12 };
}

async function readBubblesDirectly() {
 const user = await base44.auth.me().catch(() => null);
 const viewer = user && !user.disabled && !user.is_blocked ? user : null;
 const { Block, Follow, Moment, PublicProfile, MomentView } = base44.entities;
 const blocks = viewer ? await readAll(Block, { $or: [{ user_id: viewer.id }, { blocked_user_id: viewer.id }] }) : [];
 const blocked = new Set(blocks.map(row => row.user_id === viewer.id ? row.blocked_user_id : row.user_id));
 const cutoff = new Date(Date.now() - 86400000).toISOString();
 const recent = (await readAll(Moment, { status: 'published', created_date: { $gte: cutoff } }))
  .filter(post => !blocked.has(post.user_id) && post.lifetime !== '24h' && !(post.media || []).some(item => item.file_uri));
 const profileIds = [...new Set(recent.map(post => post.user_id))];
 const profiles = profileIds.length ? await readAll(PublicProfile, { user_id: { $in: profileIds }, visible: true }) : [];
 const people = new Map(profiles.map(profile => [profile.user_id, profile]));
 const follows = viewer ? new Set((await readAll(Follow, { follower_id: viewer.id })).map(row => row.following_id)) : new Set();
 const viewed = viewer ? new Set((await readAll(MomentView, { user_id: viewer.id })).map(row => row.moment_id)) : new Set();
 const groups = new Map();
 for (const post of recent) {
  const author = people.get(post.user_id);
  if (!author || post.sample_author_name) continue;
  if (!groups.has(post.user_id)) groups.set(post.user_id, { user_id: post.user_id, author, is_following: follows.has(post.user_id), posts: [] });
  groups.get(post.user_id).posts.push({ id: post.id, created_date: post.created_date, lifetime: post.lifetime || 'keep', expires_at: post.expires_at || '', seen: viewed.has(post.id) });
 }
 const items = [...groups.values()].sort((a, b) => Number(b.user_id === viewer?.id) - Number(a.user_id === viewer?.id) || Number(b.is_following) - Number(a.is_following) || Date.parse(b.posts[0].created_date) - Date.parse(a.posts[0].created_date)).slice(0, 40);
 return { items, server_time: new Date().toISOString() };
}

const isUnavailable = (error) => statusOf(error) === 402 || /integration credit|Not available for the User entity/i.test(String(error?.response?.data?.error || error?.message || ''));

export async function momentsApi(action,data={}){
 const response=await base44.functions.invoke('moments',{action,...data}).catch(async error => {
  if (!isUnavailable(error)) throw error;
  if (action === 'feed' || action === 'get') return { data: await readMomentsDirectly(action, data) };
  if (action === 'bubbles') return { data: await readBubblesDirectly() };
  throw error;
 });
 if(!response?.data||response.data.error)throw Error(response?.data?.error||'Moments could not finish this request.');
 const result=response.data,post=value=>value&&typeof value.id==='string'&&typeof value.user_id==='string';
 const valid=action==='bubbles'?Array.isArray(result.items)&&result.items.every(item=>typeof item.user_id==='string'&&item.author&&Array.isArray(item.posts)&&item.posts.every(value=>typeof value?.id==='string'&&typeof value.created_date==='string')):
  action==='feed'?Array.isArray(result.items)&&result.items.every(post):
  action==='get'||action==='publish'?post(result.post):
  action==='comments'?Array.isArray(result.items)&&result.items.every(row=>row&&typeof row.id==='string'&&typeof row.author?.user_id==='string'):true;
 if(!valid)throw Error('Moments returned an incomplete response. Please retry.');
 if(['get','publish'].includes(action))result.post=withMomentClock(result.post);
 if(action==='feed')result.items=result.items.map(value=>withMomentClock(value));
 if(action==='bubbles')result.items=result.items.map(item=>({...item,posts:item.posts.map(value=>withMomentClock(value,result.server_time))}));
 return result;
}
export const momentError = (error) => {
 const message = error?.response?.data?.error || error?.message;
 if(statusOf(error)===429||/rate limit exceeded/i.test(String(message||'')))return 'PUBLIC is busy right now. Wait a few seconds, then try again.';
 if (Number(error?.status ?? error?.response?.status) === 402 ||
     /integration credit|Not available for the User entity/i.test(String(message || ''))) {
  return 'The workspace is out of integration credits, so posting, liking and commenting are paused. Browsing Moments still works.';
 }
 return message || 'Please try again.';
};