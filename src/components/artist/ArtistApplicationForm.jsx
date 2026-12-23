import AutoRecover from "@/components/AutoRecover";
import {useEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,Loader2,Mic2} from 'lucide-react';
import {base44} from '@/api/base44Client';
import {BrandMark} from '@/components/Logo';
import {withReadTimeout} from '@/lib/readTimeout';
import {applicationError,normalizeMusicLink,readArtistApplication,submitArtistApplication,validateArtistApplication} from '@/lib/artistApplication';
import {readArtistDraft,saveArtistDraft,clearArtistDraft} from '@/lib/artistApplicationDraft';
import ArtistApplicationFields from './ArtistApplicationFields';
import ArtistApplicationStatus from './ArtistApplicationStatus';
export default function ArtistApplicationForm({user,onApproved}){
 const [draft,setDraft]=useState(()=>readArtistDraft(user.id)),[step,setStep]=useState(0),[errors,setErrors]=useState({}),[error,setError]=useState(''),[application,setApplication]=useState(null),[loading,setLoading]=useState(true),[loadFailed,setLoadFailed]=useState(false),[busy,setBusy]=useState(false),[draftWarning,setDraftWarning]=useState(false);
 const alive=useRef(true),lock=useRef(false),version=useRef(0);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;version.current++;};},[]);
 async function load(){const request=++version.current;setLoading(true);setLoadFailed(false);try{const row=await withReadTimeout(readArtistApplication(base44,user.id));if(alive.current&&request===version.current){setApplication(row);setError('');if(row?.status==='approved')onApproved?.();}}catch(e){if(alive.current&&request===version.current){setLoadFailed(true);setError(applicationError(e));}}finally{if(alive.current&&request===version.current)setLoading(false);}}
 useEffect(()=>{load();},[]);
 useEffect(()=>{setDraftWarning(!saveArtistDraft(user.id,draft));},[draft,user.id]);
 useEffect(()=>{if(application?.status!=='pending')return;const refresh=()=>{if(!document.hidden&&!lock.current)load();};window.addEventListener('focus',refresh);const timer=setInterval(refresh,30000);return()=>{window.removeEventListener('focus',refresh);clearInterval(timer);};},[application?.status]);
 const update=(field,value)=>{setDraft(old=>({...old,[field]:value,...(['bio','music_url'].includes(field)?{music_details_skipped:false}:{})}));setErrors(old=>({...old,[field]:''}));};
 function skipMusic(){if(busy||lock.current)return;setDraft(old=>({...old,music_details_skipped:true}));setErrors({});setError('');setStep(2);}
 function validate(final=false){const all=validateArtistApplication(draft),fields=final?Object.keys(all):step===0?['artist_name','genre']:['bio','music_url'];const next=Object.fromEntries(fields.filter(k=>all[k]).map(k=>[k,all[k]]));setErrors(next);if(Object.keys(next).length){const first=Object.keys(next)[0];if(final)setStep(first==='artist_name'||first==='genre'?0:first==='confirm'?2:1);requestAnimationFrame(()=>document.getElementById('artist-'+first)?.focus());return false;}return true;}
 async function submit(e){e.preventDefault();if(lock.current||loading||loadFailed)return;if(step<2){if(validate()){if(step===1&&!draft.music_details_skipped)setDraft(old=>({...old,music_url:normalizeMusicLink(old.music_url)}));setStep(v=>v+1);}return;}if(!validate(true))return;
  lock.current=true;setBusy(true);setError('');try{const saved=await submitArtistApplication(base44,user.id,draft,draft.submission_key);if(alive.current){setApplication(saved);clearArtistDraft(user.id);}}catch(e){if(alive.current){if(e.fields)setErrors(e.fields);setError(applicationError(e));}}finally{lock.current=false;if(alive.current)setBusy(false);}
 }
 return <main className="upload-redesign artist-application"><header className="upload-new-header"><div><span className="upload-kicker"><BrandMark/> FOR ARTISTS</span><h1>Your next chapter.</h1><p>Introduce your music. We’ll save your application for the review team.</p></div><Mic2 size={32}/></header>
  {loading&&!application?<p role="status"><Loader2 className="inline animate-spin mr-2" size={18}/>Checking application status…</p>:loadFailed&&!application?<section className="upload-publish-panel"><p>We couldn’t check your application status. Your draft is preserved.</p><AutoRecover scope="ArtistApplicationForm.jsx4134" run={load}/></section>:['pending','approved'].includes(application?.status)?<ArtistApplicationStatus application={application} onRefresh={load}/>:<form onSubmit={submit} noValidate aria-busy={busy}>
   <nav className="upload-step-nav" aria-label="Artist registration steps">{['Artist profile','Your music','Review'].map((title,i)=><button type="button" key={title} disabled={busy||i>step} aria-current={i===step?'step':undefined} onClick={()=>setStep(i)}><span>{i+1}</span>{title}</button>)}</nav>
   {application?.status==='rejected'&&<p className="artist-review-note" role="status">Your previous application wasn’t approved. {application.review_note||'Add more information about your music and apply again.'}</p>}
   <section className="upload-publish-panel"><ArtistApplicationFields {...{step,draft,update,errors,busy}}/></section>
   <footer className="upload-flow-footer"><button type="button" className="upload-back" disabled={busy||step===0} onClick={()=>setStep(v=>v-1)}><ArrowLeft size={16}/>Back</button><div className="artist-step-actions">{step===1&&<button type="button" className="upload-back" disabled={busy} onClick={skipMusic}>Skip for now</button>}<button type="submit" className="upload-primary" disabled={busy}>{busy?<><Loader2 size={16} className="animate-spin"/>Saving application…</>:step<2?<>Continue<ArrowRight size={16}/></>:'Submit application'}</button></div></footer>
  </form>}
  {error&&<p role="alert" className="upload-inline-error">{error}</p>}{draftWarning&&<p role="status" className="text-xs mt-3">Browser storage is unavailable. Keep this page open to retain your draft.</p>}
  <p className="upload-bottom-note">Applying does not immediately enable uploads. Artist access is granted after admin approval.</p>
 </main>;
}
