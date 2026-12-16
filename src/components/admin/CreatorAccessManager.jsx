import {useEffect,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {base44} from '@/api/base44Client';
import {readAdminRows} from '@/lib/adminData';
import {adminDatabase} from '@/api/base44Client';
import {reviewArtistApplication} from '@/lib/reviewArtistApplication';
export default function CreatorAccessManager(){
 const [rows,setRows]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[busy,setBusy]=useState(''),[notes,setNotes]=useState({});const lock=useRef(false),version=useRef(0);
 async function load(){const request=++version.current;setLoading(true);setError('');try{const result=await readAdminRows(adminDatabase,'ArtistApplication',{status:'pending'});if(request===version.current)setRows(result);}catch{if(request===version.current)setError('Applications could not load.');}finally{if(request===version.current)setLoading(false);}}
 useEffect(()=>{load();return()=>{version.current++;};},[]);
 async function review(row,approved){
 if(lock.current)return;lock.current=true;version.current++;setLoading(false);setBusy(row.id);setError('');
 try{await reviewArtistApplication(base44,row,approved,notes[row.id]||'');setRows(old=>old.filter(a=>a.id!==row.id));}
 catch(e){setError(e.message||'Review could not be saved.');}finally{lock.current=false;setBusy('');}
 }
 return <section className="border rounded-2xl p-4 mb-6"><div className="flex justify-between gap-3"><div><h3 className="font-semibold">Artist applications</h3><p className="text-xs text-muted-foreground mt-1">Approve registration to grant uploads and the artist check.</p></div><button type="button" className="text-xs underline" onClick={load} disabled={!!busy}>Refresh</button></div>{error&&<p role="alert" className="text-sm mt-3">{error}</p>}{loading?<p className="text-xs mt-4">Loading applications…</p>:!rows.length?<p className="text-xs text-muted-foreground mt-4">No pending applications.</p>:rows.map(row=><article key={row.id} className="border-t mt-4 pt-4"><Link to={'/profile/'+row.user_id} className="font-semibold underline">{row.artist_name}</Link><p className="text-xs text-muted-foreground mt-1">{row.genre}</p><p className="text-sm mt-3 whitespace-pre-wrap break-words">{row.bio||"No introduction provided."}</p>{row.music_details_skipped&&<p className="text-xs text-muted-foreground mt-2">Applicant skipped the optional music details.</p>}<a className="text-xs break-all mt-3 block underline" href={/^https:\/\//i.test(row.music_url)?row.music_url:undefined} target="_blank" rel="noopener noreferrer">{row.music_url}</a><label className="block text-xs mt-3">Review note (optional)<textarea className="w-full block border rounded-xl bg-transparent p-3 mt-2" maxLength={1000} disabled={!!busy} value={notes[row.id]||''} onChange={e=>setNotes(old=>({...old,[row.id]:e.target.value}))}/></label><div className="flex gap-3 mt-4"><button className="playlist-action" disabled={!!busy} onClick={()=>review(row,true)}>{busy===row.id?'Saving…':'Approve artist'}</button><button className="playlist-action" disabled={!!busy} onClick={()=>review(row,false)}>Decline</button></div></article>)}</section>;
}
