import { useEffect, useRef, useState } from 'react';

export default function ConversationMuteSwitch(props) {
  return <MuteControl key={JSON.stringify([props.userId,props.chat.id])} {...props}/>;
}
function MuteControl({ chat, userId, invoke, onChanged, disabled=false }) {
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const lock=useRef(false),mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const confirmed=Boolean(chat.muted_ids?.includes(userId));
  const [muted,setMuted]=useState(confirmed);
  useEffect(()=>{setMuted(confirmed);},[confirmed]);
  async function toggle(){
    if(lock.current||disabled)return;
    lock.current=true;setSaving(true);setError('');
    try{await invoke('mute',{id:chat.id,enabled:!muted});if(mounted.current){
      setMuted(!muted);
      try{await onChanged();}catch{if(mounted.current)setError("Saved. Conversation details couldn’t refresh.");}
    }}
    catch(error){if(mounted.current)setError(error.message);}
    finally{lock.current=false;if(mounted.current)setSaving(false);}
  }
  return <div className="public-conversation-mute">
    <button type="button" role="switch" aria-label="Mute conversation notifications" aria-checked={muted} aria-busy={saving} className="public-group-mute" disabled={disabled||saving} onClick={()=>void toggle()}><span>Mute notifications</span><span className="public-group-switch" data-on={muted}><i/></span></button>
    {error&&<p role="alert">{error}</p>}
  </div>;
}
