import {useEffect,useRef,useState} from 'react';
import {Image as ImageIcon,Music2,Send,Smile,X,CornerUpLeft,FileVideo,Edit3} from 'lucide-react';
import MessageMusicPicker from './MessageMusicPicker';
const EMOJI=['❤️','🔥','😂','🎧','✨','🎶','🥹','🫶','👍','👀','😭','💿'];

export default function MessageComposer({uid,text,onText,share,onShare,reply,onReply,editing,onCancelEdit,file,onFile,onSend,busy,disabled,placeholder,error,onTyping,onFileError}){
 const [picker,setPicker]=useState(false),[emoji,setEmoji]=useState(false);
 const input=useRef(null),fileInput=useRef(null);
 useEffect(()=>{if(reply||editing)input.current?.focus({preventScroll:true});},[reply?.id,editing?.id]);
 useEffect(()=>{const el=input.current;if(el){el.style.height='auto';el.style.height=Math.min(116,el.scrollHeight)+'px';}},[text]);
 const selectFile=e=>{
  const selected=e.target.files?.[0];e.target.value='';
  if(!selected)return;
  const isImage=/^image\/(?:jpeg|png|webp|gif|heic|heif)$/.test(selected.type),video=/^video\/(?:mp4|quicktime|webm)$/.test(selected.type);
  if(!isImage&&!video){onFileError('Choose a JPEG, PNG, WebP, GIF, HEIC, MP4, MOV, or WebM file.');return;}
  if(selected.size>(isImage?10:25)*1024*1024){onFileError('Photos must be under 10 MB and videos under 25 MB.');return;}
  onShare(null);onFile({file:selected,type:isImage?'image':'video'});onFileError('');
 };
 const canSend=!busy&&!disabled&&(text.trim()||share||file);
 const submit=e=>{e?.preventDefault();if(canSend){setEmoji(false);onSend();}};
 return <div className="pm-composer-wrap">
  {error&&<div role="alert" className="pm-message-error pm-composer-error">{error}</div>}
  {editing&&<div className="pm-reply-preview"><Edit3 size={17}/><span><strong>Editing message</strong><small>Save to update it in the conversation.</small></span><button className="pm-message-icon small" aria-label="Cancel editing" onClick={onCancelEdit}><X size={16}/></button></div>}
  {reply&&!editing&&<div className="pm-reply-preview"><CornerUpLeft size={17}/><span><strong>Reply to {reply.sender?.display_name||'message'}</strong><small>{reply.text||reply.share?.title||'Attachment'}</small></span><button className="pm-message-icon small" aria-label="Cancel reply" onClick={()=>onReply(null)}><X size={16}/></button></div>}
  {share&&!editing&&<div className="pm-reply-preview"><Music2 size={20}/><span><strong>{share.title||'Shared '+share.kind}</strong><small>{share.subtitle||share.kind}</small></span><button className="pm-message-icon small" aria-label="Remove attached music" onClick={()=>onShare(null)}><X size={16}/></button></div>}
  {file&&!editing&&<div className="pm-reply-preview">{file.type==='video'?<FileVideo size={20}/>:<ImageIcon size={20}/>}<span><strong>{file.file.name}</strong><small>Private {file.type} · uploaded when you send</small></span><button className="pm-message-icon small" aria-label="Remove attachment" onClick={()=>onFile(null)}><X size={16}/></button></div>}
  {emoji&&<div className="pm-composer-emoji" role="group" aria-label="Choose emoji">{EMOJI.map(e=><button key={e} type="button" onClick={()=>{onText((text+e).slice(0,2000));input.current?.focus({preventScroll:true});}}>{e}</button>)}</div>}
  <form className="pm-message-composer" onSubmit={submit}>
   {!editing&&<><button type="button" className="pm-message-icon composer-tool" disabled={disabled||busy} onClick={()=>setPicker(true)} aria-label="Attach PUBLIC music"><Music2 size={21}/></button><button type="button" className="pm-message-icon composer-tool" disabled={disabled||busy} onClick={()=>fileInput.current?.click()} aria-label="Attach photo or video"><ImageIcon size={21}/></button><input type="file" ref={fileInput} accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif,video/mp4,video/quicktime,video/webm" onChange={selectFile} hidden/></>}
   <div className="pm-message-input"><textarea ref={input} rows={1} maxLength={2000} aria-label="Message" placeholder={placeholder||'Message…'} value={text} disabled={disabled||busy} onChange={e=>{onText(e.target.value);onTyping(e.target.value);}} onBlur={()=>onTyping('')} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent?.isComposing&&window.matchMedia('(min-width:768px)').matches){e.preventDefault();submit();}}}/><button type="button" className="pm-message-icon small" disabled={disabled||busy} aria-label="Choose emoji" aria-expanded={emoji} onClick={()=>setEmoji(v=>!v)}><Smile size={20}/></button></div>
   <button type="submit" className="pm-message-send" disabled={!canSend} aria-label={editing?'Save edit':'Send message'}><Send size={21}/></button>
  </form>
  <MessageMusicPicker uid={uid} open={picker} onClose={()=>setPicker(false)} onPick={item=>{onShare(item);onFile(null);}}/>
 </div>;
}
