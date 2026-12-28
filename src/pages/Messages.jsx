import {useCallback,useEffect,useRef,useState} from 'react';
import {useSearchParams} from 'react-router-dom';
import {base44} from '@/api/base44Client';
import {useAuth} from '@/lib/AuthContext';
import {useSafety} from '@/context/SafetyContext';
import {messagesApi,messageError,messagesChanged,isMessageId} from '@/lib/messagesApi';
import {readMessageDrafts,writeMessageDrafts} from '@/components/messages/messageDrafts';
import {messageTimestamp} from '@/lib/messageTime';
import {mergeEarlierMessages,mergeLatestMessages} from '@/components/messages/messageHistory';
import MessagesInbox from '@/components/messages/MessagesInbox';
import MessagesThread from '@/components/messages/MessagesThread';
import NewMessageDialog from '@/components/messages/NewMessageDialog';
import {MessagePrivacyDialog} from '@/components/messages/MessageSettings';
import './public-messages.css';
import './messages-classic.css';

const SHARE_KINDS=['track','album','playlist','moment'];
const draftStorage=()=>{try{return sessionStorage;}catch{return null;}};
const mergeInbox=(current,next)=>[...new Map([...current,...next].map(c=>[c.id,c])).values()].sort((a,b)=>Number(b.pinned)-Number(a.pinned)||messageTimestamp(b.last_message_at)-messageTimestamp(a.last_message_at));
export default function Messages(){
 const {user}=useAuth();
 if(!user?.id)return null;
 return <AccountMessages key={user.id} uid={user.id}/>;
}
function AccountMessages({uid}){
 const [params,setParams]=useSearchParams(),selected=isMessageId(params.get('chat'))?params.get('chat'):null;
 const viewportSurface=useRef(null);
 useEffect(()=>{
  const el=viewportSurface.current;if(!el)return;
  const viewport=window.visualViewport;
  const sync=()=>{const h=viewport?.height??window.innerHeight;el.style.setProperty('--pm-viewport-height',Math.round(h)+'px');el.style.setProperty('--pm-viewport-top',Math.round(viewport?.offsetTop??0)+'px');el.dataset.compact=String(h<420);};
  sync();viewport?.addEventListener('resize',sync);viewport?.addEventListener('scroll',sync);window.addEventListener('resize',sync);
  return()=>{viewport?.removeEventListener('resize',sync);viewport?.removeEventListener('scroll',sync);window.removeEventListener('resize',sync);};
 },[]);
 const [conversations,setConversations]=useState([]),[count,setCount]=useState(0),[more,setMore]=useState(null),[inboxLoading,setInboxLoading]=useState(true),[inboxError,setInboxError]=useState('');
 const [tab,setTab]=useState('all'),[query,setQuery]=useState(''),[newOpen,setNewOpen]=useState(false),[privacyOpen,setPrivacyOpen]=useState(false);
 const [thread,setThread]=useState(null),[threadLoading,setThreadLoading]=useState(false),[threadError,setThreadError]=useState(''),[olderBusy,setOlderBusy]=useState(false);
 const [text,setText]=useState(''),[share,setShare]=useState(null),[reply,setReply]=useState(null),[editing,setEditing]=useState(null),[file,setFile]=useState(null),[composerError,setComposerError]=useState(''),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const {reload:reloadSafety}=useSafety(),alive=useRef(true),selectedRef=useRef(selected),threadRef=useRef(null),inboxSeq=useRef(0),inboxFlight=useRef(false),threadSeq=useRef(0),threadFlight=useRef(null),olderFlight=useRef(false),sendLock=useRef(false),marked=useRef(''),typingAt=useRef(0),typingId=useRef(null),typingTimer=useRef(null),loadedDrafts=useRef(readMessageDrafts(draftStorage(),uid)),pendingKeys=useRef(new Map()),uploaded=useRef(null),startGuard=useRef(''),shareGuard=useRef('');
 selectedRef.current=selected;threadRef.current=thread;
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;inboxSeq.current++;threadSeq.current++;clearTimeout(typingTimer.current);};},[]);
 const notify=useCallback(value=>{if(alive.current)setNotice(value);},[]);
 useEffect(()=>{if(!notice)return;const timer=setTimeout(()=>setNotice(''),5200);return()=>clearTimeout(timer);},[notice]);
 const refreshInbox=useCallback(async(force=false,offset=0)=>{
  if(inboxFlight.current&&!force)return;
  inboxFlight.current=true;const v=++inboxSeq.current;
  try{const r=await messagesApi('inbox',offset?{offset}:{},uid);
   if(!alive.current||v!==inboxSeq.current)return;
   setConversations(old=>offset?mergeInbox(old,r.conversations||[]):r.conversations||[]);
   setCount(Number(r.count)||0);setMore(r.nextOffset??null);setInboxError('');
  }catch(e){if(alive.current&&v===inboxSeq.current)setInboxError(messageError(e));}
  finally{if(v===inboxSeq.current){inboxFlight.current=false;if(alive.current)setInboxLoading(false);}}
 },[uid]);
 const refreshThread=useCallback(async(id=selectedRef.current,force=false)=>{
  if(!id||threadFlight.current===id&&!force)return;
  threadFlight.current=id;const v=++threadSeq.current;
  if(threadRef.current?.chat?.id!==id)setThreadLoading(true);
  try{const r=await messagesApi('read',{id},uid);
   if(!alive.current||v!==threadSeq.current||selectedRef.current!==id)return;
   if(r.chat?.id!==id)throw Error('Conversation unavailable.');
   const latest=r.messages||[];
   setThread(old=>({chat:r.chat,messages:old?.chat?.id===id?mergeLatestMessages(old,latest):latest,latestIds:latest.map(m=>m.id),nextCursor:old?.chat?.id===id&&old?.loadedEarlier?old.nextCursor:r.nextCursor||null,loadedEarlier:old?.chat?.id===id&&old.loadedEarlier===true,typing:r.typing||[]}));
   setThreadError('');
  }catch(e){
   if(alive.current&&v===threadSeq.current&&selectedRef.current===id){const status=Number(e?.status??e?.response?.status??e?.statusCode);if([401,403,404].includes(status))setThread(null);setThreadError(messageError(e));}
  }finally{if(v===threadSeq.current){threadFlight.current=null;if(alive.current)setThreadLoading(false);}}
 },[uid]);
 useEffect(()=>{
  void refreshInbox();let timer=null,typingRefresh=null;
  const refresh=()=>{clearTimeout(timer);timer=setTimeout(()=>{if(document.visibilityState==='hidden')return;void refreshInbox();void refreshThread();},330);};
  const typing=()=>{clearTimeout(typingRefresh);typingRefresh=setTimeout(()=>{if(document.visibilityState!=='hidden')void refreshThread();},300);};
  const unsubs=[];
  const listen=(name,fn)=>{try{const off=base44.entities[name].subscribe(fn);if(typeof off==='function')unsubs.push(off);}catch{}};
  listen('Conversation',refresh);listen('Message',refresh);listen('MessageTyping',typing);
  const onChange=e=>{if(!e.detail?.uid||e.detail.uid===uid)refresh();};
  window.addEventListener('public:messages-change',onChange);document.addEventListener('visibilitychange',refresh);window.addEventListener('online',refresh);
  const inboxTimer=setInterval(()=>{if(document.visibilityState!=='hidden')void refreshInbox();},26000);
  const threadTimer=setInterval(()=>{if(document.visibilityState!=='hidden')void refreshThread();},10000);
  return()=>{clearTimeout(timer);clearTimeout(typingRefresh);clearInterval(inboxTimer);clearInterval(threadTimer);unsubs.forEach(fn=>fn());window.removeEventListener('public:messages-change',onChange);document.removeEventListener('visibilitychange',refresh);window.removeEventListener('online',refresh);};
 },[uid,refreshInbox,refreshThread]);
 const writeDraft=useCallback((id,value)=>{if(!id)return;if(value)loadedDrafts.current.set(id,value);else loadedDrafts.current.delete(id);writeMessageDrafts(draftStorage(),uid,loadedDrafts.current);},[uid]);
 const stopTyping=useCallback(()=>{
  clearTimeout(typingTimer.current);const id=typingId.current;typingId.current=null;typingAt.current=0;if(id)void messagesApi('typing',{id,typing:false},uid).catch(()=>{});
 },[uid]);
 useEffect(()=>{
  stopTyping();marked.current='';setThread(null);setThreadError('');setComposerError('');setText(selected?loadedDrafts.current.get(selected)||'':'');setReply(null);setEditing(null);setFile(null);uploaded.current=null;
  threadSeq.current++;threadFlight.current=null;if(selected)void refreshThread(selected,true);
  return()=>{threadSeq.current++;threadFlight.current=null;};
 },[selected,refreshThread,stopTyping]);
 const pickChat=useCallback((id)=>{
  if(!isMessageId(id))return;setParams(old=>{const next=new URLSearchParams(old);next.delete('with');next.set('chat',id);return next;});setNewOpen(false);
 },[setParams]);
 useEffect(()=>{
  const target=params.get('with');
  if(!target){startGuard.current='';return;}if(!isMessageId(target)||target===uid||startGuard.current===target)return;
  startGuard.current=target;let current=true;setThreadLoading(true);
  messagesApi('start',{recipientId:target},uid).then(r=>{if(current&&r.id){pickChat(r.id);void refreshInbox(true);}}).catch(e=>{if(current){setInboxError(messageError(e));setParams({}, {replace:true});}}).finally(()=>{if(current)setThreadLoading(false);});
  return()=>{current=false;};
 },[params.get('with'),uid,pickChat,refreshInbox,setParams]);
 useEffect(()=>{
  const kind=params.get('shareKind'),ref=params.get('shareRef'),key=params.get('albumKey');
  if(!SHARE_KINDS.includes(kind)||!isMessageId(ref))return;
  const token=[kind,ref,key].join('|');if(shareGuard.current===token)return;shareGuard.current=token;
  let current=true;
  messagesApi('share_preview',{share:{kind,ref,...(key?{key}:{})}},uid).then(r=>{if(current)setShare(r.share);}).catch(e=>{if(current)notify(messageError(e));});
  return()=>{current=false;};
 },[params.get('shareKind'),params.get('shareRef'),params.get('albumKey'),uid,notify]);
 useEffect(()=>{
  if(!selected||thread?.chat?.id!==selected||thread.chat.dm_status!=='accepted'||thread.chat.invited||document.visibilityState==='hidden')return;
  const ids=thread.messages.filter(m=>m.sender_id!==uid&&(thread.chat.is_group||!m.read)).slice(-100).map(m=>m.id);
  if(!ids.length)return;const key=selected+':'+ids.join(',');if(marked.current===key)return;marked.current=key;
  messagesApi('mark_read',{id:selected,messageIds:ids},uid).then(()=>{if(alive.current&&selectedRef.current===selected){messagesChanged(uid);void refreshInbox();}}).catch(()=>{if(marked.current===key)marked.current='';});
 },[thread,selected,uid,refreshInbox]);
 const loadOlder=async()=>{
  const current=threadRef.current,id=selectedRef.current,cursor=current?.nextCursor;
  if(!id||!cursor||olderFlight.current)return;
  olderFlight.current=true;setOlderBusy(true);
  try{const r=await messagesApi('history',{id,cursor},uid);if(alive.current&&selectedRef.current===id){setThread(old=>old?.chat?.id===id?{...old,messages:mergeEarlierMessages(old.messages,r.messages||[]),loadedEarlier:true,nextCursor:r.nextCursor||null}:old);setThreadError('');}}
  catch(e){if(alive.current&&selectedRef.current===id)setThreadError(messageError(e));throw e;}
  finally{olderFlight.current=false;if(alive.current)setOlderBusy(false);}
 };
 const onText=value=>{setText(value);setComposerError('');if(!editing)writeDraft(selected,value);};
 const onTyping=value=>{
  if(!selected||thread?.chat?.dm_status!=='accepted'||thread.chat.invited)return;
  if(!value.trim()){stopTyping();return;}
  if(!typingId.current||Date.now()-typingAt.current>3500){typingId.current=selected;typingAt.current=Date.now();void messagesApi('typing',{id:selected,typing:true},uid).catch(()=>{});}
  clearTimeout(typingTimer.current);typingTimer.current=setTimeout(stopTyping,4500);
 };
 const leave=()=>{stopTyping();setParams({});setThread(null);void refreshInbox(true);};
 const perform=async(action,data={})=>{
  const id=selectedRef.current;
  if(!id)throw Error('Choose a conversation.');
  const r=await messagesApi(action,{id,...data},uid);
  if(action==='block'){await reloadSafety().catch(()=>{});messagesChanged(uid);void refreshInbox(true);}
  else{if((action==='respond'||action==='group_respond')&&data.accept)setTab('all');messagesChanged(uid);await Promise.all([refreshInbox(true),refreshThread(id,true)]);}
  return r;
 };
 const clearShare=()=>{setShare(null);shareGuard.current='';if(params.get('shareKind')){const next=new URLSearchParams(params);['shareKind','shareRef','albumKey'].forEach(k=>next.delete(k));setParams(next,{replace:true});}};
 const onEdit=m=>{setEditing(m);setReply(null);setText(m.text||'');setComposerError('');};
 const cancelEdit=()=>{setEditing(null);setText(loadedDrafts.current.get(selected)||'');setComposerError('');};
 const send=async()=>{
  if(sendLock.current||!selected||thread?.chat?.id!==selected)return;
  const id=selected,body=text.trim(),oldEdit=editing,oldShare=share,oldReply=reply,oldFile=file;
  if(!body&&!oldShare&&!oldFile&&!oldEdit)return;
  sendLock.current=true;setBusy(true);setComposerError('');stopTyping();
  try{
   if(oldEdit){
    await messagesApi('edit',{id,messageId:oldEdit.id,text:body},uid);
    if(alive.current&&selectedRef.current===id){setEditing(null);setText(loadedDrafts.current.get(id)||'');}
   }else{
    let media=null;
    if(oldFile){
     if(uploaded.current?.file!==oldFile.file){
      const result=await base44.integrations.Core.UploadPrivateFile({file:oldFile.file});
      if(!result?.file_uri)throw Error('Private upload was not confirmed.');
      uploaded.current={file:oldFile.file,uri:result.file_uri};
     }
     media={type:oldFile.type,uri:uploaded.current.uri};
    }
    if(!alive.current||selectedRef.current!==id)throw Error('Conversation changed. Return to send your draft.');
    const attachment=oldShare?{kind:oldShare.kind,ref:oldShare.ref,...(oldShare.key?{key:oldShare.key}:{})}:null;
    const signature=JSON.stringify([body,attachment,oldReply?.id||'',media]);
    const key='public:message-send:'+uid+':'+id;
    let request=pendingKeys.current.get(id);
    if(!request&&!media)try{request=JSON.parse(sessionStorage.getItem(key)||'null');}catch{}
    if(request?.signature!==signature||!request.id){request={signature,id:crypto.randomUUID()};pendingKeys.current.set(id,request);if(!media)try{sessionStorage.setItem(key,JSON.stringify(request));}catch{}}
    const r=await messagesApi('send',{id,text:body,requestId:request.id,...(attachment?{share:attachment}:{}),...(oldReply?{replyId:oldReply.id}:{}),...(media?{media}:{})},uid);
    if(!r.ok||!r.messageId)throw Error('Message delivery was not confirmed.');
    writeDraft(id,'');pendingKeys.current.delete(id);try{sessionStorage.removeItem(key);}catch{}
    if(alive.current&&selectedRef.current===id){setText('');setReply(null);clearShare();setFile(null);uploaded.current=null;}
   }
   messagesChanged(uid);await Promise.all([refreshThread(id,true),refreshInbox(true)]);
  }catch(e){if(alive.current&&selectedRef.current===id)setComposerError(messageError(e));}
  finally{sendLock.current=false;if(alive.current)setBusy(false);}
 };
 const handleNew=id=>{pickChat(id);void refreshInbox(true);};
 const currentThread=thread?.chat?.id===selected?thread:null;
 return <div ref={viewportSurface} className="public-messages-page rr-block" data-private="true" data-thread={!!selected}>
   <div className="public-messages-shell">
    <MessagesInbox uid={uid} conversations={conversations} selected={selected} tab={tab} setTab={setTab} query={query} onQuery={setQuery} onOpen={pickChat} onNew={()=>setNewOpen(true)} onSettings={()=>setPrivacyOpen(true)} loading={inboxLoading} error={inboxError} more={more!=null} onMore={()=>refreshInbox(true,more)} count={count} share={share} onClearShare={clearShare}/>
    <MessagesThread uid={uid} selected={selected} thread={currentThread} loading={threadLoading} error={threadError} onBack={leave} onNew={()=>setNewOpen(true)} onLoadOlder={loadOlder} olderBusy={olderBusy} perform={perform} onLeave={leave} onNotice={notify}
     composer={{text,onText,share,onShare:setShare,reply,onReply:setReply,editing,onEdit,onCancelEdit:cancelEdit,file,onFile:value=>{uploaded.current=null;setFile(value);},onSend:send,busy,error:composerError,onTyping,onFileError:setComposerError}}/>
   </div>{notice&&<div role="status" className="pm-message-toast">{notice}</div>}
   <NewMessageDialog uid={uid} open={newOpen} onClose={()=>setNewOpen(false)} onChoose={handleNew} onGroup={handleNew}/>
   <MessagePrivacyDialog uid={uid} open={privacyOpen} onClose={()=>setPrivacyOpen(false)}/>
 </div>;
}
