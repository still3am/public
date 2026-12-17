export const MOMENT_FORMATS=[
 {id:'artwork',label:'Artwork',hint:'Album art in motion'},
 {id:'lyrics',label:'Lyrics',hint:'A lyric on Flow'},
 {id:'media',label:'Photo or video',hint:'Your life, your soundtrack'},
];
export function momentDraftReady({style,track,rights,files,excerpt}){
 const words=String(excerpt||'').trim();
 return Boolean(track?.id&&rights&&(style==='media'?files>0:style==='lyrics'?words&&words.length<=180&&words.split(/\r?\n/).length<=4:style==='artwork'));
}
export function homeMomentDeck(people,personId){
 const index=people.findIndex(row=>row.user_id===personId);
 if(index<0)return [];
 return [...people.slice(index),...people.slice(0,index)].flatMap(person=>person.posts.map(post=>({...post,user_id:person.user_id})));
}
