// Own one artist page read session; never publish a previous viewer or invalidated catalog.
const blank=()=>({artist:null,tracks:[],loading:true,error:false,tracksReady:false});
export function createArtistPageSession({fetchArtist,fetchTracks,notify,isCurrent=()=>true,isAvailable=()=>true}){
 let state=blank(),alive=true,version=0,inflight=null,retryable=false;const removed=new Set();
 const publish=next=>{if(alive&&isCurrent()){state=next;notify(state);}};
 function load(fresh=false){
  if(!alive||!isCurrent())return Promise.resolve(false);
  if(inflight&&!fresh)return inflight;
  const request=++version,active=()=>alive&&isCurrent()&&version===request;
  retryable=false;publish({...state,loading:true,error:false});let task;
  task=Promise.resolve().then(async()=>{
   if(!active())return false;
   const artist=await fetchArtist();
   if(!active())return false;
   if(!artist){publish({...blank(),loading:false,tracksReady:true});return true;}
   const same=state.artist?.name===artist.name;
   publish({...state,artist,tracks:same?state.tracks:[],tracksReady:same&&state.tracksReady});
   const rows=artist.name?await fetchTracks(artist.name,active):[];
   if(!active())return false;
   if(!Array.isArray(rows))throw Error("Artist catalogue unavailable");
   publish({artist:state.artist,tracks:rows.filter(t=>!removed.has(t.id)),loading:false,error:false,tracksReady:true});return true;
  }).catch(error=>{
   if(active()){
    const status=Number(error?.response?.status??error?.status??error?.statusCode);
    const denied=[401,403,404].includes(status);
    retryable=!denied&&(!Number.isFinite(status)||status===408||status===429||status>=500);
    publish({...((denied)?blank():state),loading:false,error:true});
   }
   return false;
  })
   .finally(()=>{if(inflight===task)inflight=null;});
  inflight=task;return task;
 }
 function invalidate(){if(!alive||!isCurrent())return Promise.resolve(false);version++;inflight=null;removed.clear();publish(blank());return load();}
 function remove(id){if(!alive||!isCurrent()||!id)return;removed.add(id);publish({...state,tracks:state.tracks.filter(t=>t.id!==id)});}
 function clear(){if(!alive)return;version++;inflight=null;publish(blank());alive=false;}
 function reconnect(){return alive&&isCurrent()&&isAvailable()&&!state.loading&&state.error&&retryable?load():Promise.resolve(false);}
 function patchArtist(update){if(!alive||!isCurrent()||!state.artist)return;publish({...state,artist:update(state.artist)});}
 return {load,invalidate,remove,clear,reconnect,patchArtist,dispose(){alive=false;version++;inflight=null;},snapshot:()=>state};
}
