import {useEffect,useState} from 'react';
import {base44} from '@/api/base44Client';

const labels={Track:'Tracks',Album:'Albums',Lyrics:'Lyrics',Playlist:'Playlists',PlaylistCollaboration:'Collaborations'};
async function request(body){
  const {data}=await base44.functions.invoke('deleteMyAccount',body);
  if(!data?.attached||!data?.protected)throw Error();
  return data;
}
export default function MusicProtection(){
  const [counts,setCounts]=useState(null),[busy,setBusy]=useState(false);
  const [error,setError]=useState(''),[revision,refresh]=useState(0);
  useEffect(()=>{
    let active=true;
    setError('');setCounts(null);
    request({action:'catalogStatus'}).then(data=>{if(active)setCounts(data);})
      .catch(()=>{if(active)setError('Could not verify the catalog. Keep the account active.');});
    return ()=>{active=false;};
  },[revision]);
  async function protect(event){
    event.preventDefault();
    if(busy)return;
    const fields=new FormData(event.currentTarget);
    setBusy(true);setError('');
    try{
      setCounts(await request({action:'preserveCatalog',confirmation:fields.get('phrase'),rights:fields.has('rights')}));
    }catch{
      setCounts(null);setError('Protection could not be verified. Some items may have moved. Refresh and retry before closing the profile.');
    }finally{setBusy(false);}
  }
  return <section className="ownership-box mb-6">
    <h2>Keep music on PUBLIC</h2>
    <p>Move uploads and collections permanently from this profile to PUBLIC’s catalog. Song links, artist credits, visibility and admin access stay unchanged.</p>
    <p>Moved tracks leave Your uploads. Check again after new uploads. Download local Studio drafts separately.</p>
    {error&&<p role="alert">{error}</p>}
    {!counts&&!error&&<p role="status">Checking catalog…</p>}
    {counts&&<><table className="w-full text-left"><thead><tr><th>Music</th><th>On profile</th><th>Protected</th></tr></thead><tbody>
      {Object.entries(labels).map(([name,label])=><tr key={name}><td>{label}</td><td>{counts.attached[name]}</td><td>{counts.protected[name]}</td></tr>)}
    </tbody></table>
    {Object.values(counts.attached).some(Boolean)?<form onSubmit={protect}>
      <label><input style={{display:'inline',width:'auto'}} required type="checkbox" name="rights"/> I confirm PUBLIC can retain and manage this music under the applicable licenses.</label>
      <label>Type KEEP MUSIC<input name="phrase" required pattern="KEEP MUSIC" autoComplete="off"/></label>
      <button type="submit" disabled={busy}>{busy?'Verifying…':'Protect music'}</button>
    </form>:<p role="status">No catalog items remain attached to this profile. Your account is still active.</p>}</>}
    <button type="button" disabled={busy} onClick={()=>refresh(n=>n+1)}>Refresh counts</button>
  </section>;
}