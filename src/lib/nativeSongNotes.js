import {NOTE_EMOJI_VALUES} from "./noteEmojis.js";
import {readAllPages} from "./readPages.js";
const DAY=86400000;
const rows=page=>Array.isArray(page)?page:page?.items||[];
const fail=(message,status=403)=>{throw Object.assign(Error(message),{status});};
export const hasNativeNotes=db=>!!(db?.entities?.PublicProfile&&db?.auth?.me);
async function currentUser(db) {
 const user=await db.auth.me();
 if(!user?.id)fail("Sign in to save a note",401);
 if(user.disabled||user.is_blocked)fail("Account unavailable");
 return user;
}
async function profileRow(db,id) {
 return rows(await db.entities.PublicProfile.filter({user_id:id,visible:true},"-updated_date",1))[0]||null;
}
async function checkBlock(db,user,other) {
 if(user.id===other)return;
 const page=await db.entities.Block.filter({$or:[{user_id:user.id,blocked_user_id:other},{user_id:other,blocked_user_id:user.id}]},"-created_date",1);
 if(rows(page).length)fail("This profile or song is unavailable");
}
async function publicTrack(db,user,id) {
 const track=rows(await db.entities.Track.filter({id,is_published:true,approval_status:"approved"},"-created_date",1))[0];
 if(!track||track.id!==id||track.is_published!==true||track.approval_status!=="approved")fail("Choose an available published song",422);
 if(track.uploader_id)await checkBlock(db,user,track.uploader_id);
 const safe=Object.fromEntries(["id","title","artist","uploader_name","uploader_id","cover_art_url","duration_seconds","audio_url","is_published","approval_status"].filter(key=>Object.hasOwn(track,key)).map(key=>[key,track[key]]));
 if(!safe.audio_url)safe._private_audio=true;
 return safe;
}
async function writeState(db,owner,state) {
 const user=await currentUser(db);
 if(user.id!==owner)fail("Your account changed. Reopen your profile.",409);
 const row=await profileRow(db,owner);
 if(!row){if(state.mode!=="song")return null;fail("Finish setting up your public profile before adding a song note.",409);}
 let original;
 try{await db.entities.PublicProfile.update(row.id,{public_song_note:state});}catch(error){original=error;}
 // Read after write also recovers a response lost after the database committed.
 const confirmed=await profileRow(db,owner);
 if((confirmed?.public_song_note?.playback_mode||"full")!==(state.playback_mode||"full")||(confirmed?.public_song_note?.clip_start||0)!==(state.clip_start||0)||(confirmed?.public_song_note?.clip_length||30)!==(state.clip_length||30)||(confirmed?.public_song_note?.emoji||"")!==(state.emoji||"")||!confirmed||confirmed.public_song_note?.mode!==state.mode||confirmed.public_song_note?.track_id!==state.track_id||Date.parse(confirmed.public_song_note?.expires_at)!==Date.parse(state.expires_at)||(confirmed.public_song_note?.appearance||"classic")!==(state.appearance||"classic")){
  if(original)throw original;fail("Song note was not confirmed. Please retry.",503);
 }
 if(state.mode==="song" && (!Number.isFinite(Date.parse(confirmed.updated_date)) && !Number.isFinite(Date.parse(confirmed.created_date))))fail("Song note time was not confirmed. Please retry.",503);
 if(typeof window!=="undefined")window.dispatchEvent(new Event("profiles:changed"));
 return confirmed;
}
export async function saveNativeSongNote(db,owner,trackId,appearance="classic",emoji="",playback={}) {
 if(!NOTE_EMOJI_VALUES.includes(emoji))fail("Choose an emoji from the picker",422);
 if(!["classic","cover_flow"].includes(appearance))fail("Invalid note style",422);
 if(typeof trackId!=="string"||!trackId||trackId.length>100||!/^[a-zA-Z0-9_-]+$/.test(trackId))fail("Choose a song",422);
 const user=await currentUser(db);
 if(user.id!==owner)fail("Your account changed. Reopen your profile.",409);
 const track=await publicTrack(db,user,trackId);
 const playback_mode=playback.playback_mode||"full",clip_start=playback_mode==="clip"?playback.clip_start:0,clip_length=playback_mode==="clip"?playback.clip_length:30;
 if(!["full","clip"].includes(playback_mode)||!Number.isFinite(clip_start)||clip_start<0||clip_start>86400||!Number.isFinite(clip_length)||clip_length<1||clip_length>60||(playback_mode==="clip"&&Number(track.duration_seconds)>0&&clip_start+clip_length>Number(track.duration_seconds)+.1))fail("Choose a valid part of the song",422);
 const row=await writeState(db,owner,{mode:"song",track_id:trackId,appearance,emoji,playback_mode,clip_start,clip_length,expires_at:new Date(Date.now()+DAY).toISOString()});
 return songFromRow(row,track);
}
function songFromRow(row,track) {
 const state=row.public_song_note;
 const serverTime=Date.parse(row.updated_date||row.created_date);
 const until=Math.min(Date.parse(state.expires_at),serverTime+DAY);
 if(!Number.isFinite(until)||until<=Date.now())return null;
 return {id:"native:"+row.id,user_id:row.user_id,track_id:track.id,track,caption:"",emoji:NOTE_EMOJI_VALUES.includes(state.emoji)?state.emoji:"",appearance:state.appearance||"classic",playback_mode:state.playback_mode||"full",clip_start:state.clip_start||0,clip_length:state.clip_length||30,expires_at:new Date(until).toISOString(),_native:true};
}
export async function readNativeSongNote(db,owner) {
 const user=await currentUser(db);
 await checkBlock(db,user,owner);
 const row=await profileRow(db,owner),state=row?.public_song_note;
 if(row&&(row.user_id!==owner||row.visible!==true||(row.profile_private===true&&user.id!==owner)))return {handled:true,note:null};
 if(!state||state.mode==="server")return {handled:false};
 if(state.mode==="none")return {handled:true,note:null};
 if(state.mode!=="song"||!state.track_id)return {handled:true,note:null};
 if(Date.parse(state.expires_at)<=Date.now())return {handled:true,note:null};
 try{return {handled:true,note:songFromRow(row,await publicTrack(db,user,state.track_id))};}
 catch(error){if([403,404,422].includes(error.status??error.response?.status))return {handled:true,note:null};throw error;}
}

