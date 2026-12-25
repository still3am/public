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
// A quota failure is not an authorization failure. Recover only from the
// already native public-profile song state, never the private Note/Moment
// entities. PublicProfile visibility is also revoked by safety suspension.
export async function readNativeFollowingNotes(db,options={}){
 if(!db.entities.Follow)return null;
 const user=await currentUser(db),only=options.onlyAuthor||'';
 if(only&&!/^[A-Za-z0-9_-]{1,100}$/.test(only))fail("Invalid profile",400);
 const following=only===user.id?[]:await readAllPages(opts=>db.entities.Follow.filter({follower_id:user.id,...(only?{following_id:only}:{})},{sort:"-created_date",...opts}));
 const allowed=new Set([user.id,...following.filter(row=>row.follower_id===user.id).map(row=>row.following_id)]);
 const owners=[...allowed].filter(id=>typeof id==="string"&&(!only||id===only));
 const result=[];
 for(let index=0;index<owners.length;index+=12){
  const batch=await Promise.all(owners.slice(index,index+12).map(async owner=>{
   try{
    await checkBlock(db,user,owner);
    const row=await profileRow(db,owner);
    if(!row||row.user_id!==owner||row.visible!==true||(row.profile_private===true&&owner!==user.id))return null;
    const state=row.public_song_note;
    // Do not fetch a track when there isn't an active native song Note.
    let note=null;
    if(state?.mode==="song"&&state.track_id&&Date.parse(state.expires_at)>Date.now()){
     try{note=songFromRow(row,await publicTrack(db,user,state.track_id));}
     catch(error){if(![403,404,422].includes(error.status??error.response?.status))throw error;}
    }
    if(!note&&!options.includeInactive)return null;
    return {user_id:owner,author:publicAuthor(row),note};
   }catch(error){if([403,404].includes(error.status??error.response?.status))return null;throw error;}
  }));
  result.push(...batch.filter(Boolean));
 }
 if((await currentUser(db)).id!==user.id)fail("Your account changed. Reopen your profile.",403);
 result.sort((a,b)=>Number(b.user_id===user.id)-Number(a.user_id===user.id)||(Date.parse(b.note?.expires_at)||0)-(Date.parse(a.note?.expires_at)||0));
 return Object.assign(result,{nativePartial:true});
}
// Discover uses the same bounded public-profile projection as the normal
// gateway, not raw Note records. Entity RLS, revocation, block and expiry
// checks still apply; text/media Moments are not synthesized here.
export async function readNativeDiscoveryNotes(db){
 const user=await currentUser(db),now=Date.now();
 const fields=["id","user_id","visible","profile_private","updated_date","created_date","public_song_note","username","display_name","full_name","avatar_url","avatar_preset","avatar_video_url","avatar_gif_url","friends_family_badge","is_public_admin","creator_role"];
 const page=await db.entities.PublicProfile.filter({visible:true,profile_private:{$ne:true},"public_song_note.mode":"song","public_song_note.expires_at":{$gt:new Date(now).toISOString()}},"-updated_date",100,0,fields);
 const candidates=rows(page).slice(0,100),seen=new Set(),result=[];
 for(let i=0;i<candidates.length&&result.length<24;i+=8){
  const batch=await Promise.all(candidates.slice(i,i+8).map(async row=>{
   const owner=row?.user_id,state=row?.public_song_note;
   if(typeof owner!=="string"||seen.has(owner)||row.visible!==true||row.profile_private===true||state?.mode!=="song"||!state.track_id||!(Date.parse(state.expires_at)>now))return null;
   seen.add(owner);
   try{
    await checkBlock(db,user,owner);
    const note=songFromRow(row,await publicTrack(db,user,state.track_id));
    return note?{user_id:owner,author:publicAuthor(row),note}:null;
   }catch(error){if([403,404,422].includes(error.status??error.response?.status))return null;throw error;}
  }));
  result.push(...batch.filter(Boolean));
 }
 if((await currentUser(db)).id!==user.id)fail("Your account changed. Reopen your profile.",403);
 result.sort((a,b)=>Date.parse(b.note.expires_at)-Date.parse(a.note.expires_at));
 return Object.assign(result.slice(0,24),{nativePartial:true});
}
export async function setNativeNoteMode(db,owner,mode) {
 return writeState(db,owner,{mode,track_id:"",expires_at:new Date().toISOString()});
}
