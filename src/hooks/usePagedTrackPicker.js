import {useEffect,useMemo,useRef,useState} from 'react';
import {base44,readTrackMetadata} from '@/api/base44Client';
import {readLibraryRows} from '@/lib/libraryRows';
import {withReadTimeout} from '@/lib/readTimeout';
import {loadPickerPage,pickerPlan,pickableTracks} from '@/lib/pagedTrackPicker';
import {pickerFailureState} from '@/lib/pickerRecovery';
const empty={key:'',rows:[],loading:false,error:'',next:null,denied:false,retryable:false};
export function usePagedTrackPicker({uid,scope,query,tracks,libraryIds,blocked,momentMode,hideExplicit}){
 const ownKey=tracks.map(row=>row.id).filter(Boolean).sort().join(','),savedKey=[...libraryIds].sort().join(',');
 const hiddenKey=[...blocked].sort().join(',');
 const identity=JSON.stringify([uid||'',scope,query,scope==='library'?savedKey:'',scope==='own'?ownKey:'',hiddenKey,momentMode,hideExplicit]);
 const [state,setState]=useState(empty),[revision,setRevision]=useState(0);
 const epoch=useRef(0),session=useRef(null),alive=useRef(true),active=useRef(identity);active.current=identity;
 const filterRef=useRef({});filterRef.current={uid,scope,query,ownIds:ownKey.split(',').filter(Boolean),libraryIds:[...libraryIds],hidden:[...blocked],momentMode,hideExplicit};
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;epoch.current++;};},[]);
 useEffect(()=>{
  const reset=()=>{session.current=null;epoch.current++;setState(empty);setRevision(n=>n+1);};
  window.addEventListener('account:cleared',reset);window.addEventListener('catalog:invalidate',reset);window.addEventListener('blocks:changed',reset);
  return()=>{window.removeEventListener('account:cleared',reset);window.removeEventListener('catalog:invalidate',reset);window.removeEventListener('blocks:changed',reset);};
 },[]);
 const current=(key,version)=>alive.current&&active.current===key&&epoch.current===version;
 async function readPage(job,position,append){
  if(job.busy||!current(job.key,job.version))return;
  job.busy=true;
  setState(old=>old.key===job.key?{...old,error:'',loading:true,retryable:false}:{...empty,key:job.key,loading:true});
  try{
   let page=position,result,rows=[];
   // Keep scan progress local until the entire page load succeeds. A failed
   // later scan must not poison a retry with IDs from an uncommitted page.
   const seen=new Set(job.fetched);
   // A page can contain tracks excluded by field permissions or the current
   // listener's preferences. Scan a small bounded window before showing empty.
   for(let scan=0;scan<4;scan++){
    result=await withReadTimeout(loadPickerPage(readTrackMetadata,job.plan,page),12000,'Music took too long to load.');
    if(!current(job.key,job.version))return;
    let added=0;
    for(const row of result.rows)if(row?.id&&!seen.has(row.id)){seen.add(row.id);added++;}
    if((append||scan>0)&&result.next&&!added&&result.next.batch===page.batch)throw Error('Music pagination did not advance.');
    rows=pickableTracks(result.rows,{...filterRef.current,libraryIds:job.saved});
    if(rows.length||!result.next)break;
    page=result.next;
   }
   job.fetched=seen;job.next=result.next;job.failed=null;
   setState(old=>({key:job.key,rows:append?[...new Map([...old.rows,...rows].map(row=>[row.id,row])).values()]:rows,loading:false,error:'',next:result.next,denied:false,retryable:false}));
  }catch(error){if(current(job.key,job.version)){job.failed={position,append};setState(old=>pickerFailureState(old,job.key,error));}}
  finally{job.busy=false;}
 }
 useEffect(()=>{
  const key=identity,version=++epoch.current;session.current=null;
  setState(old=>old.key===key?{...old,loading:true,error:'',retryable:false}:{...empty,key,loading:true});
  const timer=setTimeout(async()=>{
   if(!current(key,version))return;
   const f=filterRef.current;
   let saved=f.libraryIds;
   try{
    if(scope==='library'&&uid&&!saved.length){
     const rows=await readLibraryRows(base44.entities.LibraryItem,{user_id:uid});
     saved=[...new Set(rows.map(row=>row.track_id).filter(Boolean))];
    }
    if(!current(key,version))return;
    const job={key,version,saved,plan:pickerPlan({scope,uid,query,savedIds:saved,ownIds:f.ownIds,momentMode:f.momentMode,hideExplicit:f.hideExplicit}),next:null,failed:null,busy:false,fetched:new Set()};
    session.current=job;
    await readPage(job,{batch:0,cursor:null,legacy:0},false);
   }catch(error){if(current(key,version))setState(old=>pickerFailureState(old,key,error,'Your saved music could not load.'));}
  },query.trim()?220:0);
  return()=>{clearTimeout(timer);epoch.current++;};
 },[identity,revision]);
 const stateCurrent=state.key===identity;
 const local=useMemo(()=>pickableTracks(tracks,{uid,scope,query,libraryIds:[...libraryIds],ownIds:ownKey.split(',').filter(Boolean),hidden:[...blocked],momentMode,hideExplicit}),[tracks,identity]);
 const denied=stateCurrent&&state.denied;
 const rows=useMemo(()=>denied?[]:pickableTracks([...(stateCurrent?state.rows:[]),...local],{...filterRef.current,libraryIds:session.current?.key===identity?session.current.saved:[...libraryIds]}),[stateCurrent,state.rows,local,identity,denied]);
 const loadMore=()=>{const job=session.current;if(!denied&&job?.key===identity&&job.next&&!job.failed)return readPage(job,job.next,true);};
 const reload=()=>{const job=session.current;if(job?.key===identity&&job.failed)return readPage(job,job.failed.position,job.failed.append);else setRevision(n=>n+1);};
 return {rows,loading:!stateCurrent||state.loading,error:stateCurrent?state.error:'',hasMore:stateCurrent&&!denied&&!!state.next,denied,retryable:stateCurrent&&state.retryable,loadMore,reload};
}
