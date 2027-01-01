// Song Moments: one deliberate time-anchored reaction or comment on a public track.
// Pure policy helpers shared by the authenticated service and regression tests.
const validId=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(value);
const segmenter=new Intl.Segmenter(undefined,{granularity:'grapheme'});
const emojiPattern=/^(?:\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3|\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?(?:\u200D\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?)*|[\u{1F3F4}][\u{E0020}-\u{E007E}]+\u{E007F})$/u;
export const SONG_MOMENT_BUCKET_MS=5000;
// These fixed product-authored phrases contain no arbitrary listener content.
export const SONG_MOMENT_QUICK_COMMENTS=Object.freeze(["Love this transition.","On repeat.","This part hits.","The vocals!","That beat!","My favorite part."]);
export const isSongMomentQuickComment=body=>SONG_MOMENT_QUICK_COMMENTS.includes(body);
export const validSongMomentEmoji=value=>typeof value==='string'&&value.length<=80&&[...segmenter.segment(value)].length===1&&emojiPattern.test(value);
export const validSongMomentId=validId;
export function eligibleSongMomentTrack(track,id){
 return !!(validId(id)&&track?.id===id&&track.is_published===true&&track.approval_status==='approved'&&track.rights_confirmed===true&&Number.isSafeInteger(track.duration_seconds)&&track.duration_seconds>0&&track.duration_seconds<=24*3600&&(track.audio_url||track.audio_file_uri));
}
export function exactSongMomentStamp(ms,durationSeconds){
 if(!Number.isSafeInteger(ms)||!Number.isSafeInteger(durationSeconds)||durationSeconds<=0||durationSeconds>24*3600||ms<0||ms>=durationSeconds*1000)return null;
 return {timestamp_ms:ms,bucket_ms:Math.floor(ms/SONG_MOMENT_BUCKET_MS)*SONG_MOMENT_BUCKET_MS};
}
export function validateSongMomentInput(input,durationSeconds){
 if(!input||typeof input!=='object'||Array.isArray(input)||!['reaction','comment'].includes(input.kind)||!validId(input.track_id)||!validId(input.request_id)||input.request_id.length<8)return null;
 const permitted=new Set(['track_id','request_id','kind','timestamp_ms',input.kind==='reaction'?'emoji':'body']);
 if(Object.keys(input).some(k=>!permitted.has(k)))return null;
 const stamp=exactSongMomentStamp(input.timestamp_ms,durationSeconds);if(!stamp)return null;
 if(input.kind==='reaction')return validSongMomentEmoji(input.emoji)?{track_id:input.track_id,request_id:input.request_id,kind:'reaction',emoji:input.emoji,body:'',...stamp}:null;
 const body=typeof input.body==='string'?input.body.trim():'';
 if(!body||body.length>500||/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u.test(body))return null;
 // Text is NOT considered approved by this check. The service must moderate it
 // before writing or returning it; if moderation fails retain the unsent draft.
 return {track_id:input.track_id,request_id:input.request_id,kind:'comment',emoji:'',body,...stamp};
}
const stableRowOrder=(a,b)=>String(a.created_date||'').localeCompare(String(b.created_date||''))||String(a.id).localeCompare(String(b.id));
export function projectAuthorizedSongMoments(rows,{track,viewerId,authorsWhoFollowViewer,visibleAuthors,blockedIds}){
 if(!eligibleSongMomentTrack(track,track?.id)||!validId(viewerId)||blockedIds.has(track.uploader_id))return [];
 const result=[],seen=new Set();
 // The audience is authors who FOLLOW the viewer, not people the viewer follows.
 // All sets are server-derived at request time. Nothing from an untrusted
 // client can populate them; no author identities are broadcast to a song room.
 for(const row of [...rows].sort(stableRowOrder)){
  if(row?.track_id!==track.id||!['published','private'].includes(row.status)||!validId(row.id)||!validId(row.author_id)||blockedIds.has(row.author_id))continue;
  const mine=row.author_id===viewerId;
  if(!mine&&(row.status==='private'||!authorsWhoFollowViewer.has(row.author_id)||!visibleAuthors.has(row.author_id)))continue;
  const stamp=exactSongMomentStamp(row.timestamp_ms,track.duration_seconds);
  if(!stamp||row.bucket_ms!==stamp.bucket_ms)continue;
  const isReaction=row.kind==='reaction'&&validSongMomentEmoji(row.emoji);
  const isComment=row.kind==='comment'&&typeof row.body==='string'&&row.body.trim()&&row.body.length<=500&&row.moderation_status==='approved'&&validId(row.request_id);
  if(!isReaction&&!isComment)continue;
  const key=isReaction?JSON.stringify([row.author_id,stamp.bucket_ms,'reaction']):JSON.stringify([row.author_id,row.request_id,'comment']);
  if(seen.has(key))continue;seen.add(key);
  result.push({id:row.id,author_id:row.author_id,kind:row.kind,...stamp,emoji:isReaction?row.emoji:'',body:isComment?row.body:'',mine,visibility:row.status==='private'?'private':'followed',created_date:row.created_date});
 }
 return result.sort((a,b)=>a.timestamp_ms-b.timestamp_ms||a.id.localeCompare(b.id));
}
// Public-wide aggregate is deliberately not returned. Aggregate only the
// currently authorized social view; suppress buckets with fewer than 3 distinct
// reactors and never include comments, raw ids, listening logs, or private audio.
export function songMomentReactionBuckets(authorizedRows,minimumListeners=3){
 const groups=new Map();
 for(const row of authorizedRows){
  if(row.visibility==='private'||row.kind!=='reaction'||!validSongMomentEmoji(row.emoji)||!Number.isSafeInteger(row.bucket_ms)||row.bucket_ms<0||!validId(row.author_id))continue;
  if(!groups.has(row.bucket_ms))groups.set(row.bucket_ms,new Set());
  groups.get(row.bucket_ms).add(row.author_id);
 }
 return [...groups.entries()].filter(([,authors])=>authors.size>=Math.max(3,minimumListeners)).map(([bucket_ms,authors])=>({bucket_ms,listeners:authors.size})).sort((a,b)=>a.bucket_ms-b.bucket_ms);
}
