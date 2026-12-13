import {Link} from 'react-router-dom';
import {stageTake} from '@/lib/studioHandoff';
import {canUploadMusic} from '@/lib/creatorAccess';
import {useState,useEffect,useRef} from 'react';
import {useAuth} from '@/lib/AuthContext';
import {usePlayer} from '@/context/PlayerContext';
import {sounds,suggest,creditsAt} from '@/lib/publicStudio';
import './public-studio.css';

export default function PublicStudio(){
  const {user}=useAuth();
  return user?.id?<Workbench key={user.id} owner={user.id} uploadAllowed={canUploadMusic(user)}/>:null;
}
function Workbench({owner,uploadAllowed}){
  const [title,setTitle]=useState('');
  const key='public-studio:v1:'+owner;
  function read(){
    const raw=localStorage.getItem(key);
    return raw?JSON.parse(raw):{start:Date.now(),spent:[],takes:[]};
  }
  const [library,setLibrary]=useState(()=>{try{return read();}catch{return null;}});
  const [prompt,setPrompt]=useState(''),[custom,setCustom]=useState(false);
  const [style,setStyle]=useState('After hours'),[bpm,setBpm]=useState(86),[bars,setBars]=useState(8);
  const [preview,setPreview]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const [now,setNow]=useState(Date.now);
  const worker=useRef(null),audio=useRef(null);
  const {pausePlayback,isPlaying}=usePlayer();
  useEffect(()=>{if(isPlaying)audio.current?.pause();},[isPlaying]);
  useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview.url);},[preview]);
  useEffect(()=>{
    function sync(){try{setLibrary(read());}catch{setError('Could not read drafts.');}}
    function changed(e){if(e.key===key)sync();}
    window.addEventListener('storage',changed);
    const timer=setInterval(()=>setNow(Date.now()),30000);
    return ()=>{worker.current?.terminate();clearInterval(timer);window.removeEventListener('storage',changed);};
  },[key]);
  if(!library)return <p role="alert">Enable browser storage to use Studio.</p>;
  const wallet=creditsAt(library.start,library.spent,now);
  const settings=custom?{style,bpm,bars}:{...suggest(prompt),bars:8};
  function save(next){
    localStorage.setItem(key,JSON.stringify(next));
    setLibrary(next);setNow(Date.now());
  }
  function render(take,create=false){
    if(worker.current)return;
    setBusy(true);setError('');
    function finish(){worker.current?.terminate();worker.current=null;setBusy(false);}
    function fail(){finish();setError('Could not finish this take. Check storage and try again. No credits used.');}
    try{
      const job=new Worker(new URL('../lib/studioRender.worker.js',import.meta.url),{type:'module'});
      worker.current=job;
      job.onerror=fail;
      job.onmessage=({data})=>{
        if(!data.buffer)return fail();
        try{
          const blob=new Blob([data.buffer],{type:'audio/wav'});
          const url=URL.createObjectURL(blob);
          try{
            if(create){
              const fresh=read(),time=Date.now(),balance=creditsAt(fresh.start,fresh.spent,time);
              if(!balance.free&&balance.credits<10)throw Error();
              save({...fresh,spent:[...fresh.spent,time],takes:[take,...fresh.takes]});
            }
          }catch{URL.revokeObjectURL(url);return fail();}
          setTitle('');setPreview({url,take,blob});finish();
        }catch{fail();}
      };
      job.postMessage(take);
    }catch{fail();}
  }
  return <main className="public-workbench">
    <header><div><small>PUBLIC / STUDIO</small><h1>Make music</h1></div>
    <div>{wallet.free?'1 free take · ':''}{wallet.credits}/20 credits<br/><small>{wallet.credits<20?'Next 10 at '+new Date(wallet.next).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):'Balance full'}</small></div></header>
    <div className="pw-grid"><section>
      <div className="pw-flow"><strong>{settings.style}</strong><span>{settings.bpm} BPM · {settings.bars} bars</span></div>
      <div className="pw-row">{['Simple','Custom'].map((label,i)=><button key={label} aria-pressed={custom===!!i} onClick={()=>setCustom(!!i)}>{label}</button>)}</div>
      <label>Describe your instrumental<textarea value={prompt} maxLength={400} placeholder="A warm groove for a summer night" onChange={e=>setPrompt(e.target.value)}/></label>
      <div className="pw-row">{['Midnight soul','Summer pop','Club pulse'].map(x=><button key={x} onClick={()=>setPrompt(x)}>{x}</button>)}</div>
      {custom&&<><div className="pw-row"><label>Sound<select value={style} onChange={e=>{setStyle(e.target.value);setBpm(sounds[e.target.value][0]);}}>{Object.keys(sounds).map(s=><option key={s}>{s}</option>)}</select></label>
      <label>Length<select value={bars} onChange={e=>setBars(Number(e.target.value))}>{[8,16].map(n=><option key={n} value={n}>{n} bars</option>)}</select></label></div>
      <label>Tempo · {bpm} BPM<input type="range" min="60" max="160" value={bpm} onChange={e=>setBpm(Number(e.target.value))}/></label></>}
      <button className="pw-create" disabled={busy||!prompt.trim()||(!wallet.free&&wallet.credits<10)} onClick={()=>render({...settings,prompt:prompt.trim(),variation:crypto.getRandomValues(new Uint32Array(1))[0],id:crypto.randomUUID()},true)}>{busy?'Rendering…':wallet.free?'Create free instrumental':'Create · 10 credits'}</button>
      <p>Local synthesizer · No vocals. Simple mode uses keywords for style. Drafts and beta credits stay in this browser. Refill every 12 hours.</p>
    </section><section><h2>My Studio</h2>
      {error&&<p role="alert">{error}</p>}
      {preview&&<article><strong>{preview.take.prompt}</strong><audio key={preview.url} controls ref={audio} src={preview.url} onPlay={()=>pausePlayback()}/><a href={preview.url} download={'Public-'+preview.take.id+'.wav'}>Download WAV</a>
        {uploadAllowed&&<><label>Release title<input maxLength={90} value={title} placeholder="Name your track" onChange={e=>setTitle(e.target.value)}/></label>
        {title.trim()&&<Link to="/upload" state={{studioId:preview.take.id}} onClick={()=>stageTake(owner,preview.take.id,preview.blob,title)}>Continue to upload</Link>}
        <p>Review permissions on the next screen. Your prompt stays private.</p></>}</article>}
      {!library.takes.length&&<p>Your first instrumental will appear here. You can replay and export saved takes for free.</p>}
      {library.takes.map(t=><article key={t.id}><strong>{t.prompt}</strong><p>{t.style} · {t.bpm} BPM · {t.bars} bars</p>
        <div className="pw-row"><button disabled={busy} onClick={()=>render(t)}>Open</button>
        <button onClick={()=>{setCustom(true);setPrompt(t.prompt);setBpm(t.bpm);setStyle(t.style);setBars(t.bars);}}>Reuse settings</button>
        <button disabled={busy} onClick={()=>{if(window.confirm('Delete this local take?')){try{const current=read();save({...current,takes:current.takes.filter(x=>x.id!==t.id)});if(preview?.take.id===t.id)setPreview(null);}catch{setError('Could not delete take.');}}}}>Delete</button></div></article>)}
    </section></div>
  </main>;
}
