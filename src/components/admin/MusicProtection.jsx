import {BrandMark} from '@/components/Logo';
import {useEffect,useState,useRef} from 'react';
import {base44} from '@/api/base44Client';

const labels={Track:'Tracks',Album:'Albums',Lyrics:'Lyrics',Playlist:'Playlists',PlaylistCollaboration:'Collaborations'};
async function request(body){
  const {data}=await base44.functions.invoke('deleteMyAccount',body);
  if(!data||data.error)throw Error('Request unavailable.');
  return data;
}
function probe(kind,url){
  return new Promise((resolve,reject)=>{
    const media=kind==='image'?new Image():document.createElement(kind);
    const timer=setTimeout(()=>finish(false),30000);
    function finish(ok){
      clearTimeout(timer);
      media.onerror=media.onload=media.oncanplay=null;
      media.removeAttribute('src');
      if(kind!=='image')media.load();
      if(ok)resolve(true);else reject(Error('Preview unavailable'));
    }
    media.onerror=()=>finish(false);
    if(kind==='image')media.onload=()=>finish(media.naturalWidth>0);
    else{
      media.muted=true;media.preload='auto';media.playsInline=true;
      media.oncanplay=()=>finish(media.readyState>=3);
    }
    media.src=url;
  });
}
async function inventory(body){
  const {data}=await base44.functions.invoke('deleteMyAccount',body);
  if(!data?.attached||!data?.protected)throw Error();
  return data;
}
export default function MusicProtection(){
  const stopped=useRef(false),running=useRef(false);
  const [progress,setProgress]=useState('');
  const [counts,setCounts]=useState(null),[busy,setBusy]=useState(false);
  const [error,setError]=useState(''),[revision,refresh]=useState(0);
  useEffect(()=>{
    let active=true;
    setError('');setCounts(null);
    inventory({action:'catalogStatus'}).then(data=>{if(active)setCounts(data);})
      .catch(()=>{if(active)setError('Could not verify the catalog. Keep the account active.');});
    return ()=>{active=false;stopped.current=true;};
  },[revision]);
  async function protect(event){
    event.preventDefault();
    if(running.current)return;
    const fields=new FormData(event.currentTarget);
    const consent={confirmation:fields.get('phrase'),rights:fields.has('rights')};
    stopped.current=false;running.current=true;setBusy(true);setError('');
    let item=null;
    try{
      const queue=counts.vault.queue;
      for(let i=0;i<queue.length;i++){
        item=queue[i];
        if(stopped.current)break;
        setProgress('Checking file '+(i+1)+' of '+queue.length+' · '+item.field.replaceAll('_',' '));
        const copy=await request({...consent,...item,action:'vaultPrepare'});
        if(stopped.current)break;
        await probe(copy.kind,copy.url);
        if(stopped.current)break;
        const result=await request({...consent,...item,action:'vaultCommit',receipt:copy.receipt,loaded:true});
        if(!result.ok)throw Error();
      }
      item=null;
      if(stopped.current){
        setCounts(await inventory({action:'catalogStatus'}));
        setProgress('Paused. Resume to check remaining files.');
      }else{
        setProgress('Checking catalog totals…');
        setCounts(await inventory({...consent,action:'preserveCatalog'}));
        setProgress('File checks complete. Original files were left in place.');
      }
    }catch(err){
      setProgress('');setCounts(null);
      setError((item?item.collection+' '+item.record+' · ':'')+(err?.response?.data?.error||'Copy or playback check interrupted.')+' Refresh and retry. Keep this profile active.');
    }finally{setBusy(false);running.current=false;}
  }
  return <section className="ownership-box mb-6">
    <h2><BrandMark/> Vault</h2>
    <p>Copy audio, uploaded videos and covers into app storage. Each copy must match the original and load here before its link changes. External videos remain linked.</p>
    <p>Keep this screen open. Large catalogs can take time and use storage and bandwidth. Files over 96 MiB and unsupported external sources require separate review.</p>
    <p role="status">{progress}</p>
    <p>Move uploads and collections permanently from this profile to <BrandMark/>’s catalog. Song links, artist credits, visibility and admin access stay unchanged.</p>
    <p>Moved tracks leave Your uploads. Check again after new uploads.</p>
    {error&&<p role="alert">{error}</p>}
    {!counts&&!error&&<p role="status">Checking catalog…</p>}
    {counts&&<><table className="w-full text-left"><thead><tr><th>Music</th><th>On profile</th><th>Protected</th></tr></thead><tbody>
      {Object.entries(labels).map(([name,label])=><tr key={name}><td>{label}</td><td>{counts.attached[name]}</td><td>{counts.protected[name]}</td></tr>)}
    </tbody></table>
    <p>{counts.vault.verified} files verified · {counts.vault.queue.length} remaining</p>
    {(counts.vault.queue.length>0||Object.values(counts.attached).some(Boolean))?<form onSubmit={protect}>
      <label><input style={{display:'inline',width:'auto'}} required type="checkbox" name="rights"/> I confirm <BrandMark/> can retain and manage this music under the applicable licenses.</label>
      <label>Type KEEP MUSIC<input name="phrase" required pattern="KEEP MUSIC" autoComplete="off"/></label>
      <button type="submit" disabled={busy}>{busy?'Verifying…':'Protect music'}</button>
      {busy&&<button type="button" onClick={()=>{stopped.current=true;setProgress('Pausing…');}}>Pause</button>}
    </form>:<p role="status">No catalog items remain attached. Confirm storage retention independently before closing the profile.</p>}</>}
    <button type="button" disabled={busy} onClick={()=>refresh(n=>n+1)}>Refresh counts</button>
  </section>;
}