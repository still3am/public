import AutoRecover from "@/components/AutoRecover";
import {useEffect,useRef,useState} from 'react';
import {Trash2,Flag} from 'lucide-react';
import Avatar from '@/components/Avatar';
import {momentsApi,momentError,momentsCreditError} from '@/lib/momentsApi';
import {MomentGif} from './MomentGifPicker';
import './moment-tools.css';

export function MomentThread(props){
 return <ReplyThread key={JSON.stringify([props.moment,props.parent])} {...props}/>;
}
function ReplyThread({moment,discussion,parent,hasReplies,updated,onReply,onReport}){
 const [open,setOpen]=useState(false),[items,setItems]=useState([]),[next,setNext]=useState(null);
 const [loading,setLoading]=useState(false),[error,setError]=useState('');
 const [loaded,setLoaded]=useState(false);
 const live=useRef(true),inFlight=useRef(null);
 const sequence=useRef(0),failedPage=useRef(null),deleteLock=useRef(false);
 const [removing,setRemoving]=useState(false);
 useEffect(()=>{
  live.current=true;
  return()=>{live.current=false;sequence.current++;inFlight.current=null;};
 },[]);
 async function load(offset=0,force=false){
  if(!live.current||(!force&&inFlight.current===offset))return;
  inFlight.current=offset;
  const version=++sequence.current;
  failedPage.current=null;
  setLoading(true);setError('');
  try{
   const result=await momentsApi('replies',{id:moment,...discussion,parent_id:parent,offset});
   if(sequence.current!==version)return;
   if(!Array.isArray(result?.items)||result.items.some(row=>!row?.id)||
    (result.has_more&&(!Number.isSafeInteger(result.next_offset)||result.next_offset<=offset))){
    throw Error('Couldn’t load replies. Please retry.');
   }
   setItems(old=>[...new Map([...(offset?old:[]),...result.items].map(row=>[row.id,row])).values()]);
   setNext(result.has_more?result.next_offset:null);
   setLoaded(true);
  }catch(error){if(sequence.current===version){failedPage.current=momentsCreditError(error)?null:offset;setError(momentError(error));}}
  finally{if(sequence.current===version){inFlight.current=null;setLoading(false);}}
 }
 useEffect(()=>{if(updated){setOpen(true);load(0,true);}},[updated]);
 async function remove(item){
  if(deleteLock.current)return;
  deleteLock.current=true;setRemoving(true);failedPage.current=null;setError('');
  try{await momentsApi('delete_comment',{id:moment,...discussion,comment_id:item.id});if(!live.current)return;setItems(old=>old.filter(row=>row.id!==item.id));await load(0,true);}
  catch(error){if(live.current)setError(momentError(error));}
  finally{deleteLock.current=false;if(live.current)setRemoving(false); }
 }
 if(!(loaded ? items.length || next!==null : hasReplies) && !(open && (loading || error)))return null;
 return <div className="moment-inline-replies">
  <button type="button" className="moment-thread-action" aria-expanded={open} onClick={()=>{setOpen(!open);if(!open)load();}}>{open?'Hide replies':'View replies'}</button>
  {open&&<div className="moment-reply-body">
   {items.map(item=><div className="moment-reply-row" key={item.id}>
    <Avatar user={item.author} size={24}/>
    <div><strong>{item.author?.display_name||'PUBLIC listener'}</strong>{item.body&&<p>{item.body}</p>}<MomentGif id={item.gif_id}/>
     <button type="button" className="moment-thread-action" onClick={()=>onReply(item)}>Reply</button>
    </div>
    {item.can_delete?<button type="button" disabled={removing||loading} aria-label="Delete reply" onClick={()=>remove(item)}><Trash2 size={14}/></button>:<button type="button" aria-label="Report reply" onClick={()=>onReport({type:'moment_comment',id:item.id,userId:item.author?.user_id})}><Flag size={14}/></button>}
   </div>)}
   {loading&&<p role="status">Loading replies…</p>}
   {!loading&&!error&&!items.length&&<p>No replies yet.</p>}
   {!loading&&!removing&&failedPage.current===null&&next!==null&&<button type="button" onClick={()=>load(next)}>View more replies</button>}
   {error&&<p role="alert">{error} {failedPage.current!==null&&<AutoRecover scope={"moment-replies:"+moment+":"+parent} run={()=>load(failedPage.current)}/>}</p>}
  </div>}
 </div>;
}
