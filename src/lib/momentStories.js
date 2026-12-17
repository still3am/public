export const MOMENT_DAY=86400000;
export function withMomentClock(post,serverTime=post?.server_time,now=Date.now()){
 if(!post)return post;
 const server=Date.parse(serverTime),reference=Number.isFinite(server)?server:now;
 const expiry=Date.parse(post.expires_at),created=Date.parse(post.created_date);
 return {...post,_expires_local_at:post.lifetime==='24h'?(Number.isFinite(expiry)?now+expiry-reference:0):Infinity,_recent_until:Number.isFinite(created)?now+created+MOMENT_DAY-reference:0};
}
export const momentAvailable=(post,now=Date.now())=>!!post&&post.status!=='deleted'&&post.status!=='expired'&&(post.lifetime!=='24h'||(post._expires_local_at??Date.parse(post.expires_at))>now);
export function recentMomentPeople(items,uid,now=Date.now()){
 return items.map(item=>({...item,posts:item.posts.filter(post=>momentAvailable(post,now)&&(post._recent_until??Date.parse(post.created_date)+MOMENT_DAY)>now)})).filter(item=>item.posts.length).map(item=>({...item,has_unseen:item.posts.some(post=>!post.seen),latest_id:item.posts[0].id,has_temporary:item.posts.some(post=>post.lifetime==='24h')})).sort((a,b)=>Number(b.user_id===uid)-Number(a.user_id===uid)||Number(Boolean(b.is_following))-Number(Boolean(a.is_following))||Number(b.has_unseen)-Number(a.has_unseen)||Date.parse(b.posts[0].created_date)-Date.parse(a.posts[0].created_date));
}
export function momentPeopleParam(value){return [...new Set(String(value||'').split(',').filter(id=>/^[a-zA-Z0-9_-]{1,100}$/.test(id)))].slice(0,40);}
export function nextMomentDeadline(posts,now=Date.now()){
 return Math.min(Infinity,...posts.flatMap(post=>[post._expires_local_at,post._recent_until].filter(time=>Number.isFinite(time)&&time>now)));
}
