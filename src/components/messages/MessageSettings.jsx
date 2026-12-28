import {useEffect,useState} from 'react';
import {Pin,BellOff,Archive,Users,Palette,ShieldOff,LogOut,Plus,Check,ChevronRight,MoreHorizontal,Music2} from 'lucide-react';
import {Link} from 'react-router-dom';
import Avatar from '@/components/Avatar';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {messagesApi,messageError,messagesChanged} from '@/lib/messagesApi';
import {useSafety} from '@/context/SafetyContext';
import {ThreadAvatar} from './MessagesInbox';
import NewMessageDialog from './NewMessageDialog';

const POLICIES=[
 ['requests','Anyone can request','Mutual follows can start a conversation. Others need your approval.'],
 ['following','People you follow','Only listeners you follow can start a new conversation.'],
 ['mutual','Mutual follows only','Only listeners who follow you back can start a conversation.'],
 ['off','Nobody','Pause new message requests. Existing accepted conversations remain available.']
];
export function MessagePrivacyDialog({uid,open,onClose}){
 const [policy,setPolicy]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[blocked,setBlocked]=useState([]);const safety=useSafety();
 useEffect(()=>{if(!open)return;let alive=true;setPolicy(null);setError('');Promise.all([messagesApi('preferences',{},uid),messagesApi('blocked_list',{},uid)]).then(([r,b])=>{if(alive){setPolicy(r.policy);setBlocked(b.people||[]);}}).catch(e=>{if(alive)setError(messageError(e));});return()=>{alive=false;};},[uid,open]);
 const save=async(value)=>{if(busy)return;setBusy(true);setError('');try{const r=await messagesApi('set_preferences',{policy:value},uid);if(r.policy!==value)throw Error('Privacy setting was not saved.');setPolicy(r.policy);}catch(e){setError(messageError(e));}finally{setBusy(false);}};
 return <Dialog open={open} onOpenChange={v=>{if(!v&&!busy)onClose();}}><DialogContent className="public-message-dialog">
  <DialogHeader><DialogTitle>Message privacy</DialogTitle><DialogDescription>Control who can start a conversation with you.</DialogDescription></DialogHeader>
  {policy===null&&!error?<p className="pm-message-empty-inline">Loading your preferences…</p>:<div className="pm-privacy-options" role="radiogroup" aria-label="Who can message you">{POLICIES.map(([value,title,detail])=><button key={value} type="button" role="radio" aria-checked={policy===value} disabled={busy} onClick={()=>save(value)} className="pm-privacy-option"><span><strong>{title}</strong><small>{detail}</small></span><span className="pm-select-dot" data-selected={policy===value}>{policy===value&&<Check size={16}/>}</span></button>)}</div>}
  {blocked.length>0&&<section className="pm-group-members"><h3>Blocked listeners</h3>{blocked.map(p=><div key={p.id} className="pm-group-member"><Avatar user={p} size={36}/><span><strong>{p.display_name}</strong><small>{p.username?'@'+p.username:''}</small></span><button className="pm-message-text-button" disabled={busy} onClick={async()=>{if(!window.confirm('Unblock this listener?'))return;setBusy(true);try{const r=await messagesApi('unblock',{targetId:p.id},uid);if(r.blocked!==false)throw Error('Unblock not confirmed.');setBlocked(old=>old.filter(x=>x.id!==p.id));await safety.reload().catch(()=>{});messagesChanged(uid);}catch(e){setError(messageError(e));}finally{setBusy(false);}}}>Unblock</button></div>)}</section>}{error&&<p className="pm-message-error" role="alert">{error}</p>}<p className="pm-dialog-hint">Messages are visible to participants in the app, not end-to-end encrypted. Reporting shares the selected message with moderators. You can decline requests, mute, report, or block a listener.</p>
 </DialogContent></Dialog>;
}
const THEMES=[['none','PUBLIC',''],['preset:flow','Flow','linear-gradient(150deg,#132c25,#7154a4,#313b6a)'],['preset:aurora','Aurora','linear-gradient(150deg,#061d38,#236c75,#8ebba2)'],['preset:water','Water','linear-gradient(160deg,#0f2746,#326882,#b6d0d5)'],['preset:dusk','Dusk','linear-gradient(140deg,#1c213d,#57476c,#a76b7b)'],['preset:dawn','Dawn','linear-gradient(140deg,#692f4b,#9d6757,#e9aa72)']];
export default function ThreadSettings({uid,chat,open,onClose,perform,onLeave,onOpenShared}){
 const [error,setError]=useState(''),[busy,setBusy]=useState(false),[renaming,setRenaming]=useState(false),[name,setName]=useState(chat.group_name||''),[invite,setInvite]=useState(false),[custom,setCustom]=useState('#596579');
 const admin=chat.is_group&&chat.admin_ids?.includes(uid),title=chat.is_group?chat.group_name:chat.peer?.display_name;
 const theme=chat.background?.type==='preset'?'preset:'+chat.background.value:chat.background?.type==='color'?'color':'none';
 useEffect(()=>{setName(chat.group_name||'');setError('');setRenaming(false);},[chat.id]);
 const run=async(action,data={},closeAfter=false)=>{if(busy)return false;setBusy(true);setError('');try{const r=await perform(action,data);if(!r?.ok&&action!=='block')throw Error('The change was not confirmed.');if(closeAfter)onClose();return true;}catch(e){setError(messageError(e));return false;}finally{setBusy(false);}};
 return <><Dialog open={open&&!invite} onOpenChange={v=>{if(!v&&!busy&&!invite)onClose();}}><DialogContent className="public-message-dialog pm-thread-settings">
  <DialogHeader><DialogTitle>Conversation details</DialogTitle><DialogDescription>Manage this conversation and its shared content.</DialogDescription></DialogHeader>
  <div className="pm-thread-settings-person"><ThreadAvatar chat={chat} size={62}/><h3>{title||'PUBLIC listener'}</h3>{!chat.is_group&&!chat.is_self&&chat.peer?.id&&<Link to={'/profile/'+chat.peer.id} onClick={onClose}>View profile <ChevronRight size={14}/></Link>}</div>
  <div className="pm-thread-options">
   <button disabled={busy} onClick={()=>run('pin',{enabled:!chat.pinned})}><Pin size={20}/><span>{chat.pinned?'Unpin':'Pin conversation'}</span>{chat.pinned&&<Check size={16}/>}</button>
   <button disabled={busy} onClick={()=>run('mute',{enabled:!chat.muted})}><BellOff size={20}/><span>{chat.muted?'Unmute':'Mute notifications'}</span>{chat.muted&&<Check size={16}/>}</button>
   <button disabled={busy} onClick={()=>run('archive',{enabled:!chat.archived},true)}><Archive size={20}/><span>{chat.archived?'Unarchive':'Archive conversation'}</span></button>
   <button onClick={()=>{onClose();onOpenShared();}}><Music2 size={20}/><span>Shared music & Moments</span><ChevronRight size={18}/></button>
  </div>
  {chat.dm_status==='accepted'&&!chat.invited&&<section className="pm-theme-select"><h3><Palette size={18}/> Conversation theme</h3><p>Shared with the conversation, not applied to anyone’s other pages.</p><div className="pm-theme-options">{THEMES.map(([id,label,background])=><button type="button" key={id} className="pm-theme-option" aria-pressed={theme===id} disabled={busy} onClick={()=>run('set_background',{background:id==='none'?{type:'none'}:{type:'preset',value:id.split(':')[1]}})}><span style={background?{background}:undefined}>{theme===id&&<Check size={18}/>}</span><small>{label}</small></button>)}</div><div className="pm-color-picker"><label>Custom color<input type="color" aria-label="Conversation color" value={custom} onChange={e=>setCustom(e.target.value)}/></label><button className="pm-message-text-button" onClick={()=>run('set_background',{background:{type:'color',value:custom}})} disabled={busy}>Apply</button></div></section>}
  {chat.is_group&&!chat.invited&&<section className="pm-group-members"><header><h3><Users size={18}/> Members</h3>{admin&&<button className="pm-message-icon small" aria-label="Invite member" onClick={()=>setInvite(true)}><Plus size={19}/></button>}</header>
   {admin&&(renaming?<div className="pm-group-rename"><input aria-label="New group name" value={name} maxLength={80} onChange={e=>setName(e.target.value)}/><button onClick={async()=>{if(await run('group_update',{name}))setRenaming(false);}} disabled={busy||!name.trim()}>Save</button></div>:<button className="pm-message-text-button" onClick={()=>setRenaming(true)}>Rename group</button>)}
   {(chat.members||[]).map(p=><div key={p.id} className="pm-group-member"><Avatar user={p} size={36}/><span><strong>{p.display_name}{p.id===uid?' (you)':''}</strong><small>{chat.invited_ids?.includes(p.id)?'Invited':chat.admin_ids?.includes(p.id)?'Admin':'Member'}</small></span>{admin&&p.id!==uid&&<details><summary aria-label={'Manage '+p.display_name}><MoreHorizontal size={20}/></summary><div>{!chat.invited_ids?.includes(p.id)&&!chat.admin_ids?.includes(p.id)&&<button onClick={()=>run('group_admin',{memberId:p.id})}>Make admin</button>}<button className="pm-danger" onClick={()=>{if(window.confirm('Remove '+p.display_name+' from this group?'))void run('group_remove',{memberId:p.id});}}>Remove</button></div></details>}</div>)}
  </section>}
  <div className="pm-thread-options pm-danger-options">
   {chat.is_group?<button disabled={busy} onClick={async()=>{if(window.confirm('Leave this group?')&&await run('group_leave',{},true))onLeave();}}><LogOut size={20}/><span>Leave group</span></button>:!chat.is_self&&<button disabled={busy} onClick={async()=>{if(window.confirm('Block this listener? They will no longer be able to message you.')&&await run('block',{targetId:chat.peer?.id},true))onLeave();}}><ShieldOff size={20}/><span>Block listener</span></button>}
  </div>{error&&<p className="pm-message-error" role="alert">{error}</p>}
 </DialogContent></Dialog>
 {invite&&<NewMessageDialog uid={uid} open={invite} groupInvite onClose={()=>setInvite(false)} onChoose={async memberId=>{const r=await perform('group_invite',{memberId});if(!r.ok)throw Error('Invitation was not confirmed.');}}/>}
 </>;
}
