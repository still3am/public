export const PLAYER_TIP_IDS=['expand','heart','tools','collapse','volume','song-menu','navigation','relocate','switch-profile'];
export const PLAYER_TIPS={
 'song-menu':{title:'Open song options',touch:'Press and hold a song, or tap ••• when it appears on the card.',desktop:'Hover over a song and click •••, or Tab to the button and press Enter.'},
 expand:{title:'Open Now Playing',touch:'Swipe up on the mini-player or tap the song title.',desktop:'Click the song title in the mini-player to see the full player.'},
 heart:{title:'Shape your recommendations',touch:'Tap the heart for more like this. Hold it for less. Tap the thumbs-down to undo. Your library stays the same.',desktop:'Click the heart for more like this. Hold it or press Shift+Enter for less. Click the thumbs-down to undo.'},
 tools:{title:'Find your player tools',touch:'Hold the button beside the heart, then slide to Lyrics, Queue, Connect or Melody and release.',desktop:'Right-click the tools button or press ↓ while focused to open Lyrics, Queue, Connect and Melody.'},
 collapse:{title:'Keep the music playing',touch:'Swipe down from the top bar to return to the mini-player.',desktop:'Press Escape to go back or minimize Now Playing without pausing.'},
 volume:{title:'Adjust volume',touch:'Slide up or down on the artwork to change volume, even on a connected Public TV.',desktop:'Drag the artwork up or down, or use ↑ and ↓ with the player background focused.'},
 'switch-profile':{title:'Switch accounts',touch:'Press and hold your profile picture in the navigation bar, then choose another account.',desktop:'Click and hold your profile picture, then choose another account. With Profile focused, press ↓ to open the list.'},
 relocate:{title:'Move the navigation bar',touch:'Hold the P logo, drag the bar to any screen edge, then release to dock it there.',desktop:'Click and hold the P logo, drag to the top, bottom or either side, then release to dock the bar.'},
 navigation:{title:'Customize your navigation',touch:'Hold More (•••) on the navigation bar to pin shortcuts and adjust Liquid Glass for the bar and mini-player.',desktop:'Right-click More (•••) or press Shift+F10 on it to pin shortcuts and adjust Liquid Glass for the bar and mini-player.'}
};
const clean=ids=>PLAYER_TIP_IDS.filter(id=>Array.isArray(ids)&&ids.includes(id));
export function createPlayerTips({read,write,storage}){
 let state={uid:null,ready:false,done:[]},generation=0,loading=null;
 const listeners=new Set(),jobs=new Map(),memory=new Map();const key=uid=>'public:offline:player-tips:'+encodeURIComponent(uid);
 const emit=()=>listeners.forEach(fn=>fn());
 function local(uid){if(memory.has(uid))return memory.get(uid);try{const v=JSON.parse(storage.getItem(key(uid))||'null');return {done:clean(v?.done),dirty:!!v?.dirty,reset:!!v?.reset,revision:v?.revision||0};}catch{return {done:[],dirty:false,reset:false,revision:0};}}
 function save(uid,value){memory.set(uid,value);try{storage.setItem(key(uid),JSON.stringify(value));}catch{/* Current session state still prevents repeated tips. */}}
 async function flush(uid){
  if(!uid||jobs.has(uid))return jobs.get(uid);const progress=local(uid);if(!progress.dirty)return;
  const job=(async()=>{try{
   const result=await write(old=>({player_tip_ids:progress.reset?progress.done:clean([...(old.player_tip_ids||[]),...progress.done]),recommend_less_explained:progress.reset?progress.done.includes('heart'):old.recommend_less_explained||progress.done.includes('heart')}),uid);
   const latest=local(uid);if(latest.revision!==progress.revision)return;
   const done=clean(result.player_tip_ids);save(uid,{done,dirty:false,reset:false,revision:progress.revision});if(state.uid===uid){state={uid,ready:true,done};emit();}
  }catch{/* Account-scoped outbox retries online and at the next load. */}})();jobs.set(uid,job);
  await job;jobs.delete(uid);const latest=local(uid);if(latest.dirty&&latest.revision!==progress.revision)return flush(uid);
 }
 async function load(uid){
  if(state.uid===uid&&(state.ready||loading))return loading;
  const request=++generation;state={uid,ready:false,done:[]};emit();
  if(!uid){loading=null;return;}
  loading=(async()=>{try{
   const p=await read(uid);if(request!==generation)return;const draft=local(uid);
   let legacy=false;try{legacy=storage.getItem('public:recommend-less-explained:'+encodeURIComponent(uid))==='true';}catch{}
   const done=draft.reset?draft.done:clean([...draft.done,...(p.player_tip_ids||[]),...(p.recommend_less_explained||legacy?['heart']:[])]);
   save(uid,{...draft,done});state={uid,ready:true,done};emit();flush(uid);
  }catch{if(request===generation){const draft=local(uid);state={uid,ready:draft.done.length>0||draft.dirty,done:draft.done};emit();}}finally{if(request===generation)loading=null;}})();return loading;
 }
 function complete(uid,id){if(state.uid!==uid||!uid||(id==='all'?state.done.length===PLAYER_TIP_IDS.length:state.done.includes(id)))return;const previous=local(uid),done=clean([...state.done,...previous.done,...(id==='all'?PLAYER_TIP_IDS:[id])]);save(uid,{...previous,done,dirty:true,revision:previous.revision+1});state={uid,ready:true,done};emit();flush(uid);}
 function replay(uid){if(!uid)return;generation++;loading=null;const old=local(uid);save(uid,{done:[],dirty:true,reset:true,revision:old.revision+1});try{storage.removeItem('public:recommend-less-explained:'+encodeURIComponent(uid));}catch{}state={uid,ready:true,done:[]};emit();flush(uid);}
 return {snapshot:()=>state,load,complete,replay,flush,subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},reset(){generation++;loading=null;state={uid:null,ready:false,done:[]};emit();}};
}

export function playerTipPosition(rect,viewportWidth,viewportHeight,avoid,height=190){
 const width=Math.min(296,viewportWidth-32);
 const left=Math.max(16,Math.min(viewportWidth-width-16,rect.left+rect.width/2-width/2));
 let top=rect.bottom+12+height<viewportHeight?rect.bottom+12:rect.top-height;
 if(avoid&&top<avoid.bottom&&top+height>avoid.top)top=Math.min(rect.top-height,avoid.top-height-12);
 return {left,top:Math.max(16,Math.min(viewportHeight-height-12,top)),width};
}
