import {Search,Plus,Settings2,MessageCircle,Pin,BellOff,Users,ChevronRight,X,Bookmark} from 'lucide-react';
import Avatar from '@/components/Avatar';
import {messageDate} from '@/lib/messageTime';

const titleOf=c=>c.is_group?c.group_name||'Group':c.peer?.display_name||'PUBLIC listener';
function shortTime(value){const d=messageDate(value);if(!Number.isFinite(d.getTime()))return '';const today=new Date();if(d.toDateString()===today.toDateString())return d.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});return d.toLocaleDateString([],{month:'short',day:'numeric'});}
export function ThreadAvatar({chat,size=46}){
 if(chat.is_self)return <span className="pm-saved-message-icon" style={{width:size,height:size}}><Bookmark size={Math.round(size*.48)}/></span>;
 if(!chat.is_group)return <Avatar user={chat.peer||{display_name:'Listener'}} size={size}/>;
 const listed=(chat.members||[]).slice(0,2);
 return <span className="pm-group-avatar" style={{width:size,height:size}} aria-hidden="true">{listed.length>=2?<><Avatar user={listed[0]} size={Math.round(size*.66)} showBadge={false}/><Avatar user={listed[1]} size={Math.round(size*.66)} showBadge={false}/></>:<Users size={Math.round(size*.55)}/>}</span>;
}
export default function MessagesInbox({conversations,selected,tab,setTab,query,onQuery,onOpen,onNew,onSettings,loading,error,more,onMore,count,uid,share,onClearShare}){
 const term=query.trim().toLowerCase().replace(/^@/,'');
 const request=c=>c.invited||!c.is_group&&c.dm_status==='pending'&&c.dm_requester!==uid;
 const requests=conversations.filter(c=>request(c)&&!c.archived).length;
 const filtered=conversations.filter(c=>{
  if(tab==='requests'&&(!request(c)||c.archived))return false;
  if(tab==='archived'&&!c.archived)return false;
  if(tab==='all'&&(c.archived||request(c)))return false;
  return !term||[titleOf(c),c.peer?.username,c.last_message_text].some(v=>String(v||'').toLowerCase().includes(term));
 });
 return <aside className="pm-message-inbox" aria-label="Conversations">
  <header className="pm-inbox-heading"><div><span className="pm-message-kicker">PUBLIC. / Connect</span><h1>Messages {count>0&&<sup>{count>99?'99+':count}</sup>}</h1><p>Music brings people together.</p></div><div className="pm-inbox-header-actions"><button className="pm-message-icon" onClick={onSettings} title="Message privacy" aria-label="Message privacy settings"><Settings2 size={21}/></button><button className="pm-new-message" onClick={onNew} aria-label="New message" title="New message"><Plus size={23}/></button></div></header>
  {share&&<div className="pm-share-pending"><span><strong>Sharing {share.kind}</strong><small>{share.title||'Choose a conversation'}</small></span><button className="pm-message-icon small" onClick={onClearShare} aria-label="Cancel sharing"><X size={17}/></button></div>}
  <label className="pm-message-search pm-inbox-search"><Search size={18}/><input aria-label="Search conversations" placeholder="Find a conversation" value={query} onChange={e=>onQuery(e.target.value)}/>{query&&<button type="button" className="pm-message-icon small" aria-label="Clear conversations search" onClick={()=>onQuery('')}><X size={16}/></button>}</label>
  <div className="pm-inbox-tabs" role="group" aria-label="Conversation filters">{[['all','Chats'],['requests','Requests'],['archived','Archived']].map(([id,label])=><button type="button" key={id} data-active={tab===id} onClick={()=>setTab(id)}>{label}{id==='requests'&&requests>0&&<small>{requests}</small>}</button>)}</div>
  {error&&<p role="status" className="pm-message-error pm-inbox-state">{error}</p>}
  <div className="pm-inbox-list" aria-busy={loading}>
   {loading&&!conversations.length?<div className="pm-inbox-skeleton" aria-label="Loading conversations" role="status">{[0,1,2,3].map(n=><div key={n}><span/><i/></div>)}</div>:filtered.length?filtered.map(c=><button key={c.id} className="pm-conversation-row" type="button" data-active={selected===c.id} onClick={()=>onOpen(c.id)} aria-current={selected===c.id?'true':undefined}>
     <ThreadAvatar chat={c}/><span className="pm-conversation-text"><strong>{titleOf(c)}{c.pinned&&<Pin size={12}/>} {c.muted&&<BellOff size={12}/>}</strong><small>{c.invited?'Group invitation':c.dm_status==='pending'?'Message request':c.dm_status==='declined'?'Request declined':c.last_message_text||'Say hello'}</small></span><span className="pm-conversation-meta"><time>{shortTime(c.last_message_at)}</time>{c.unread&&<i aria-label="Unread"/>}</span><ChevronRight size={16} className="pm-inbox-chevron"/>
    </button>):<div className="pm-inbox-empty"><span><MessageCircle size={29}/></span><h2>{term?'No conversations found':tab==='requests'?'No message requests':tab==='archived'?'No archived chats':'Start a conversation'}</h2><p>{term?'Try a different search.':tab==='all'?'Send a thought, share a song, or find someone with your taste.':tab==='requests'?'New requests and invitations appear here.':'Archived conversations stay accessible here.'}</p>{tab==='all'&&!term&&<button className="pm-message-primary" onClick={onNew}>New message</button>}</div>}
   {more&&<button className="pm-message-text-button" onClick={onMore}>Load older conversations</button>}
  </div>
  <footer className="pm-inbox-footer">Private conversations · Your music, your people.</footer>
 </aside>;
}
