// A shared music-request board is not a public read of the MusicRequest
// entity. Project the existing board contract after authenticating the viewer.
// Request creation, arbitrary text, external previews and notifications stay
// with the existing moderated service.
export class MusicBoardError extends Error{constructor(status,message){super(message);this.status=status;}}
const fail=(status,message)=>{throw new MusicBoardError(status,message);};
const statusOf=e=>Number(e?.response?.status??e?.status??e?.statusCode??0);
const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(id);
const validKey=key=>typeof key==='string'&&/^[0-9a-f]{64}$/.test(key);
const rows=value=>{if(Array.isArray(value))return value;if(Array.isArray(value?.items))return value.items;fail(503,'Music requests could not load.');};
export const normalizeMusic=value=>String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ');
const artistIdentity=value=>String(value||'').split(/\s*(?:,|&|;)\s*|\s+(?:feat\.?|ft\.?|featuring|with|and)\s+/i).map(normalizeMusic).filter(Boolean).sort().join('|');
const recordingIdentity=(title,artist)=>normalizeMusic(title)+'::'+artistIdentity(artist);
const creators=user=>user?.role==='admin'||['artist','uploader'].includes(user?.creator_role);
const escape=value=>value.replace(/[.*+?^$\{\}()|[\]\\]/g,'\\$&');
const trackFields=['id','title','artist','uploader_id','duration_seconds','explicit','is_published','approval_status'];
const boardFields=['id','request_key','title','artist','source_url','spotify_url','artwork_url','requester_id','supporter_ids','status','available_track_id','request_kind','playlist_tracks','playlist_total','playlist_complete','created_date'];
const urlHosts=new Set(['music.apple.com','open.spotify.com','music.youtube.com','youtube.com','www.youtube.com','soundcloud.com','www.soundcloud.com','www.deezer.com','deezer.com','tidal.com','listen.tidal.com','music.amazon.com']);
function publicUrl(value,artwork=false){
 if(typeof value!=='string'||!value||value.length>2048)return '';
 try{const url=new URL(value);if(url.protocol!=='https:'||url.username||url.password||url.port)return '';
 if(artwork){if(!['i.scdn.co','mosaic.scdn.co'].includes(url.hostname)&&!url.hostname.endsWith('.mzstatic.com'))return '';}
 else{if(!urlHosts.has(url.hostname))return '';url.hash='';for(const key of [...url.searchParams.keys()])if(!['i','v','list'].includes(key))url.searchParams.delete(key);}
 return url.href;}catch{return '';}
}
const safeText=value=>typeof value==='string'?value.slice(0,200):'';
async function all(entity,query={},fields){
 const result=new Map();let cursor;const seen=new Set();
 for(let page=0;page<100;page++){
  const next=await entity.filter(query,{sort:'created_date',limit:500,...(fields?{fields}:{}),...(cursor?{cursor}:{})});
  for(const row of rows(next))if(validId(row?.id)&&!result.has(row.id))result.set(row.id,row);
  if(Array.isArray(next)||next.has_more===false)return [...result.values()];
  if(next.has_more!==true||typeof next.next_cursor!=='string'||!next.next_cursor||seen.has(next.next_cursor))fail(503,'Music requests could not finish loading.');
  seen.add(next.next_cursor);cursor=next.next_cursor;
 }
 fail(503,'Music requests could not finish loading.');
}
function grouped(records){
 const map=new Map();
 for(const row of records){
  if(!validKey(row?.request_key))continue;
  const old=map.get(row.request_key),support=Array.isArray(row.supporter_ids)?row.supporter_ids.filter(validId):[];
  if(!old)map.set(row.request_key,{...row,supporter_ids:[...new Set(support)]});
  else{
   old.supporter_ids=[...new Set([...old.supporter_ids,...support])];
   if(row.status==='available'&&(row.available_track_id||row.request_kind==='playlist')){old.status='available';old.available_track_id=row.available_track_id;}
   else if(row.status==='closed'&&old.status==='open')old.status='closed';
  }
 }
 return [...map.values()];
}
async function viewer(scoped,service,uid){
 if(!validId(uid))fail(401,'Sign in to use Music Requests.');
 const user=await scoped.auth.me();if(user?.id!==uid||user.disabled||user.is_blocked)fail(403,'Your account is unavailable.');
 const confirmed=await service.User.get(uid);
 if(confirmed?.id!==uid||confirmed.is_blocked||confirmed.disabled)fail(403,'Your account is unavailable.');
 return confirmed;
}
function visibleTrack(track){return !!track?.id&&track.is_published===true&&track.approval_status==='approved';}
async function accessFor(service,uid){
 const blocks=await all(service.Block,{$or:[{user_id:uid},{blocked_user_id:uid}]},['id','user_id','blocked_user_id']);
 const hidden=new Set(blocks.filter(row=>row.user_id===uid||row.blocked_user_id===uid).map(row=>row.user_id===uid?row.blocked_user_id:row.user_id).filter(validId));
 const checked=new Map();
 return async track=>{
  if(!visibleTrack(track))return false;
  const owner=track.uploader_id;
  if(owner==='public-catalog-v1')return true;
  if(!validId(owner)||hidden.has(owner))return false;
  if(!checked.has(owner))checked.set(owner,service.User.get(owner).then(u=>u?.id===owner&&!u.disabled&&!u.is_blocked).catch(error=>{if(statusOf(error)===404)return false;throw error;}));
  return checked.get(owner);
 };
}
async function lookupTracks(service,ids,items){
 const byId=new Map();
 const add=track=>{if(visibleTrack(track))byId.set(track.id,track);};
 for(let i=0;i<ids.length;i+=100)for(const track of await all(service.Track,{id:{$in:ids.slice(i,i+100)},is_published:true,approval_status:'approved'},trackFields))add(track);
 const titles=[...new Set(items.map(item=>item.title).filter(title=>typeof title==='string'&&title.trim()&&title.length<=200))];
 for(let i=0;i<titles.length;i+=40){
  const batch=titles.slice(i,i+40);
  const or=batch.flatMap(title=>[title.trim().split(/\s+/).map(escape).join('\\s+'),normalizeMusic(title).split(' ').map(escape).join('[\\W_]+')].filter(Boolean).map(pattern=>({title:{$regex:'^'+pattern+'$',$options:'i'}})));
  if(or.length)for(const track of await all(service.Track,{is_published:true,approval_status:'approved',$or:or},trackFields))add(track);
 }
 const byRecording=new Map();
 for(const track of byId.values()){const key=recordingIdentity(track.title,track.artist);if(!byRecording.has(key))byRecording.set(key,[]);byRecording.get(key).push(track);}
 return {byId,byRecording};
}
async function playlistProgress(request,lookup,canHear){
 const items=Array.isArray(request.playlist_tracks)?request.playlist_tracks.slice(0,500):[],result=[];
 for(const item of items){
  if(typeof item?.title!=='string'||typeof item?.artist!=='string')continue;
  const candidates=lookup.byRecording.get(recordingIdentity(item.title,item.artist))||[];
  const ambiguous=candidates.length>1&&(new Set(candidates.map(t=>!!t.explicit)).size>1||Math.max(...candidates.map(t=>t.duration_seconds||0))-Math.min(...candidates.map(t=>t.duration_seconds||0))>3);
  let id='';
  if(!ambiguous)for(const candidate of candidates)if(await canHear(candidate)){id=candidate.id;break;}
  result.push({title:safeText(item.title),artist:safeText(item.artist),source_url:publicUrl(item.source_url),available_track_id:id});
 }
 const available=result.filter(t=>t.available_track_id).length;
 const complete=request.playlist_complete===true;
 return {playlist_tracks:result,playlist_available:available,playlist_total:Number.isSafeInteger(request.playlist_total)?request.playlist_total:0,playlist_complete:complete,available:complete&&result.length>0&&available===result.length};
}
export async function readMusicRequestBoard(scoped,service,uid){
 const user=await viewer(scoped,service,uid),requests=grouped(await all(service.MusicRequest,{},boardFields)).filter(row=>row.status!=='closed'||user.role==='admin');
 const ids=[...new Set(requests.map(row=>row.available_track_id).filter(validId))];
 const items=requests.filter(row=>row.request_kind==='playlist').flatMap(row=>Array.isArray(row.playlist_tracks)?row.playlist_tracks.slice(0,500):[]);
 // A normal board read never calls an external provider or signs media.
 const [lookup,canHear]=await Promise.all([lookupTracks(service,ids,items),accessFor(service,uid)]);
 const result=[];
 for(const row of requests){
  const progress=row.request_kind==='playlist'?await playlistProgress(row,lookup,canHear):null;
  let available=progress?.available||false;
  const track=lookup.byId.get(row.available_track_id);
  if(track&&recordingIdentity(track.title,track.artist)===recordingIdentity(row.title,row.artist))available=await canHear(track);
  result.push({...(progress||{}),request_kind:row.request_kind==='playlist'?'playlist':'song',id:row.id,request_key:row.request_key,title:safeText(row.title),artist:safeText(row.artist),source_url:publicUrl(row.source_url),spotify_url:publicUrl(row.spotify_url),artwork_url:publicUrl(row.artwork_url,true),created_date:row.created_date,status:row.status==='closed'?'closed':available?'available':'open',available_track_id:available&&validId(row.available_track_id)?row.available_track_id:'',support_count:row.supporter_ids.length,supported:row.supporter_ids.includes(uid),mine:row.requester_id===uid});
 }
 const latest=await viewer(scoped,service,uid);
 if(latest.role!==user.role||creators(latest)!==creators(user))fail(409,'Your account access changed. Refresh requests.');
 return {requests:result,can_manage:creators(user),is_admin:user.role==='admin'};
}
export async function setMusicRequestSupport(scoped,service,uid,key,support){
 if(!validKey(key)||typeof support!=='boolean')fail(422,'Choose a valid music request.');
 await viewer(scoped,service,uid);
 const read=async()=>grouped(await all(service.MusicRequest,{request_key:key},boardFields))[0];
 const row=await read();if(!row)fail(404,'This music request is no longer available.');
 if(row.status==='closed')fail(409,'This request is closed.');
 await viewer(scoped,service,uid);
 // Same set-based operation as the original request service. A repeated
 // desired state is idempotent and never writes someone else's preference.
 await service.MusicRequest.updateMany({request_key:key},support?{$addToSet:{supporter_ids:uid}}:{$pull:{supporter_ids:uid}});
 const confirmed=await read();
 if(!confirmed||confirmed.supporter_ids.includes(uid)!==support)fail(503,'Support was not confirmed.');
 await viewer(scoped,service,uid);
 return {success:true,supported:support,support_count:confirmed.supporter_ids.length};
}