// Exact shared song-note links use the same already-authorized profile data as
// the profile viewer. Text notes and general feed visibility remain server-owned.
export async function readNativeSharedSongNote(db,owner,key) {
 if(typeof owner!=="string"||!/^[A-Za-z0-9_-]{1,100}$/.test(owner)||typeof key!=="string"||key.length>350)return {handled:false};
 let link;try{link=JSON.parse(key);}catch{return {handled:false};}
 if(!Array.isArray(link)||link.length!==2||typeof link[0]!=="string"||!/^native:[A-Za-z0-9_-]{1,100}$/.test(link[0]))return {handled:false};
 const user=await currentUser(db);
 if(typeof link[1]!=="string"||Date.parse(link[1])<=Date.now()||!Number.isFinite(Date.parse(link[1])))return {handled:true,rows:[]};
 await checkBlock(db,user,owner);
 const row=await profileRow(db,owner),state=row?.public_song_note;
 if(!row||row.user_id!==owner||row.visible!==true||(row.profile_private===true&&user.id!==owner)||state?.mode!=="song"||"native:"+row.id!==link[0]||!state.track_id)return {handled:true,rows:[]};
 let note;
 try{note=songFromRow(row,await publicTrack(db,user,state.track_id));}
 catch(error){if([403,404,422].includes(error.status??error.response?.status))return {handled:true,rows:[]};throw error;}
 if(!note||JSON.stringify([note.id,note.expires_at])!==key)return {handled:true,rows:[]};
 const latest=await currentUser(db);
 if(latest.id!==user.id)fail("Your account changed. Reopen your profile.",403);
 await checkBlock(db,latest,owner);
 return {handled:true,rows:[{user_id:owner,author:publicAuthor(row),note}]};
}

