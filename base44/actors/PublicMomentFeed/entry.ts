import { Actor, ActorError } from 'base44:runtime/actors';
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.72';

// Native, narrowly scoped publication of the live public Moments feed.
// No uploads, lyrics, arbitrary text or permissions changes are accepted.
const deny=(status,message)=>{throw new ActorError(status,message);};
const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(id);
const rows=page=>{if(Array.isArray(page))return page;if(Array.isArray(page?.items))return page.items;deny(503,'Could not confirm your Moment.');};
const statusOf=e=>Number(e?.response?.status??e?.status??0);
const allowedCaptions=new Set(['','On repeat','Current mood','Tonight’s soundtrack','A favorite']);
const keys=new Set(['lifetime','media','caption','moment_style','lyric_excerpt','flow_enabled','artist_promotion','photo_autoplay','track_id','clip_start','clip_duration','music_volume','original_volume','rights_confirmed','request_id']);
const validNumber=(n,min,max)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
const safeURL=value=>{try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?u.href:'';}catch{return '';}};
function validatedMoment(d){
 if(!d||Array.isArray(d)||typeof d!=='object'||Object.keys(d).some(k=>!keys.has(k)))deny(422,'Choose a supported music Moment.');
 const style=d.moment_style??'media',caption=typeof d.caption==='string'?d.caption.trim():null;
 if(!['artwork','card'].includes(style)||d.lifetime!=='keep'||!Array.isArray(d.media)||d.media.length||d.lyric_excerpt!==''||!allowedCaptions.has(caption)||d.artist_promotion!==false||d.rights_confirmed!==true)deny(422,'Choose a regular song Moment without uploads or custom text.');
 if(!validId(d.track_id)||typeof d.request_id!=='string'||!/^[a-zA-Z0-9-]{8,100}$/.test(d.request_id)||typeof d.flow_enabled!=='boolean'||!['fast','normal','slow','off'].includes(d.photo_autoplay)||!validNumber(d.clip_start,0,36000)||!validNumber(d.clip_duration,3,60)||!validNumber(d.music_volume,0,1)||!validNumber(d.original_volume,0,1))deny(422,'Check your song section and audio levels.');
 return {lifetime:'keep',expires_at:'',caption,moment_style:style,flow_enabled:d.flow_enabled,lyric_excerpt:'',artist_promotion:false,photo_autoplay:'normal',media:[],track_id:d.track_id,clip_start:d.clip_start,clip_duration:d.clip_duration,music_volume:d.music_volume,original_volume:0,rights_confirmed:true,status:'published',liker_ids:[],request_id:d.request_id};
}
export default class PublicMomentFeed extends Actor {
 static callable=['publishSongMoment'];
 handleConnect(conn){conn.reject(4003,'Use an authenticated Moment action.');}
 async publishSongMoment(args,{identity,request}){
  if(identity?.type!=='authenticated'||!validId(identity.userId))deny(401,'Sign in to join Moments.');
  const uid=identity.userId,data=validatedMoment(args),scoped=createClientFromRequest(request),s=this.client.asServiceRole.entities;
  const current=async()=>{const me=await scoped.auth.me();if(me?.id!==uid||me.disabled||me.is_blocked)deny(403,'Account unavailable.');return me;};
  const visible=async id=>{
   const person=await s.User.get(id).catch(e=>{if(statusOf(e)===404)return null;throw e;});
   if(person?.id!==id||person.disabled||person.is_blocked)return null;
   const profile=rows(await s.PublicProfile.filter({user_id:id,visible:true},'-updated_date',1))[0];
   if(profile?.user_id!==id||profile.visible!==true)return null;
   return {person,profile};
  };
  const check=async()=>{
   const me=await current(),owner=await visible(uid);
   if(!owner)deny(422,'Finish setting up your public profile before posting.');
   const track=await s.Track.get(data.track_id).catch(e=>{if(statusOf(e)===404)return null;throw e;});
   if(track?.id!==data.track_id||track.is_published!==true||track.approval_status!=='approved'||!validId(track.uploader_id))deny(422,'Choose a published song available on PUBLIC.');
   if(track.uploader_id!=='public-catalog-v1'){
    const [uploader,blocks]=await Promise.all([visible(track.uploader_id),s.Block.filter({$or:[{user_id:uid,blocked_user_id:track.uploader_id},{user_id:track.uploader_id,blocked_user_id:uid}]},'-created_date',1)]);
    if(!uploader||rows(blocks).length)deny(403,'This song is unavailable.');
   }
   if(Number(track.duration_seconds)>0&&data.clip_start+data.clip_duration>Number(track.duration_seconds)+.25)deny(422,'Choose a valid song section.');
   // Only catalog tracks with a native public stream can play in the
   // credit-independent feed. Never expose a protected file or signed URL.
   const nativeTrack=await scoped.entities.Track.get(data.track_id).catch(e=>{if([403,404].includes(statusOf(e)))return null;throw e;});
   if(nativeTrack?.id!==track.id||track.audio_file_uri||track._private_audio||!safeURL(nativeTrack.audio_url)||nativeTrack.audio_url!==track.audio_url)deny(422,'Choose a song with available public playback.');
   await current();return {owner,track,me};
  };
  const matches=p=>p?.user_id===uid&&p.request_id===data.request_id&&p.status==='published'&&p.lifetime==='keep'&&p.track_id===data.track_id&&p.caption===data.caption&&p.moment_style===data.moment_style&&p.clip_start===data.clip_start&&p.clip_duration===data.clip_duration&&p.music_volume===data.music_volume&&p.flow_enabled===data.flow_enabled&&Array.isArray(p.media)&&!p.media.length;
  const find=async()=>rows(await s.Moment.filter({user_id:uid,request_id:data.request_id},'-created_date',20));
  let verified=await check(),allExisting=await find(),existing=allExisting.filter(p=>p.status==='published'),saved;
  if(allExisting.length&&!existing.length)deny(409,'This draft was already submitted. Reopen the composer.');
  if(existing.length){if(!existing.every(matches))deny(409,'This draft was already submitted. Reopen the composer.');saved=existing[0];}
  else{
   if(rows(await s.Moment.filter({user_id:uid,created_date:{$gte:new Date(Date.now()-60000).toISOString()}},'-created_date',5)).length>=5)deny(429,'Give it a moment, then try again.');
   verified=await check();
   saved=await s.Moment.create({user_id:uid,...data});
   if(!validId(saved?.id)||!matches(saved))deny(503,'Your Moment was not confirmed.');
   try{verified=await check();}catch(error){
    // Withdraw only the just-created row if access changed mid-publication.
    try{await s.Moment.update(saved.id,{status:'deleted',caption:'',media:[]});}catch{deny(503,'Moment confirmation unavailable.');}
    throw error;
   }
  }
  const confirmed=(await find()).filter(p=>p.status==='published');
  if(!confirmed.length||!confirmed.every(matches))deny(503,'Your Moment was not confirmed.');
  const ordered=[...confirmed].sort((a,b)=>String(a.id).localeCompare(String(b.id)));
  const row=ordered[0];
  // Resolve duplicate delivery of the same user and draft; never touch a
  // different request or a different listener's record.
  for(const duplicate of ordered.slice(1))await s.Moment.update(duplicate.id,{status:'deleted',caption:'',media:[]});
  if(!validId(row.id)||!row.created_date)deny(503,'Your Moment was not confirmed.');
  const {owner:{person,profile},track}=verified;
  const badge=person.role==='admin'?'admin':person.creator_role==='artist'?'artist':person.creator_role==='uploader'?'uploader':null;
  return {post:{
   id:row.id,user_id:uid,caption:row.caption,moment_style:row.moment_style,flow_enabled:row.flow_enabled,lyric_excerpt:'',artist_promotion:false,
   media:[],photo_autoplay:'normal',track_id:row.track_id,clip_start:row.clip_start,clip_duration:row.clip_duration,music_volume:row.music_volume,original_volume:0,
   created_date:row.created_date,lifetime:'keep',expires_at:'',server_time:new Date().toISOString(),
   author:{user_id:uid,display_name:profile.display_name?.trim()||profile.username?.trim()||profile.full_name?.trim()||'PUBLIC listener',username:profile.username||'',avatar_url:profile.avatar_url||'',avatar_preset:profile.avatar_preset||'',avatar_video_url:profile.avatar_video_url||'',avatar_gif_url:profile.avatar_gif_url||'',profile_badge:badge,moment_badge:person.friends_family_badge?'friends_family':badge,is_artist:badge==='artist',friends_family_badge:person.friends_family_badge===true},
   track:{id:track.id,title:track.title,artist:track.artist||track.uploader_name||'',uploader_id:track.uploader_id,cover_art_url:track.cover_art_url||'',duration_seconds:track.duration_seconds||0,is_published:true,approval_status:'approved'},
   liked:(row.liker_ids||[]).includes(uid),like_count:(row.liker_ids||[]).length,can_delete:true
  }};
 }
}
