import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { ScanSearch, Wand2, Pause, ArrowRight } from "lucide-react";

const EMPTY={after:"",scanned:0,processed:0,unchanged:0,unmatched:0,skipped:0,changed:0,suggestions:[],done:false};
const count=(value)=>Number.isSafeInteger(value)&&value>=0?value:0;
const BATCH_LIMIT=3;
export default function GenreTool(){
  const {user}=useAuth();
  if(!user?.id||user.role!=="admin")return null;
  return <GenreCatalogReview key={user.id}/>;
}
function GenreCatalogReview(){
  const [mode,setMode]=useState(null),[stats,setStats]=useState(EMPTY),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
  const live=useRef(true), token=useRef(null), pause=useRef(false), state=useRef(EMPTY);
  useEffect(()=>{live.current=true;return()=>{live.current=false;pause.current=true;token.current=null;};},[]);
  function reset(nextMode){
    if(token.current)return;
    state.current={...EMPTY,suggestions:[]};setStats(state.current);setMode(nextMode);setNotice("");
  }
  async function run(nextMode,continuing=false){
    if(token.current)return;
    if(!continuing){state.current={...EMPTY,suggestions:[]};setStats(state.current);setMode(nextMode);}
    const operation={};token.current=operation;pause.current=false;setBusy(true);setNotice("");
    const current=()=>live.current&&token.current===operation;
    try{
      for(let i=0;i<BATCH_LIMIT;i++){
        if(pause.current||document.visibilityState==="hidden"){if(current())setNotice("Paused. Your place is saved while this panel remains open.");break;}
        const before=state.current;
        const response=await base44.functions.invoke("classifyGenres",{audit_only:nextMode==="audit",force:false,published_only:true,after:before.after});
        if(!current())return;
        const data=response?.data;
        if(!data||typeof data.audit_only!=="boolean"||data.audit_only!==(nextMode==="audit")||typeof data.after!=="string"||typeof data.has_more!=="boolean")throw Error("The catalog service did not return a valid review receipt.");
        if(data.has_more&&!data.retry_required&&(!data.after||data.after<=before.after))throw Error("The catalog cursor did not advance; no further batch was started.");
        const suggestions=Array.isArray(data.suggestions)?data.suggestions.filter(row=>row&&/^[a-f0-9]{24}$/i.test(row.id)&&typeof row.current==="string"&&typeof row.suggested==="string"):[];
        const seen=new Map([...before.suggestions,...suggestions].map(row=>[row.id,row]));
        const result={after:data.after,done:!data.has_more,scanned:before.scanned+count(data.scanned),processed:before.processed+count(data.processed),unchanged:before.unchanged+count(data.unchanged),unmatched:before.unmatched+count(data.unmatched),skipped:before.skipped+count(data.skipped),changed:before.changed+count(data.changed),suggestions:[...seen.values()].slice(-100)};
        state.current=result;setStats(result);
        if(data.retry_required){setNotice(data.error||"Catalog lookup paused. Existing genres were kept.");break;}
        if(result.done){setNotice("Reached the end of this catalog pass.");break;}
        if(i===BATCH_LIMIT-1)setNotice("Batch finished. Continue when you are ready.");
      }
    }catch(error){if(current())setNotice(error?.response?.data?.error||error?.message||"Catalog service is unavailable. No further batches were started.");}
    finally{if(current()){token.current=null;setBusy(false);}}
  }
  const hasRun=mode!==null;
  const control="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition disabled:opacity-45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2";
  return <section aria-label="Catalog genre review" className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-4">
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h3 className="flex items-center gap-2 text-sm font-semibold"><ScanSearch size={18} aria-hidden="true"/> Catalog genres</h3>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Audit every published genre without changing existing labels, or match unclassified songs with confident recording metadata. Private uploads are excluded.</p>
      </div>
    </div>
    <div className="flex flex-wrap gap-2">
      <button type="button" disabled={busy} onClick={()=>run("audit")} className={control+" bg-foreground text-background"}><ScanSearch size={16} aria-hidden="true"/> Audit all genres</button>
      <button type="button" disabled={busy} onClick={()=>run("other")} className={control+" border border-border hover:bg-foreground/5"}><Wand2 size={16} aria-hidden="true"/> Match Other</button>
      {busy&&<button type="button" onClick={()=>{pause.current=true;setNotice("Pausing after the current request…");}} className={control+" border border-border"}><Pause size={16} aria-hidden="true"/> Pause</button>}
      {!busy&&hasRun&&!stats.done&&<button type="button" onClick={()=>run(mode,true)} className={control+" border border-border"}>Continue <ArrowRight size={16} aria-hidden="true"/></button>}
      {!busy&&hasRun&&<button type="button" onClick={()=>reset(null)} className={control+" text-muted-foreground"}>Clear</button>}
    </div>
    {hasRun&&<div className="space-y-3">
      <div role="status" aria-live="polite" className="text-xs leading-relaxed text-muted-foreground">{busy?"Checking catalog metadata…":notice||"Ready."} {mode==="audit"?"Read-only review.":"Other-only changes."}</div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {[["Scanned",stats.scanned],[mode==="audit"?"Matches current": "Updated",mode==="audit"?stats.unchanged:stats.processed],[mode==="audit"?"Suggestions": "Skipped",mode==="audit"?stats.changed:stats.skipped],["Unverified",stats.unmatched]].map(([label,value])=><div key={label} className="rounded-xl bg-foreground/5 py-3 px-3 min-w-0"><span className="block text-[11px] text-muted-foreground">{label}</span><strong className="text-lg tabular-nums">{value.toLocaleString()}</strong></div>)}
      </div>
      {mode==="audit"&&stats.suggestions.length>0&&<div>
        <h4 className="text-xs font-semibold mb-2">Possible changes · review before applying</h4>
        <ul className="max-h-72 overflow-auto divide-y divide-border/40">{stats.suggestions.map(row=><li key={row.id} className="flex items-center justify-between gap-3 py-2">
          <div className="min-w-0"><p className="truncate text-sm font-semibold">{row.title||"Untitled"}</p><p className="truncate text-xs text-muted-foreground">{row.artist}</p><p className="text-xs mt-1 break-words">{row.current} → {row.suggested}</p></div>
          <Link aria-label={`Review ${row.title||"track"}`} to={"/track/"+encodeURIComponent(row.id)} className="min-h-[44px] min-w-[44px] flex items-center justify-center text-muted-foreground"><ArrowRight size={18} aria-hidden="true"/></Link>
        </li>)}</ul>
        {stats.changed>stats.suggestions.length&&<p className="text-xs text-muted-foreground mt-2">Displaying the latest {stats.suggestions.length} suggestions.</p>}
      </div>}
      <p className="text-xs text-muted-foreground leading-relaxed">{mode==="audit"?"A catalog tag is evidence, not a final verdict. Existing subgenres remain intact until individually reviewed.":"Unknown durations, ambiguous versions, and records changed during matching stay untouched."} Each run is bounded; the catalog service may require available integration credits.</p>
    </div>}
  </section>;
}
