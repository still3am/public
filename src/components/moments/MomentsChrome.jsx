import {displaySearch as normalize} from "@/lib/displaySearch";
import AutoRecover from "@/components/AutoRecover";
import {BrandMark} from '@/components/Logo';
import { useEffect, useRef, useState } from 'react';
import { Link2, Send, Share2, X, Search } from 'lucide-react';
import Avatar from '@/components/Avatar';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { copyText, shareOutsidePublic } from '@/lib/shareLink';
import { momentsApi, momentError } from '@/lib/momentsApi';
import './moments-chrome.css';

export default function MomentsChrome() {
  const [share, setShare] = useState(null);

  useEffect(() => {
    const root = document.querySelector('.moments-route');
    if (!root) return;
    // The feed owns follow state. Hide its already-followed control after each render.
    function hideFollowing() {
      root.querySelectorAll('.reel-follow').forEach((button) => {
        button.hidden = button.textContent.trim() === 'Following';
      });
    }
    const followObserver = new MutationObserver(hideFollowing);
    followObserver.observe(root, { subtree: true, childList: true, characterData: true });
    hideFollowing();
    function openShare(event) {
      event.preventDefault();
      setShare({ ...event.detail, trigger: document.activeElement });
    }
    window.addEventListener('public:share-moment', openShare);
    return () => {
      followObserver.disconnect();
      window.removeEventListener('public:share-moment', openShare);
    };
  }, []);

  return <>{share && <ShareMoment key={share.id} share={share} close={() => setShare(null)} />}</>;
}

function ShareMoment({ share, close }) {
  const filter=useRef(null);
  const [loadFailed,setLoadFailed]=useState(false);
  const [people, setPeople] = useState(null);
  const [query, setQuery] = useState('');
  const [sending, setSending] = useState('');
  const [sent, setSent] = useState(new Set());
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const busy = useRef(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let current = true;
    momentsApi('share_people', { id: share.id }).then((result) => {
      if (current) setPeople(result.people ?? []);
    }).catch((error) => {
      if (current) { setPeople([]); setLoadFailed(true); }
    });
    return () => { current = false; };
  }, [share.id, retry]);

  async function send(person) {
    if (busy.current || sent.has(person.user_id)) return;
    busy.current = true;
    setSending(person.user_id);
    setError('');
    setNotice('');
    try {
      const result = await momentsApi('share', { id: share.id, recipient_id: person.user_id });
      if (!result.success) throw Error('Delivery was not confirmed.');
      setSent((items) => new Set(items).add(person.user_id));
      setNotice('Sent to ' + person.display_name + '.');
    } catch (error) { setError(momentError(error)); }
    finally { busy.current = false; setSending(''); }
  }

  async function external(copy) {
    setError('');setNotice('');
    try {
      if (copy) { await copyText(share.data.url); setNotice('Moment link copied.'); }
      else if (await shareOutsidePublic(share.data) === 'copied') setNotice('Moment link copied.');
    } catch { setError('Couldn’t share the link. Try again.'); }
  }

  const term=normalize(query).replace(/^@/,'');
  const matching=people?.filter(person=>!term||[person.display_name,person.username].some(value=>normalize(value).includes(term)));
  return <Dialog open onOpenChange={(open) => { if (!open) close(); }}>
    <DialogContent className="moment-share-dialog" onEscapeKeyDown={event=>{if(query){event.preventDefault();setQuery("");filter.current?.focus();}}} onOpenAutoFocus={(event) => { event.preventDefault(); document.getElementById('moment-share-title')?.focus(); }} onCloseAutoFocus={(event) => {
      event.preventDefault();
      if (share.trigger?.isConnected) share.trigger.focus({ preventScroll: true });
    }}>
      <DialogHeader>
        <DialogTitle id="moment-share-title" tabIndex={-1}>Share Moment</DialogTitle>
        <DialogDescription>Send in <BrandMark/> or share a link.</DialogDescription>
      </DialogHeader>
      <div className="moment-share-options">
        <button type="button" onClick={() => external(true)}><Link2 size={18} />Copy link</button>
        <button type="button" onClick={() => external(false)}><Share2 size={18} />Share link</button>
      </div>
      <div className="moment-share-people">
        <strong>Send in <BrandMark/></strong>
        {!people && !loadFailed && <p role="status">Finding people…</p>}
        {people?.length > 0 && <div className="moment-person-search">
          <Search size={17} aria-hidden="true"/>
          <input ref={filter} aria-label="Find people" placeholder="Name or @username" autoComplete="off" value={query} onChange={event=>setQuery(event.target.value)}/>
          {query&&<button type="button" aria-label="Clear people search" onClick={()=>{setQuery("");filter.current?.focus();}}><X size={16}/></button>}
        </div>}
        {loadFailed&&<div className="moment-share-failure" role="status">Couldn’t load people.
          <AutoRecover scope="MomentsChrome.jsx5108" run={()=>{setLoadFailed(false);setPeople(null);setRetry(n=>n+1);}}/>
        </div>}
        {people && !people.length && !loadFailed && <p>No one else can receive this Moment yet.</p>}
        {people?.length > 0 && !matching.length && <p>No people match your search.</p>}
        <div className="moment-share-results">{matching?.map((person) => <div className="moment-share-person" key={person.user_id}>
          <Avatar user={person} size={34} />
          <span>{person.display_name}{person.username && <small>@{person.username}</small>}</span>
          <button type="button" disabled={!!sending || sent.has(person.user_id)} onClick={() => send(person)} aria-label={(sent.has(person.user_id)?'Sent to ':'Send Moment to ') + (person.display_name||person.username)} data-sent={sent.has(person.user_id)||undefined}><Send size={14} />{sent.has(person.user_id) ? 'Sent' : sending === person.user_id ? 'Sending…' : 'Send'}</button>
        </div>)}</div>
      </div>
      {notice && <p role="status">{notice}</p>}
      {error && <div role="alert">{error}</div>}
    </DialogContent>
  </Dialog>;
}
