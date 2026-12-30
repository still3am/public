export const TV_VERSION=3;
export const TV_PREFIX='publicmusic-tv-v3-';
export const TV_LEASE=8000;
export const TV_RECONNECT=30000;
export const MAX_TV_QUEUE=1000;
export const number=(value,fallback=0)=>Number.isFinite(Number(value))?Number(value):fallback;
export const clamp=(value,min,max)=>Math.max(min,Math.min(max,number(value)));
export const digits=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),x=>x%10).join('');
// Display metadata crosses only the paired channel. Audio is resolved on demand
// by the authenticated controller, scoped to its active queue.
export function publicTrack(t){return t?{id:t.id,title:t.title,artist:t.artist,uploader_name:t.uploader_name,cover_art_url:t.cover_art_url,duration_seconds:t.duration_seconds,explicit:t.explicit,genre:t.genre,mood:t.mood,bpm:t.bpm,_publicAutoplay:!!t._publicAutoplay,_publicSimilar:!!t._publicSimilar}:null;}
export function playerSnapshot(p,ack=0){return {type:'state',v:TV_VERSION,ack,loading:!!p.currentTrack&&(!p.duration||p.getPlaybackPosition(p.currentTrack.id)===null),queue:p.queue.slice(0,MAX_TV_QUEUE).map(publicTrack),currentIndex:p.currentIndex,isPlaying:p.isPlaying,position:p.getPlaybackPosition(p.currentTrack?.id)??p.position,duration:p.duration,volume:p.volume,muted:p.muted,autoPlayNext:p.autoPlayNext,autoplayLoading:!!p.autoplayLoading,repeat:p.repeat,shuffle:p.shuffle,sleepTimerEndsAt:p.sleepTimerEndsAt,playbackRate:p.playbackRate};}
export function mediaIds(value){if(!Array.isArray(value)||value.length>MAX_TV_QUEUE||value.some(id=>typeof id!=='string'||!id||id.length>120))throw Error('This queue is too large or contains unavailable songs.');return value;}
export function validState(s){return s?.type==='state'&&s.v===TV_VERSION&&Array.isArray(s.queue)&&s.queue.length<=MAX_TV_QUEUE&&s.queue.every(t=>typeof t?.id==='string')&&Number.isInteger(s.currentIndex)&&s.currentIndex>=-1&&s.currentIndex<s.queue.length&&Number.isFinite(s.position)&&Number.isFinite(s.duration);}
export function remoteClock(s,at=performance.now()){return Math.min(s.duration||Infinity,Math.max(0,s.position+(s.isPlaying?Math.min(.75,Math.max(0,at-(s.receivedAt||at))/1000):0)));}
export function replacePayload(p,presentation){return {ids:mediaIds(p.queue.map(t=>t.id)),tracks:p.queue.map(publicTrack),index:p.currentIndex,time:p.getPlaybackPosition?.(p.currentTrack?.id)??p.position,playing:p.isPlaying,autoPlayNext:p.autoPlayNext,autoplayLoading:!!p.autoplayLoading,repeat:p.repeat,shuffle:p.shuffle,volume:p.volume,muted:p.muted,presentation};}
export function applyQueueEdit(s,cmd,v){
 const queue=[...s.queue];let index=s.currentIndex;
 if(cmd==='add')queue.push(...v);
 if(cmd==='addNext')queue.splice(Math.max(0,index+1),0,...v);
 if(cmd==='remove'&&Number.isInteger(v)&&v>=0&&v<queue.length){queue.splice(v,1);if(v<index)index--;else if(v===index)index=queue.length?Math.min(index,queue.length-1):-1;}
 if(cmd==='move'&&Number.isInteger(v?.from)&&Number.isInteger(v?.to)&&v.from>index&&v.to>index&&v.from<queue.length&&v.to<queue.length){const [track]=queue.splice(v.from,1);queue.splice(v.to,0,track);}
 if(queue.length>MAX_TV_QUEUE)throw Error('A TV queue supports up to 1,000 songs.');
 return {...s,queue,currentIndex:queue.length?Math.max(0,index):-1};
}

// Clock packets do not change queue metadata. Preserve row identities so opening
// and browsing a queue does not rebuild it on each TV progress update.
export function mergeRemoteQueue(previous=[],incoming=[]){
 const fields=['id','title','artist','uploader_name','cover_art_url','duration_seconds','explicit','genre','mood','bpm','_publicAutoplay','_publicSimilar'];
 let byId;
 const rows=incoming.map((track,index)=>{
   let old=previous[index]?.id===track.id?previous[index]:null;
   if(!old){
     if(!byId){byId=new Map();for(const row of previous){if(!byId.has(row.id))byId.set(row.id,row);}}
     old=byId.get(track.id);
   }
   return old&&fields.every(key=>old[key]===track[key])?old:{...old,...track};
 });
 return rows.length===previous.length&&rows.every((row,index)=>row===previous[index])?previous:rows;
}
// A queue-only edit must not repeat file authorization for the song already
// playing. A new song or a different repeated-song occurrence still resolves.
export function retainedTVTrack(player,ids,index,preserve){
 if(!preserve||index!==player.currentIndex||!ids[index]||player.currentTrack?.id!==ids[index])return null;
 const row=player.queue?.[index];
 return row?.id===ids[index]?row:null;
}
