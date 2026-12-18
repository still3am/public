import {withMomentClock} from './momentStories';
import {base44} from '@/api/base44Client';
const statusOf = (error) => Number(error?.response?.status ?? error?.status);

const READ_ACTIONS = new Set(['feed', 'get', 'bubbles']);
export const MOMENTS_PAUSED_NOTICE = 'Refreshing Moments is paused while the workspace is out of integration credits. Showing what loaded earlier in this session.';
export const momentsCreditError = (error) => statusOf(error) === 402 || /integration credit|Not available for the User entity/i.test(String(error?.response?.data?.error || error?.message || ''));

// Authorized reads are remembered in memory only, for the same signed-in viewer,
// so a credit outage keeps what already loaded on screen without widening access.
const snapshots = new Map();
let viewerPromise = null;
const viewerId = () => (viewerPromise ??= base44.auth.me().then(user => user?.id || '').catch(() => ''));
export function clearMomentsSnapshots() {
 snapshots.clear();
 viewerPromise = null;
}
if (typeof window !== 'undefined') window.addEventListener('account:cleared', clearMomentsSnapshots);

async function snapshotKey(action, data) {
 const viewer = await viewerId();
 if (!viewer) return null;
 return JSON.stringify([viewer, action, data.scope || '', data.feed_scope || '', data.user_id || '', data.track_id || '', data.recent === true, data.offset || 0, data.start_id || '', data.id || '']);
}
const permanent = post => !!post && (post.lifetime || 'keep') !== '24h' && (!post.expires_at || Date.parse(post.expires_at) > Date.now());
function keepPermanent(result) {
 if (Array.isArray(result?.items)) {
  const items = result.items
   .map(item => item.posts ? { ...item, posts: item.posts.filter(permanent) } : item)
   .filter(item => item.posts ? item.posts.length : permanent(item));
  return items.length ? { ...result, items } : null;
 }
 return permanent(result?.post) ? result : null;
}
function remember(key, result) {
 const kept = keepPermanent(result);
 if (!kept) return;
 snapshots.set(key, kept);
 while (snapshots.size > 24) snapshots.delete(snapshots.keys().next().value);
}

export async function momentsApi(action,data={}){
 const read = READ_ACTIONS.has(action);
 const response=await base44.functions.invoke('moments',{action,...data}).catch(async error => {
  if (!read || !momentsCreditError(error)) throw error;
  const key = await snapshotKey(action, data);
  const saved = key ? snapshots.get(key) : null;
  if (!saved) throw error;
  return { data: { ...saved, stale: true } };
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
 if(read&&!result.stale)snapshotKey(action,data).then(key=>{if(key)remember(key,result);}).catch(()=>{});
 return result;
}
export const momentError = (error) => {
 const message = error?.response?.data?.error || error?.message;
 if(statusOf(error)===429||/rate limit exceeded/i.test(String(message||'')))return 'PUBLIC is busy right now. Wait a few seconds, then try again.';
 if (momentsCreditError(error)) {
  return 'The workspace is out of integration credits, so this action is paused. Browsing Moments still works.';
 }
 return message || 'Please try again.';
};