import {useAuth} from '@/lib/AuthContext';
import {useCallback,useEffect,useRef,useState} from "react";
import {globalSearch,peekSearch} from "@/lib/globalSearch";
import {useUnpublishedSync} from "@/hooks/useUnpublishedSync";
import {searchKey,pendingSearch,searchStateFor,EMPTY_SEARCH} from "@/lib/searchState";

const DEBOUNCE_MS=250;
/** Key each result to the exact listener, scope and query. A new search never
 * briefly borrows the previous term's rows, empty message or failure state. */
export function useGlobalSearch(query,scope="all"){
 const uid=useAuth().user?.id||"";
 const term=query.trim(),key=searchKey(uid,scope,term);
 const [state,setState]=useState(()=>pendingSearch(key,term,peekSearch(term,scope,uid)));
 const [nonce,setNonce]=useState(0);
 const request=useRef(0),forceFresh=useRef(false);
 const current=searchStateFor(state,key,term,peekSearch(term,scope,uid));
 useUnpublishedSync(id=>setState(old=>({...old,results:{...old.results,tracks:old.results.tracks.filter(t=>t.id!==id)}})));
 useEffect(()=>{
   const id=++request.current;
   if(!term){setState(pendingSearch(key,term));return}
   const fresh=forceFresh.current;forceFresh.current=false;
   setState(previous=>pendingSearch(key,term,fresh?(previous.key===key?previous.results:null):peekSearch(term,scope,uid)));
   const timer=setTimeout(async()=>{
     try{
       const results=await globalSearch(term,{fresh,scope,uid});
       if(id===request.current)setState({key,results,searching:false,failed:!!results.failed,peopleFailed:!!results.peopleFailed});
     }catch{
       if(id===request.current)setState(old=>({...searchStateFor(old,key,term,null),searching:false,failed:true,peopleFailed:true}));
     }
   },DEBOUNCE_MS);
   return()=>{clearTimeout(timer);if(request.current===id)request.current++};
 },[key,term,scope,uid,nonce]);
 const refresh=useCallback(()=>{forceFresh.current=true;setNonce(n=>n+1)},[]);
 useEffect(()=>{
   const invalidate=()=>{request.current++;setState(old=>({...old,results:EMPTY_SEARCH,searching:!!term,failed:false,peopleFailed:false}));refresh()};
   window.addEventListener("catalog:invalidate",invalidate);window.addEventListener("account:cleared",invalidate);
   return()=>{window.removeEventListener("catalog:invalidate",invalidate);window.removeEventListener("account:cleared",invalidate)};
 },[refresh,term]);
 return {...current.results,searching:current.searching,failed:current.failed,peopleFailed:current.peopleFailed,hasQuery:!!term,refresh}
}