function publicAuthor(row){
 const author=Object.fromEntries(["user_id","display_name","full_name","username","avatar_url","avatar_preset","avatar_video_url","avatar_gif_url"].filter(field=>Object.hasOwn(row,field)).map(field=>[field,row[field]]));
 author.moment_badge=row.friends_family_badge===true?"friends_family":row.is_public_admin===true?"admin":["artist","uploader"].includes(row.creator_role)?row.creator_role:null;
 return author;
}
// A quota failure is not an authorization failure. Recover only the
// existing public-profile song state. Batch the already-authorized rows so
// Following does not send 2–3 requests per avatar and time out or rate limit.
const profileFields=["id","user_id","visible","profile_private","updated_date","created_date","public_song_note","username","display_name","full_name","avatar_url","avatar_preset","avatar_video_url","avatar_gif_url","friends_family_badge","is_public_admin","creator_role"];
const trackFields=["id","title","artist","uploader_name","uploader_id","cover_art_url","duration_seconds","audio_url","is_published","approval_status"];
const validId=id=>typeof id==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(id);
async function blockedOwners(db,uid){
 const blocks=await readAllPages(opts=>db.entities.Block.filter({$or:[{user_id:uid},{blocked_user_id:uid}]},{sort:"-created_date",fields:["user_id","blocked_user_id"],...opts}));
 return new Set(blocks.flatMap(row=>row.user_id===uid?[row.blocked_user_id]:row.blocked_user_id===uid?[row.user_id]:[]));
}
async function nativeNoteRows(db,user,profiles,blocked,includeInactive=false){
 const now=Date.now(),seen=new Set();
 const eligible=profiles.filter(row=>{
  const owner=row?.user_id;
  if(!validId(owner)||seen.has(owner))return false;
  seen.add(owner);
  return row.visible===true&&!blocked.has(owner)&&(row.profile_private!==true||owner===user.id);
 });
 const ids=[...new Set(eligible.filter(row=>row.public_song_note?.mode==="song"&&Date.parse(row.public_song_note.expires_at)>now).map(row=>row.public_song_note.track_id).filter(validId))];
 const tracks=new Map();
 for(let i=0;i<ids.length;i+=100){
  const group=ids.slice(i,i+100),wanted=new Set(group);
  const page=await readAllPages(opts=>db.entities.Track.filter({id:{$in:group},is_published:true,approval_status:"approved"},{sort:"-created_date",fields:trackFields,...opts}));
  for(const track of page){
   if(!wanted.has(track.id)||track.is_published!==true||track.approval_status!=="approved"||!track.uploader_id||blocked.has(track.uploader_id))continue;
   const safe=Object.fromEntries(trackFields.filter(field=>Object.hasOwn(track,field)).map(field=>[field,track[field]]));
   if(!safe.audio_url)safe._private_audio=true;
   tracks.set(track.id,safe);
  }
 }
 if((await currentUser(db)).id!==user.id)fail("Your account changed. Reopen your profile.",403);
 // Recheck both-direction blocks after asynchronous catalog reads.
 const latestBlocked=await blockedOwners(db,user.id);
 if((await currentUser(db)).id!==user.id)fail("Your account changed. Reopen your profile.",403);
 return eligible.filter(row=>!latestBlocked.has(row.user_id)).map(row=>{
  const track=row.public_song_note?.mode==="song"&&tracks.get(row.public_song_note.track_id);
  const note=track&&!latestBlocked.has(track.uploader_id)?songFromRow(row,track):null;
  return {user_id:row.user_id,author:publicAuthor(row),note};
 }).filter(row=>includeInactive||row.note);
}
export async function readNativeFollowingNotes(db,options={}){
 if(!db.entities.Follow)return null;
 const user=await currentUser(db),only=options.onlyAuthor||"";
 if(only&&!validId(only))fail("Invalid profile",400);
 const [following,blocked]=await Promise.all([
  only===user.id?[]:readAllPages(opts=>db.entities.Follow.filter({follower_id:user.id,...(only?{following_id:only}:{})},{sort:"-created_date",fields:["follower_id","following_id"],...opts})),
  blockedOwners(db,user.id)
 ]);
 const allowed=new Set([user.id,...following.filter(row=>row.follower_id===user.id).map(row=>row.following_id)]);
 const owners=[...allowed].filter(id=>validId(id)&&!blocked.has(id)&&(!only||id===only)),profiles=[];
 for(let i=0;i<owners.length;i+=100){
  const group=owners.slice(i,i+100),wanted=new Set(group);
  const page=await readAllPages(opts=>db.entities.PublicProfile.filter({user_id:{$in:group},visible:true},{sort:"-updated_date",fields:profileFields,...opts}));
  profiles.push(...page.filter(row=>wanted.has(row.user_id)));
 }
 const result=await nativeNoteRows(db,user,profiles,blocked,options.includeInactive===true);
 result.sort((a,b)=>Number(b.user_id===user.id)-Number(a.user_id===user.id)||(Date.parse(b.note?.expires_at)||0)-(Date.parse(a.note?.expires_at)||0));
 return Object.assign(result,{nativePartial:true});
}
// Discover scans only active song notes on accessible, public profiles.
export async function readNativeDiscoveryNotes(db){
 const user=await currentUser(db),now=Date.now();
 const [page,blocked]=await Promise.all([
  db.entities.PublicProfile.filter({visible:true,profile_private:{$ne:true},"public_song_note.mode":"song","public_song_note.expires_at":{$gt:new Date(now).toISOString()}},"-updated_date",100,0,profileFields),
  blockedOwners(db,user.id)
 ]);
 const candidates=rows(page).slice(0,100).filter(row=>row.profile_private!==true);
 const result=await nativeNoteRows(db,user,candidates,blocked);
 result.sort((a,b)=>Date.parse(b.note.expires_at)-Date.parse(a.note.expires_at));
 return Object.assign(result.slice(0,24),{nativePartial:true});
}
export async function setNativeNoteMode(db,owner,mode) {
 return writeState(db,owner,{mode,track_id:"",expires_at:new Date().toISOString()});
}
