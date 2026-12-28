import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {ArrowLeft,MoreHorizontal,MessageCircle,Music2,ChevronDown,ShieldCheck} from 'lucide-react';
import {Link} from 'react-router-dom';
import {ThreadAvatar} from './MessagesInbox';
import MessageBubble from './MessageBubble';
import MessageComposer from './MessageComposer';
import ThreadSettings from './MessageSettings';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {messageDate} from '@/lib/messageTime';
import {messagesApi,messageError} from '@/lib/messagesApi';

const THEME={flow:'linear-gradient(145deg,#15212928,#7753a032,#233f6024)',aurora:'linear-gradient(145deg,#0b48602e,#397c562e)',sky:'linear-gradient(145deg,#aacfea48,#455e9638)',water:'linear-gradient(145deg,#1a547135,#7faab43a)',dusk:'linear-gradient(145deg,#473b6c38,#b0607934)',dawn:'linear-gradient(145deg,#8f4b6433,#e3a96b40)',sunset:'linear-gradient(145deg,#d4836040,#8c485c35)'};
function threadStyle(theme){
 if(theme?.type==='preset'&&THEME[theme.value])return {backgroundImage:THEME[theme.value]};
 if(theme?.type==='color'&&/^#[0-9a-f]{6}$/i.test(theme.value||''))return {backgroundImage:'linear-gradient(135deg,'+theme.value+'33,transparent)'};
 if(theme?.type==='gradient')try{const g=JSON.parse(theme.value);if(Array.isArray(g.colors)&&g.colors.length<=5&&g.colors.every(c=>/^#[0-9a-f]{6}$/i.test(c)))return {backgroundImage:'linear-gradient(145deg,'+[...g.colors.map(c=>c+'33'),'transparent'].join(',')+')'};}catch{}
 return {};
}
function dayOf(x){const d=messageDate(x);return Number.isFinite(d.getTime())?d.toDateString():'';}
function dayLabel(x){const d=messageDate(x);if(!Number.isFinite(d.getTime()))return '';return d.toDateString()===new Date().toDateString()?'Today':d.toLocaleDateString([],{weekday:'short',month:'short',day:'numeric'});}
function SharedItems({uid,id,open,onClose}){
 const [items,setItems]=useState([]),[cursor,setCursor]=useState(null),[loading,setLoading]=useState(false),[error,setError]=useState(''),[kind,setKind]=useState('music');
 const request=useRef(0);const load=async(next=null)=>{const version=++request.current;setLoading(true);setError('');try{const r=await messagesApi('shared',{id,kind,...(next?{cursor:next}:{})},uid);if(version!==request.current)return;setItems(old=>next?[...new Map([...old,...r.messages].map(x=>[x.id,x])).values()]:r.messages||[]);setCursor(r.nextCursor||null);}catch(e){if(version===request.current)setError(messageError(e));}finally{if(version===request.current)setLoading(false);}};
 useEffect(()=>{if(open){setItems([]);setCursor(null);void load();}return()=>{request.current++;};},[open,id,kind]);
 return <Dialog open={open} onOpenChange={v=>{if(!v)onClose();}}><DialogContent className="public-message-dialog"><DialogHeader><DialogTitle>Shared with you</DialogTitle><DialogDescription>Music, Moments and private media sent in this conversation.</DialogDescription></DialogHeader><div className="pm-message-segment" role="group" aria-label="Shared item type"><button data-active={kind==='music'} onClick={()=>setKind('music')}>Music & Moments</button><button data-active={kind==='media'} onClick={()=>setKind('media')}>Photos & videos</button></div><div className="pm-dialog-list">{items.map(m=><MessageBubble key={m.id} uid={uid} chat={{id,dm_status:'declined',is_group:false}} message={{...m,deleted:false}} readOnly onError={setError} onDelete={()=>Promise.reject(Error('Open the full conversation to remove messages.'))} onReport={()=>Promise.reject(Error('Open the full conversation to report messages.'))}/>)}{loading&&!items.length?<p>Loading shared items…</p>:!items.length?<p className="pm-message-empty-inline">Items you share will appear here.</p>:null}{cursor&&<button className="pm-message-text-button" disabled={loading} onClick={()=>load(cursor)}>More shared items</button>}</div>{error&&<p role="alert" className="pm-message-error">{error}</p>}</DialogContent></Dialog>;
}
export default function MessagesThread({uid,thread,selected,loading,error,onBack,onNew,onLoadOlder,olderBusy,perform,onLeave,composer,onNotice}){
 const chat=thread?.chat,messages=thread?.messages||[],[settings,setSettings]=useState(false),[shared,setShared]=useState(false),[nearBottom,setNearBottom]=useState(true),[responding,setResponding]=useState(false);
 const scroll=useRef(null),previous=useRef({id:null,length:0,first:null}),keepScroll=useRef(null);
 useEffect(()=>{setSettings(false);setShared(false);setNearBottom(true);previous.current={id:null,length:0,first:null};},[selected]);
 useLayoutEffect(()=>{
  const el=scroll.current;if(!el)return;
  const prev=previous.current,first=messages[0]?.id;
  if(keepScroll.current){el.scrollTop=keepScroll.current.top+(el.scrollHeight-keepScroll.current.height);keepScroll.current=null;}
  else if(prev.id!==selected||nearBottom&&(prev.length!==messages.length||prev.first!==first))el.scrollTop=el.scrollHeight;
  previous.current={id:selected,length:messages.length,first};
 },[selected,messages.length,messages[0]?.id,nearBottom]);
 const goBottom=()=>{if(scroll.current)scroll.current.scrollTop=scroll.current.scrollHeight;setNearBottom(true);};
 const history=async()=>{if(olderBusy||!thread?.nextCursor)return;const el=scroll.current;if(el)keepScroll.current={top:el.scrollTop,height:el.scrollHeight};try{await onLoadOlder();}catch{keepScroll.current=null;}};
 if(!selected)return <section className="pm-thread-placeholder"><div className="pm-thread-art" aria-hidden="true"><span/><i/><MessageCircle size={61} strokeWidth={1.3}/><Music2 size={23}/></div><span className="pm-message-kicker">PUBLIC. / Messages</span><h2>Good music.<br/>Better together.</h2><p>Start a conversation, send a song, or reconnect with a listener.</p><button className="pm-message-primary" onClick={onNew}>New message</button></section>;
 if(!chat)return <section className="pm-message-thread"><header className="pm-thread-header"><button className="pm-message-icon" onClick={onBack} aria-label="Back to conversations"><ArrowLeft/></button><h2>Conversation</h2></header><div className="pm-thread-loading">{loading?'Opening conversation…':error||'This conversation is unavailable.'}</div></section>;
 const name=chat.is_group?chat.group_name:chat.peer?.display_name||'PUBLIC listener',incoming=chat.invited||!chat.is_group&&chat.dm_status==='pending'&&chat.dm_requester!==uid,outgoing=!chat.is_group&&chat.dm_status==='pending'&&chat.dm_requester===uid;
 const disabled=incoming||chat.dm_status==='declined'||outgoing&&messages.length>0||chat.is_group&&chat.participant_ids?.filter(id=>id!==uid&&!chat.invited_ids?.includes(id)).length===0;
 const lastOwn=[...messages].reverse().find(m=>m.sender_id===uid&&!m.deleted)?.id;
 const respond=async accept=>{if(responding)return;setResponding(true);try{await perform(chat.invited?'group_respond':'respond',{accept});if(!accept)onLeave();}catch(e){onNotice(messageError(e));}finally{setResponding(false);}};
 return <section className="pm-message-thread" aria-label={'Conversation with '+name} style={threadStyle(chat.background)}>
  <header className="pm-thread-header"><button className="pm-message-icon pm-thread-back" onClick={onBack} aria-label="Back to conversations"><ArrowLeft size={23}/></button><ThreadAvatar chat={chat} size={44}/><span className="pm-thread-title">{!chat.is_group&&!chat.is_self&&chat.peer?.id?<Link to={'/profile/'+chat.peer.id}><h2>{name}</h2></Link>:<h2>{name}</h2>}<small>{chat.is_group?chat.invited?'Group invitation':(chat.participant_ids?.length||0)+' members':chat.is_self?'Your private collection':chat.peer?.username?'@'+chat.peer.username:'PUBLIC listener'}</small></span><button className="pm-message-icon" onClick={()=>setSettings(true)} aria-label="Conversation details"><MoreHorizontal size={24}/></button></header>
  {(incoming||outgoing||chat.dm_status==='declined')&&<div className="pm-request-banner"><ShieldCheck size={21}/><span><strong>{chat.invited?'Group invitation':incoming?'Message request':outgoing?'Message request sent':'Request declined'}</strong><small>{chat.invited?'Accept to receive future messages.':incoming?'Accept to start chatting. Your read receipt stays private until acceptance.':outgoing?messages.length?'You can send one introduction before they accept.':'Send one introduction to request a conversation.':'You can no longer send messages here.'}</small></span>{incoming&&<div><button disabled={responding} className="pm-message-primary" onClick={()=>respond(true)}>Accept</button><button disabled={responding} className="pm-message-secondary" onClick={()=>respond(false)}>Decline</button></div>}</div>}
  <div className="pm-thread-scroll" ref={scroll} onScroll={()=>{const el=scroll.current;if(el)setNearBottom(el.scrollHeight-el.clientHeight-el.scrollTop<90);}} role="log" aria-label="Messages" aria-live="off"><div className="pm-thread-content">
   {thread.nextCursor&&<button className="pm-load-history" disabled={olderBusy} onClick={history}>{olderBusy?'Loading…':'Load earlier messages'}</button>}
   {!messages.length&&!incoming&&<div className="pm-thread-intro"><ThreadAvatar chat={chat} size={68}/><h3>{name}</h3><p>{chat.is_self?'Keep discoveries, links and thoughts here. Only you can see this chat in the app.':chat.is_group?'Share music with your group once they join.':'This is the beginning of your conversation.'}</p><span><ShieldCheck size={15}/> Participant-only messages</span></div>}
   {messages.map((m,i)=><div key={m.id}>{(i===0||dayOf(messages[i-1]?.created_date)!==dayOf(m.created_date))&&<div className="pm-message-day"><span>{dayLabel(m.created_date)}</span></div>}<MessageBubble uid={uid} chat={chat} message={m} previous={messages[i-1]} next={messages[i+1]} lastOwn={lastOwn} onReply={composer.onReply} onEdit={composer.onEdit} onDelete={m=>perform('delete_message',{messageId:m.id})} onReact={(m,emoji)=>perform('react',{messageId:m.id,emoji})} onReport={async(m,reason)=>{await perform('report',{messageId:m.id,reason});onNotice('Report received.');}} onError={onNotice}/></div>)}
   {thread.typing?.length>0&&<div className="pm-typing-indicator" role="status"><span className="pm-typing-dots"><i/><i/><i/></span>{thread.typing.join(', ')} {thread.typing.length===1?'is':'are'} typing…</div>}
  </div></div>
  {!nearBottom&&<button className="pm-jump-bottom" onClick={goBottom} aria-label="Jump to latest message"><ChevronDown size={21}/></button>}
  {error&&<p className="pm-message-error pm-thread-recovery" role="status">{error}</p>}
  {!incoming&&chat.dm_status!=='declined'&&<MessageComposer {...composer} uid={uid} disabled={disabled} placeholder={outgoing&&messages.length?'Waiting for acceptance…':disabled?'Waiting for group members…':'Message…'}/>}
  <ThreadSettings uid={uid} chat={chat} open={settings} onClose={()=>setSettings(false)} perform={perform} onLeave={onLeave} onOpenShared={()=>setShared(true)}/>
  <SharedItems key={chat.id} uid={uid} id={chat.id} open={shared} onClose={()=>setShared(false)}/>
 </section>;
}
