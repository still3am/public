// One cancellable read session per authenticated discovery scope. Do not
// display another viewer's catalogue or a stale pre-invalidation snapshot.
const blank=()=>({tracks:[],positions:[],loading:true,error:false});
export function createPublicCollectionSession({fetchRows,notify,isCurrent=()=>true,isAvailable=()=>true}){
 let state=blank(),version=0,inflight=null,alive=true;const removed=new Set();
 const publish=next=>{if(!alive||!isCurrent())return;state=next;notify(state);};
 function load(fresh=false){
  if(!alive||!isCurrent())return Promise.resolve(false);
  if(inflight&&!fresh)return inflight;
  const request=++version;publish({...state,loading:true,error:false});
  let task;
  task=Promise.resolve().then(()=>alive&&isCurrent()&&request===version?fetchRows(fresh===true,()=>alive&&isCurrent()&&request===version):null).then(result=>{
   if(!alive||!isCurrent()||request!==version)return false;
   if(!Array.isArray(result?.tracks)||!Array.isArray(result?.positions))throw Error("Collection unavailable");
   publish({tracks:result.tracks.filter(t=>!removed.has(t.id)),positions:result.positions.filter(p=>!removed.has(p.track_id)),loading:false,error:false});return true;
  }).catch(()=>{if(alive&&isCurrent()&&request===version)publish({...state,loading:false,error:true});return false;})
    .finally(()=>{if(inflight===task)inflight=null;});
  inflight=task;return task;
 }
 function invalidate(){if(!alive||!isCurrent())return Promise.resolve(false);version++;inflight=null;removed.clear();publish(blank());return load();}
 function clear(){if(!alive)return;version++;inflight=null;if(isCurrent())publish(blank());alive=false;}
 function remove(id){if(!alive||!isCurrent()||!id)return;removed.add(id);publish({...state,tracks:state.tracks.filter(t=>t.id!==id),positions:state.positions.filter(p=>p.track_id!==id)});}
 function reconnect(){if(!alive||!isCurrent()||!isAvailable()||state.loading||!state.error)return Promise.resolve(false);return load();}
 return {load,invalidate,clear,remove,reconnect,dispose(){alive=false;version++;inflight=null;},snapshot:()=>state};
}
