import {useEffect,useMemo,useRef,useState} from 'react';
import {base44} from '@/api/base44Client';
import {useAuth} from '@/lib/AuthContext';
import {useLibrary} from '@/context/LibraryContext';
import {useSafety} from '@/context/SafetyContext';
import {listRecords} from '@/lib/offlineCache';
import {deviceAccountActive} from '@/lib/devicePlaylists';
import {readAllPages} from '@/lib/readPages';
import {withReadTimeout} from '@/lib/readTimeout';
import {personalPickerRows} from '@/lib/personalMusicPicker';

export function usePersonalMusicPicker(enabled=true,includeUploads=false){
 const {user}=useAuth(),uid=user?.id,{ids}=useLibrary(),{blocked}=useSafety();
 const [state,setState]=useState({uid:null,native:[],downloads:[],loading:false,failed:false});
 const [revision,setRevision]=useState(0),account=useRef(uid);account.current=uid;
 const key=[...(ids||[])].sort().join(',');
 useEffect(()=>{
  if(!enabled||!uid)return;
  const refresh=()=>setRevision(value=>value+1),storage=e=>{if(e.type==='account:cleared'||e.key==='public:active-account'&&!deviceAccountActive(uid))setState({uid:null,native:[],downloads:[],loading:false,failed:false});};
  window.addEventListener('online',refresh);window.addEventListener('offlinecache:change',refresh);window.addEventListener('storage',storage);window.addEventListener('account:cleared',storage);
  return()=>{window.removeEventListener('online',refresh);window.removeEventListener('offlinecache:change',refresh);window.removeEventListener('storage',storage);window.removeEventListener('account:cleared',storage);};
 },[uid,enabled]);
 useEffect(()=>{
  if(!enabled||!uid)return;
  let alive=true;
  const current=()=>alive&&account.current===uid&&deviceAccountActive(uid);
  setState(previous=>previous.uid===uid?{...previous,loading:true,failed:false}:{uid,native:[],downloads:[],loading:true,failed:false});
  const downloaded=Promise.resolve().then(()=>listRecords(uid)).then(rows=>{if(current())setState(previous=>previous.uid===uid?{...previous,downloads:rows||[]}:previous);}).catch(()=>{});
  const saved=async()=>{
   const known=key.split(',').filter(Boolean);
   let trackIds=known;
   if(!known.length){
    const items=await readAllPages(options=>base44.entities.LibraryItem.filter({user_id:uid},{sort:'-created_date',...options}));
    trackIds=[...new Set(items.map(item=>item.track_id).filter(Boolean))];
   }
   const rows=[];
   for(let start=0;start<trackIds.length;start+=200)rows.push(...await readAllPages(options=>base44.entities.Track.filter({id:{$in:trackIds.slice(start,start+200)}},{...options})));
   return rows;
  };
  const own=()=>readAllPages(options=>base44.entities.Track.filter({uploader_id:uid},{sort:'-created_date',...options}));
  const reads=navigator.onLine?[withReadTimeout(saved(),12000),...(includeUploads?[withReadTimeout(own(),12000)]:[])]:[];
  Promise.allSettled(reads).then(results=>{if(!current())return;const rows=results.flatMap(result=>result.status==='fulfilled'?result.value:[]);setState(previous=>{if(previous.uid!==uid)return previous;const failed=!navigator.onLine||results.some(result=>result.status==='rejected');const denied=results.some(result=>result.status==='rejected'&&[401,403].includes(Number(result.reason?.response?.status??result.reason?.status)));const native=failed&&!denied?[...new Map([...previous.native,...rows].map(row=>[row.id,row])).values()]:rows;return {...previous,native,loading:false,failed};});});
  void downloaded;
  return()=>{alive=false;};
 },[uid,key,enabled,includeUploads,revision]);
 const active=state.uid===uid&&deviceAccountActive(uid);
 const rows=useMemo(()=>active?personalPickerRows({uid,native:state.native,downloads:state.downloads,blocked,allowExplicit:user?.show_explicit===true}):[],[uid,active,state.native,state.downloads,blocked,user?.show_explicit]);
 return {rows,loading:!!(enabled&&uid&&(state.uid!==uid||active&&state.loading)),failed:active&&state.failed,reload:()=>setRevision(value=>value+1)};
}
