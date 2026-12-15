import {BrandMark} from '@/components/Logo';
import MusicProtection from '@/components/admin/MusicProtection';
import {useEffect,useState} from 'react';
import {base44} from '@/api/base44Client';
import {useAuth} from '@/lib/AuthContext';
import './ownership.css';

export default function Ownership(){
  const {user}=useAuth();
  return user?.id?<Transfer key={user.id} official={user.id==='6a5676aa61ea8a51237aa4ef'}/>:null;
}
async function call(body){
  const response=await base44.functions.invoke('platformTransfer',body);
  if(!response?.data||response.data.error)throw Error();
  return response.data;
}
function Transfer({official}){
  const [refresh,setRefresh]=useState(0);
  const [state,setState]=useState(null),[review,setReview]=useState(null);
  const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
  useEffect(()=>{
    let active=true;
    call({action:'status'}).then(data=>{if(active)setState(data);}).catch(()=>{if(active)setMessage('No accessible transfer. Only the owner and invited account can review it.');});
    return ()=>{active=false;};
  },[refresh]);
  const p=state?.pending;
  const step=!p?'initiate':p.phase==='offered'&&!state.mine?'accept':p.phase==='accepted'&&state.mine&&state.live&&state.serverTime>=p.ready?'finalize':null;
  async function submit(e){
    e.preventDefault();
    if(busy)return;
    const form=Object.fromEntries(new FormData(e.currentTarget));
    const cancel=form.cancel==='CANCEL';
    setBusy(true);setMessage('');
    try{
      const base={revision:state.revision};
      if(!cancel&&!review){
        setReview(await call({...base,prepare:true,step,to:form.to,caseId:form.caseId}));
      }else{
        const result=await call(cancel?{...base,action:'cancel',confirm:'CANCEL'}:
          {...base,action:step,to:review.to,caseId:review.caseId,issued:review.issued,
           confirm:form.confirm,consent:form.consent==='on',proof:form.proof,clearance:form.clearance});
        if(!result.ok)throw Error();
        setReview(null);setState(null);
        setMessage(cancel?'Request closed.':step==='finalize'?'Transfer completed. Refresh your account session.':step==='accept'?'Accepted. The review period has started.':'Request created. Ask the recipient to open /ownership in their own account.');
      }
    }catch(err){setMessage(err?.response?.data?.error||'Unable to confirm this action. Check status before retrying.');}
    finally{setBusy(false);}
  }
  return <main className="ownership-page"><h1>{official?'Music protection':'Platform ownership'}</h1>
    {official&&<MusicProtection/>}
    <section className="ownership-box">
      <h2>Platform ownership</h2><p>Transfer <BrandMark/> administration and catalog management. The outgoing owner loses admin access. Recording rights, contracts, billing and Base44 workspace access require separate review.</p>
      <p role="status">{message||(!state?'Checking access…':!state.configured?'Transfers are locked until the owner record and verification services are configured.':'')}</p>
      {state?.configured&&<>
        {!state.live&&<p>Final transfers are disabled.</p>}
        <p>Owner · {state.owner}</p>
        {p&&<><h2>Request {p.phase}</h2><p>Recipient · {p.to}<br/>Review reference · {p.caseId}<br/>Expires {new Date(p.expires).toLocaleString()}</p>
          {p.ready&&<p>Earliest handoff · {new Date(p.ready).toLocaleString()}</p>}
          {p.phase==='applying'&&<p>Locked for role verification. Contact the operator before any further action.</p>}
        </>}
        {step&&(!p||p.expires>state.serverTime)&&<form key={review?'review':'setup'} onSubmit={submit}>
          {!review?<>{!p&&<><label>Recipient account ID<input required name="to" maxLength={100}/></label><label>Legal review reference<input name="caseId" required maxLength={100}/></label></>}
          <button type="submit" disabled={busy}>Review {step==='initiate'?'recipient':step==='accept'?'invitation':'handoff'}</button></>:<>
          <h2>{review.name} · {review.to}</h2><p>Give this challenge to the identity verifier{step==='finalize'?' and independent rights reviewer':''}. Valid for ten minutes.</p>
          <textarea readOnly aria-label="Verification challenge" value={review.challenge}/>
          <label>Identity signature<input required name="proof" autoComplete="off"/></label>
          {step==='finalize'&&<label>Rights clearance signature<input required name="clearance" autoComplete="off"/></label>}
          <label><input style={{display:'inline',width:'auto'}} type="checkbox" required name="consent"/> I confirm this operator change and the scope of catalog administration under review {review.caseId}.</label>
          <label>Type {step.toUpperCase()} {review.to}<input required name="confirm" autoComplete="off"/></label>
          <button type="submit" disabled={busy}>Confirm {step==='finalize'?'ownership transfer':step==='accept'?'acceptance':'invitation'}</button>
          <button type="button" disabled={busy} onClick={()=>setReview(null)}>Back</button></>}
        </form>}
        {p&&p.phase!=='applying'&&<form onSubmit={submit}><label>Type CANCEL to close the request<input required pattern="CANCEL" name="cancel"/></label><button disabled={busy}>{state.mine?'Cancel transfer':'Decline transfer'}</button></form>}
        {!!state.history.length&&<details><summary>Recent transfer history</summary>{state.history.map(h=><p key={h.revision}>{new Date(h.at).toLocaleString()} · {h.event} · {h.actor} · {h.caseId}</p>)}</details>}
      </>}
      <button disabled={busy} onClick={()=>{setMessage("");setState(null);setReview(null);setRefresh(n=>n+1);}}>Refresh status</button>
    </section></main>;
}
