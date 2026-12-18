export const MOMENT_FORMATS=[
 {id:'artwork',label:'Artwork',hint:'Album art in motion'},
 {id:'lyrics',label:'Lyrics',hint:'A lyric on Flow'},
 {id:'media',label:'Photo or video',hint:'Your life, your soundtrack'},
];
// Direct music formats shown on the Edit canvas, above the tool dock.
export const MOMENT_MUSIC_FORMATS=[
 {id:'card',label:'Card',hint:'Song card'},
 {id:'artwork',label:'Artwork',hint:'Cover art'},
 {id:'lyrics',label:'Lyrics',hint:'Timed lyrics'},
];
// A published lyric Moment keeps only the track and clip timing. This marker
// tells the reel to read timed lyrics from the approved source instead of a
// stored excerpt. It is never provider lyric text.
export const MOMENT_SYNCED_LYRIC_MARK='♪';
export function momentDraftReady({style,track,rights,files,excerpt,synced=false}){
 const words=String(excerpt||'').trim();
 if(!(track?.id&&rights))return false;
 if(style==='media')return files>0;
 if(style==='lyrics')return Boolean(synced||(words&&words.length<=180&&words.split(/\r?\n/).length<=4));
 return style==='card'||style==='artwork';
}
// One normalized draft model feeds the editor canvas, review, share and the reel.
export function momentDraftPost({id,caption='',style='media',media=[],track=null,excerpt='',lyricStyle='bold',flow=true,photoAutoplay='normal',start=0,duration=15,musicVolume=.8,originalVolume=0}){
 return {
  id,
  caption,
  media:style==='media'?media:[],
  moment_style:style,
  track,
  lyric_excerpt:style==='lyrics'?excerpt:'',
  lyric_style:lyricStyle,
  flow_enabled:flow,
  photo_autoplay:photoAutoplay,
  clip_start:start,
  clip_duration:duration,
  music_volume:musicVolume,
  original_volume:originalVolume,
 };
}
export function homeMomentDeck(people,personId){
 const index=people.findIndex(row=>row.user_id===personId);
 if(index<0)return [];
 return [...people.slice(index),...people.slice(0,index)].flatMap(person=>person.posts.map(post=>({...post,user_id:person.user_id})));
}