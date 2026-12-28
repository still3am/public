import {useEffect,useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {useAuth} from '@/lib/AuthContext';
import {MessageCircle,Link2,Share2} from 'lucide-react';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {copyText,shareOutsidePublic} from '@/lib/shareLink';

export default function MessageShareProvider(){
 const {user}=useAuth(),nav=useNavigate(),[share,setShare]=useState(null),[notice,setNotice]=useState('');
 useEffect(()=>{
  function open(e){if(!user?.id||user.disabled||user.is_blocked)return;e.preventDefault();setNotice('');setShare(e.detail);}
  window.addEventListener('public:share-content',open);
  return()=>window.removeEventListener('public:share-content',open);
 },[user?.id,user?.disabled,user?.is_blocked]);
 useEffect(()=>setShare(null),[user?.id]);
 const send=()=>{
  const item=share?.item;if(!item)return;
  const query=new URLSearchParams({shareKind:item.kind,shareRef:item.ref,...(item.key?{albumKey:item.key}:{})});
  setShare(null);nav('/messages?'+query.toString());
 };
 return <Dialog open={!!share} onOpenChange={v=>{if(!v)setShare(null);}}><DialogContent className="rounded-3xl max-w-sm">
   <DialogHeader><DialogTitle>Share on PUBLIC</DialogTitle><DialogDescription>Send to a conversation or share a link.</DialogDescription></DialogHeader>
   <div className="grid gap-2">
    <button className="flex items-center gap-3 rounded-2xl px-4 py-3 bg-foreground text-background font-semibold text-left" onClick={send}><MessageCircle size={21}/> Send in Messages</button>
    <button className="flex items-center gap-3 rounded-2xl px-4 py-3 hover:bg-foreground/5 font-medium text-left" onClick={async()=>{try{await copyText(share.data.url);setNotice('Link copied.');}catch{setNotice('Link could not be copied.');}}}><Link2 size={21}/> Copy link</button>
    <button className="flex items-center gap-3 rounded-2xl px-4 py-3 hover:bg-foreground/5 font-medium text-left" onClick={async()=>{try{const r=await shareOutsidePublic(share.data);if(r==='copied')setNotice('Link copied.');else if(r==='shared')setShare(null);}catch{setNotice('Link could not be shared.');}}}><Share2 size={21}/> Share outside PUBLIC</button>
   </div>{notice&&<p role="status" className="text-sm text-muted-foreground">{notice}</p>}
 </DialogContent></Dialog>;
}
