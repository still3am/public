import {useCallback,useEffect,useRef,useState} from "react";
import {useUnpublishedSync} from "@/hooks/useUnpublishedSync";
import {createPublicCollectionSession} from "@/lib/publicCollectionSession";
const initial={tracks:[],positions:[],loading:true,error:false};
export function usePublicCollection(scope,enabled,fetchRows){
 const scopeRef=useRef(scope),enabledRef=useRef(enabled),controller=useRef(null);
 scopeRef.current=scope;enabledRef.current=enabled;
 const [view,setView]=useState({scope:null,...initial});
 useUnpublishedSync(useCallback(id=>controller.current?.remove(id),[]));
 useEffect(()=>{
  if(!enabled)return;
  const current=()=>enabledRef.current&&scopeRef.current===scope;
  const session=createPublicCollectionSession({fetchRows,isCurrent:current,isAvailable:()=>!document.hidden&&navigator.onLine!==false,notify:next=>setView({scope,...next})});
  controller.current=session;void session.load();
  const invalidate=()=>{void session.invalidate();},clear=()=>session.clear(),recover=()=>{void session.reconnect();};
  window.addEventListener("catalog:invalidate",invalidate);window.addEventListener("account:cleared",clear);
  window.addEventListener("online",recover);document.addEventListener("visibilitychange",recover);
  return()=>{session.dispose();if(controller.current===session)controller.current=null;window.removeEventListener("catalog:invalidate",invalidate);window.removeEventListener("account:cleared",clear);window.removeEventListener("online",recover);document.removeEventListener("visibilitychange",recover);};
 },[scope,enabled,fetchRows]);
 const reload=useCallback((fresh=true)=>controller.current?.load(fresh)??Promise.resolve(false),[]);
 return {...(enabled&&view.scope===scope?view:initial),reload};
}
