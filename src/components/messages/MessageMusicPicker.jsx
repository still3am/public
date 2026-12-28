import {useEffect,useState,useRef} from 'react';
import {Search,Music2,Link2,ChevronRight,X} from 'lucide-react';
import {Image} from '@/components/ui/image';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {usePlayer} from '@/context/PlayerContext';
import {messagesApi,messageError} from '@/lib/messagesApi';

function parseLink(input){
 try{const url=new URL(input.trim(),window.location.origin);
  if(![window.location.origin,'https://publicmusic.base44.app'].includes(url.origin))return null;
  let m=url.pathname.match(/^\/(track|playlist|moments)\/([A-Za-z0-9_-]{1,100})\/?$/);
  if(m)return {kind:m[1]==='moments'?'moment':m[1],ref:m[2]};
  if(url.pathname==='/functions/share-track'&&/^[A-Za-z0-9_-]{1,100}$/.test(url.searchParams.get('id')||''))return {kind:'track',ref:url.searchParams.get('id')};
 }catch{}
 return null;
}
export default function MessageMusicPicker({uid,open,onClose,onPick}){
 const {currentTrack}=usePlayer(),[q,setQ]=useState(''),[songs,setSongs]=useState([]),[loading,setLoading]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false),[url,setUrl]=useState('');
 const req=useRef(0);
 useEffect(()=>{if(open){setQ('');setSongs([]);setError('');setUrl('');}},[open]);
 useEffect(()=>{
  if(!open||q.trim().length<2){setSongs([]);setLoading(false);return;}
  let alive=true;const v=++req.current;setLoading(true);
  const timer=setTimeout(async()=>{try{const r=await messagesApi('search_music',{query:q.trim()},uid);if(alive&&v===req.current)setSongs(r.songs||[]);}catch(e){if(alive&&v===req.current)setError(messageError(e));}finally{if(alive&&v===req.current)setLoading(false);}},300);
  return()=>{alive=false;clearTimeout(timer);};
 },[open,q,uid]);
 const pick=async(item)=>{
  if(busy)return;setBusy(true);setError('');
  try{const r=await messagesApi('share_preview',{share:{kind:item.kind,ref:item.ref,...(item.key?{key:item.key}:{})}},uid);if(!r.share)throw Error('This item could not be shared.');onPick(r.share);onClose();}catch(e){setError(messageError(e));}finally{setBusy(false);}
 };
 const current=currentTrack?.id&&currentTrack.is_published===true&&currentTrack.approval_status==='approved'?{kind:'track',ref:currentTrack.id,title:currentTrack.title,subtitle:currentTrack.artist,cover:currentTrack.cover_art_url}:null;
 const rows=songs.length?songs:!q.trim()&&current?[current]:[];
 return <Dialog open={open} onOpenChange={v=>{if(!v&&!busy)onClose();}}><DialogContent className="public-message-dialog"><DialogHeader><DialogTitle>Share music</DialogTitle><DialogDescription>Only public, approved music and public links can be attached.</DialogDescription></DialogHeader>
  <label className="pm-message-search"><Search size={18}/><input aria-label="Search public songs" placeholder="Search songs or artists" value={q} onChange={e=>setQ(e.target.value)}/>{q&&<button onClick={()=>setQ('')} className="pm-message-icon small" aria-label="Clear song search"><X size={15}/></button>}</label>
  {!q.trim()&&current&&<p className="pm-dialog-eyebrow">Now playing</p>}
  <div className="pm-dialog-list pm-music-results">{loading?<p className="pm-message-empty-inline">Finding music…</p>:rows.length?rows.map(song=><button type="button" key={song.ref} disabled={busy} className="pm-person-row" onClick={()=>pick(song)}>{song.cover?<Image src={song.cover} alt="" className="pm-music-thumb"/>:<span className="pm-music-thumb pm-cover-placeholder"><Music2 size={23}/></span>}<span><strong>{song.title}</strong><small>{song.subtitle}</small></span><ChevronRight size={18}/></button>):<p className="pm-message-empty-inline">{q.trim()?'No matching approved songs.':'Search for a song to send.'}</p>}</div>
  <label className="pm-message-search"><Link2 size={18}/><input aria-label="PUBLIC song, playlist or Moment link" placeholder="Paste a PUBLIC link" value={url} onChange={e=>setUrl(e.target.value)} /></label>
  <button className="pm-message-primary" disabled={!url.trim()||busy} onClick={()=>{const item=parseLink(url);if(item)void pick(item);else setError('Use a valid PUBLIC song, playlist, or Moment link. Share an album from its album page.');}}>Attach link</button>
  {error&&<p role="alert" className="pm-message-error">{error}</p>}
 </DialogContent></Dialog>;
}
