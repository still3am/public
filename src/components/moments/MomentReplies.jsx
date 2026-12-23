import AutoRecover from "@/components/AutoRecover";
import {useEffect,useRef,useState} from 'react';
import {Trash2,Flag} from 'lucide-react';
import Avatar from '@/components/Avatar';
import {momentsApi,momentError} from '@/lib/momentsApi';
import {MomentGif} from './MomentGifPicker';
import './moment-tools.css';

export function MomentThread({moment,discussion,parent,hasReplies,updated,onReply,onReport}){
 const [open,setOpen]=useState(false),[items,setItems]=useState([]),[next,setNext]=useState(null);
 const [loading,setLoading]=useState(false),[error,setError]=useState('');
 const [loaded,setLoaded]=useState(false);
 const sequence=useRef(0),failedPage=useRef(null),deleteLock=useRef(false);
 const [removing,setRemoving]=useState(false);
 useEffect(()=>()=>{sequence.current++;},[]);
 async function load(offset=0){
  const version=++sequence.current;
  failedPage.current=null;
  setLoading(true);setError('');
  try{
   const result=await momentsApi('replies',{id:moment,...discussion,parent_id:parent,offset});
   if(sequence.current!==version)return;
   setItems(old=>offset?[...old,...result.items.filter(item=>!old.some(row=>row.id===item.id))]:result.items);
   setNext(result.has_more?result.next_offset:null);
   setLoaded(true);
  }catch(error){if(sequence.current===version){failedPage.current=offset;setError(momentError(error));}}
  finally{if(sequence.current===version)setLoading(false);}
 }
 useEffect(()=>{if(updated){setOpen(true);load();}},[updated]);
 async function remove(item){
  if(deleteLock.current)return;
  deleteLock.current=true;setRemoving(true);failedPage.current=null;setError('');
  try{await momentsApi('delete_comment',{id:moment,...discussion,comment_id:item.id});await load();}
  catch(error){setError(momentError(error));}
  finally{deleteLock.current=false;setRemoving(false); }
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
   {error&&<p role="alert">{error} {failedPage.current!==null&&<AutoRecover scope="MomentReplies.jsx3155" run={()=>load(failedPage.current)}/>}</p>}
  </div>}
 </div>;
}
