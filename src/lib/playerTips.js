export const PLAYER_TIP_IDS=['expand','heart','tools','collapse','volume','song-menu'];
export const PLAYER_TIPS={
 'song-menu':{title:'Your song, more options',touch:'Touch a song to reveal •••, then tap it for options. Press and hold the song to open the same menu directly.',desktop:'Use the ••• button on a song card for its menu. It appears on hover, or when you Tab to it. Press Enter to open.'},
 expand:{title:'Open your player',touch:'Tap the song or swipe up on the mini-player to expand it.',desktop:'Click the song in the mini-player to open Now Playing.'},
 heart:{title:'Tune your recommendations',touch:'Hold the heart to recommend less. It becomes a thumbs-down; tap it to undo. Saved music stays saved.',desktop:'Hold the heart or press Shift+Enter to recommend less. Click the thumbs-down to undo.'},
 tools:{title:'Your player tools',touch:'Hold this button to reveal Lyrics, Queue, Connect and Melody. Slide to an icon and release, or tap an icon.',desktop:'Hold or right-click this button to reveal your tools. With keyboard focus, press Arrow Down to open the menu.'},
 collapse:{title:'Keep listening',touch:'Swipe down from the top bar to minimize the player. Your music keeps playing.',desktop:'Press Escape to go back or minimize Now Playing. Your music keeps playing.'},
 volume:{title:'Adjust volume on the artwork',touch:'Drag up or down on the cover to change volume. This also controls a connected Public TV.',desktop:'Drag the cover up or down to change volume. You can also use Up/Down arrows while focus is on the player background.'}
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

export function playerTipPosition(rect,viewportWidth,viewportHeight,avoid){
 const width=Math.min(296,viewportWidth-32),height=190;
 const left=Math.max(16,Math.min(viewportWidth-width-16,rect.left+rect.width/2-width/2));
 let top=rect.bottom+12+height<viewportHeight?rect.bottom+12:rect.top-height;
 if(avoid&&top<avoid.bottom&&top+height>avoid.top)top=Math.min(rect.top-height,avoid.top-height-12);
 return {left,top:Math.max(16,Math.min(viewportHeight-height-12,top)),width};
}
