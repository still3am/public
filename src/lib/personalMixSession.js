// One viewer/route-scoped personal mix reader. A catalog or account change
// must never leave an older playlist actionable while a new read is pending.
export const emptyPersonalMix=()=>({mix:null,error:false,loading:true,warning:false,recoverable:false});
export function createPersonalMixSession({read,notify,isCurrent=()=>true,isAvailable=()=>true}){
 let state=emptyPersonalMix(),source=null,alive=true,version=0,inflight=null,working=false,retryable=false;const removed=new Set();
 const filter=rows=>rows.filter(row=>!removed.has(row.id));
 const cleanMix=mix=>mix?{...mix,tracks:filter(mix.tracks||[])}:null;
 const publish=next=>{if(alive&&isCurrent()){state=next;notify(state);}};
 function load(fresh=false,tasteOnly=false){
  if(!alive||!isCurrent())return Promise.resolve(false);
  if(inflight&&!fresh&&!tasteOnly)return inflight;
  const request=++version,active=()=>alive&&isCurrent()&&version===request;
  working=true;retryable=false;publish({...state,loading:!state.mix,error:false,recoverable:false});
  let task;
  task=Promise.resolve().then(()=>active()?read({fresh,tasteOnly,source:tasteOnly?source:null,active,filter}):null)
   .then(result=>{
    if(!active())return false;
    if(!result)throw Error("Mix unavailable");
    if(result.keep){retryable=true;publish({...state,warning:true,loading:false,error:!state.mix,recoverable:true});return false;}
    source=result.source?{...result.source,catalog:filter(result.source.catalog)}:null;
    retryable=!!result.warning;publish({mix:cleanMix(result.mix),warning:!!result.warning,error:false,loading:false,recoverable:retryable});return true;
   }).catch(error=>{
    if(active()){
     const status=Number(error?.response?.status??error?.status??error?.statusCode);
     const denied=[401,403,404].includes(status);
     if(denied)source=null;
     retryable=!denied&&(!Number.isFinite(status)||status===408||status===429||status>=500);
     const next=denied?emptyPersonalMix():state;
     publish({...next,error:!next.mix,warning:true,loading:false,recoverable:retryable});
    }
    return false;
   }).finally(()=>{if(inflight===task){inflight=null;working=false;}});
  inflight=task;return task;
 }
 function invalidate(){if(!alive||!isCurrent())return Promise.resolve(false);version++;inflight=null;source=null;working=false;removed.clear();publish(emptyPersonalMix());return load();}
 function remove(id){if(!alive||!isCurrent()||!id)return;removed.add(id);if(source)source={...source,catalog:filter(source.catalog)};if(state.mix?.tracks?.some(row=>row.id===id))publish({...state,mix:cleanMix(state.mix)});}
 function reconnect(){return alive&&isCurrent()&&isAvailable()&&!working&&retryable?load():Promise.resolve(false);}
 function clear(){if(!alive)return;version++;inflight=null;working=false;source=null;publish(emptyPersonalMix());alive=false;}
 return {load,invalidate,remove,reconnect,clear,dispose(){alive=false;version++;inflight=null;working=false;source=null;},snapshot:()=>state};
}
