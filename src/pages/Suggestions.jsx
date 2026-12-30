import {ContentRows} from "@/components/ContentSkeleton";
import {useSafety} from "@/context/SafetyContext";
import {withReadTimeout} from "@/lib/readTimeout";
import {normalizeSuggestions,filterSuggestions,mergeSuggestion,matchingSubmission,reconcileVote,createSuggestionEpoch} from "@/lib/suggestionPresentation";
import {voteOnIdea} from '@/lib/memberServices';
import {readMemberDraft,saveMemberDraft,clearMemberDraft} from '@/lib/memberDraft';
import {BrandMark} from '@/components/Logo';
import {useSearchParams} from "react-router-dom";
import {readAllPages} from "@/lib/readPages";
import LoadError from '@/components/LoadError';
import { useEffect, useState, useRef } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import EmptyState from "@/components/EmptyState";
import SuggestionCard from "@/components/SuggestionCard";
import PullToRefresh from "@/components/PullToRefresh";
import {
  Lightbulb,
  Sparkles,
  Music as MusicIcon,
  Wrench,
  MessageSquare } from
"lucide-react";

const CATEGORIES = [
{ id: "feature", label: "Feature idea", icon: Sparkles },
{ id: "music", label: "Music I want", icon: MusicIcon },
{ id: "improvement", label: "Improvement", icon: Wrench },
{ id: "other", label: "Other", icon: MessageSquare }];


export default function Suggestions() {
  const {user}=useAuth();return <SuggestionsWorkspace key={user?.id||"guest"} user={user}/>;
}
function SuggestionsWorkspace({user}) {
  const uid=user?.id||"", {blocked}=useSafety();
  const saved=useRef(uid?readMemberDraft("idea",uid):{});
  const [params]=useSearchParams();
  const [statusFilter,setStatusFilter]=useState("all");
  const [items,setItems]=useState([]),[error,setError]=useState(false),[loading,setLoading]=useState(true);
  const [category,setCategory]=useState(saved.current.category||"feature"),[title,setTitle]=useState(saved.current.title||""),[details,setDetails]=useState(saved.current.details||"");
  const [submitting,setSubmitting]=useState(false),[sort,setSort]=useState("recent"),[formError,setFormError]=useState(""),[pendingVotes,setPendingVotes]=useState(new Set());
  const [filter,setFilter]=useState("all"),[query,setQuery]=useState("");
  const draftKey=useRef(/^[a-f0-9-]{36}$/i.test(saved.current.submission_key||"")?saved.current.submission_key:""),voteLocks=useRef(new Set()),submitLock=useRef(false),alive=useRef(true),readState=useRef(null),loadPromise=useRef(null),needsReload=useRef(false);
  if(!readState.current)readState.current=createSuggestionEpoch();
  const mutating=()=>submitLock.current||voteLocks.current.size>0;
  function invalidateReads(){
    if(loadPromise.current)needsReload.current=true;
    readState.current.invalidate();loadPromise.current=null;if(alive.current)setLoading(false);
  }
  async function load(){
    if(!alive.current)return;
    if(mutating()){needsReload.current=true;return;}
    if(loadPromise.current)return loadPromise.current;
    const request=readState.current.start();setLoading(true);setError(false);needsReload.current=false;
    const current=()=>alive.current&&readState.current.current(request);
    const work=(async()=>{
      try{
        const rows=await readAllPages(opts=>base44.entities.Suggestion.filter({},{sort:"-created_date",...opts}));
        if(current())setItems(normalizeSuggestions(rows,uid));
      }catch{if(current())setError(true);}
      finally{if(current()){setLoading(false);loadPromise.current=null;}}
    })();
    loadPromise.current=work;return work;
  }
  useEffect(()=>{alive.current=true;load();return()=>{alive.current=false;readState.current.invalidate();loadPromise.current=null;};},[]);
  function changeDraft(next){
    if(submitLock.current)return;
    const form={title,details,category,...next};setTitle(form.title);setDetails(form.details);setCategory(form.category);
    draftKey.current="";if(uid)saveMemberDraft("idea",uid,form);setFormError("");
  }
  function discardDraft(){draftKey.current="";clearMemberDraft("idea",uid);setTitle("");setDetails("");setCategory("feature");setFormError("");}
  async function submit(e){
    e?.preventDefault();
    if(!title.trim()||!uid||submitLock.current||!alive.current)return;
    submitLock.current=true;invalidateReads();setSubmitting(true);setFormError("");
    const submission_key=draftKey.current||crypto.randomUUID();draftKey.current=submission_key;
    const payload={category,title:title.trim(),details:details.trim(),submission_key};
    saveMemberDraft("idea",uid,{title,details,category,submission_key});
    const lookup=async()=>{
      const data=await withReadTimeout(base44.entities.Suggestion.filter({user_id:uid,submission_key},{sort:"created_date",limit:10}),12000);
      return matchingSubmission(Array.isArray(data)?data:data?.items,uid,payload);
    };
    const finish=created=>{if(!alive.current)return;const row=normalizeSuggestions([created],uid)[0];if(!row)throw Error("Invalid result");setItems(prev=>mergeSuggestion(prev,row));discardDraft();};
    try{
      let created=await lookup();
      if(!created){
        const auth=await base44.auth.me();if(!alive.current||auth?.id!==uid||auth.disabled||auth.is_blocked)throw Error("Account changed");
        // Keep the existing native admin operation. Listener submissions use
        // the standard authenticated backend; admin-only entity writes stay locked.
        if(auth.role==="admin")created=await base44.entities.Suggestion.create({...payload,user_id:uid,user_name:String(user.display_name||user.full_name||"PUBLIC member").slice(0,120),status:"open",voter_ids:[uid]});
        else created=(await base44.functions.invoke("submitSuggestion",{...payload,expected_uid:uid}))?.data?.suggestion;
      }
      if(!matchingSubmission([created],uid,payload))throw Error("Suggestion save was not confirmed.");
      finish(created);
    }catch(err){
      if(alive.current){let confirmed=null;try{confirmed=await lookup();}catch{}
        if(confirmed)finish(confirmed);
        else if(alive.current)setFormError(Number(err?.response?.status??err?.status)===402?"Sending ideas is temporarily unavailable. Your draft is still here.":"Could not confirm submission. Your draft is still here. Try again without editing to check the same submission.");
      }
    }finally{submitLock.current=false;if(alive.current){setSubmitting(false);if(!mutating()&&needsReload.current)load();}}
  }
  async function vote(row){
    if(!uid){base44.auth.redirectToLogin(window.location.href);return;}
    if(voteLocks.current.has(row.id)||blocked.has(row.user_id)||!alive.current)return;
    const desired=!row.voted;voteLocks.current.add(row.id);invalidateReads();setPendingVotes(new Set(voteLocks.current));
    try{
      const result=await voteOnIdea(uid,row.id,desired);
      if(alive.current)setItems(current=>current.map(r=>r.id===row.id?{...r,...result}:r));
    }catch{
      let confirmed=null;try{confirmed=reconcileVote(await withReadTimeout(base44.entities.Suggestion.get(row.id),12000),uid,row.id);}catch{}
      if(alive.current){
        if(confirmed)setItems(current=>current.map(r=>r.id===row.id?{...r,...confirmed}:r));
        else needsReload.current=true;
        if(!confirmed||confirmed.voted!==desired)window.dispatchEvent(new CustomEvent("public:error",{detail:{message:confirmed?"Your vote was not changed.":"Your vote could not be confirmed. Checking again automatically."}}));
      }
    }finally{voteLocks.current.delete(row.id);if(alive.current){setPendingVotes(new Set(voteLocks.current));if(!mutating()&&needsReload.current)load();}}
  }
  const hasVoted=s=>!!uid&&s.voted===true;
  const eligible=filterSuggestions(items,{blocked});
  const visibleItems=filterSuggestions(items,{blocked,sort,statusFilter,filter,query});
  useEffect(()=>{const id=params.get("idea");if(!id||loading)return;const frame=requestAnimationFrame(()=>document.getElementById("idea-"+id)?.scrollIntoView({block:"center",behavior:window.matchMedia("(prefers-reduced-motion:reduce)").matches?"auto":"smooth"}));return()=>cancelAnimationFrame(frame);},[params,loading]);

  return (
    <PullToRefresh onRefresh={load} showRefreshIndicator={false}>
      <div className="collection-page suggestions-page">
        {error && <LoadError message="Suggestions couldn’t refresh." onRetry={load} />}
        <header className="page-intro"><h1>Make <BrandMark/> better</h1><p>Share an idea. Support the ones you want to see.</p></header>

        

        <div className="suggestions-workspace">
        <aside className="suggestions-composer" aria-label="Share an idea">
        {!user &&
        <div className="rounded-2xl border border-border bg-card p-5 mb-8 text-center">
            <Lightbulb size={22} className="mx-auto text-foreground/40 mb-2" />
            <p className="text-sm font-semibold">Sign in to share an idea</p>
            <p className="text-xs text-foreground/50 mt-1 mb-3">
              Ideas are tied to your <BrandMark/> account so we can follow up on them.
            </p>
            <Link
            to="/login?returnTo=/suggestions"
            className="inline-flex min-h-11 items-center gap-1.5 px-4 py-2 rounded-full bg-foreground text-background text-sm font-semibold">
              Sign in
            </Link>
          </div>
        }

        {user &&
        <form
          onSubmit={submit}
          className="suggestions-form rounded-2xl border border-border bg-card p-4 mb-8" aria-busy={submitting}>
          
          <div className="flex flex-wrap gap-1.5 mb-3">
            {CATEGORIES.map((c) => {
              const Icon = c.icon;
              const active = category === c.id;
              return (
                <button
                  type="button"
                  key={c.id}
                  aria-pressed={active} disabled={submitting} onClick={() => changeDraft({category:c.id})}
                  className={`flex min-h-11 items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition ${
                  active ?
                  "bg-foreground text-background" :
                  "border border-border text-foreground/60 hover:bg-foreground/5"}`
                  }>
                  
                  <Icon size={12} /> {c.label}
                </button>);

            })}
          </div>
          <input
            aria-label="Suggestion title" required disabled={submitting}
            value={title}
            onChange={(e) => changeDraft({title:e.target.value})}
            placeholder="Short, punchy title"
            className="w-full min-h-11 px-3 py-2 rounded-lg border border-border bg-background text-base sm:text-sm font-medium mb-2"
            maxLength={120} />
          
          <textarea
            aria-label="Suggestion details" disabled={submitting}
            value={details}
            onChange={(e) => changeDraft({details:e.target.value})}
            placeholder="Add details (optional)"
            rows={2}
            className="w-full min-h-20 px-3 py-2 rounded-lg border border-border bg-background text-base sm:text-sm resize-y"
            maxLength={800} />
          
          {formError&&<p role="alert" className="text-xs leading-relaxed text-destructive mt-2">{formError}</p>}
          <div className="flex items-center flex-wrap justify-between gap-2 mt-3"><span className="text-xs text-muted-foreground">{(title.trim()||details.trim())?"Draft saved in this tab":""}</span>{(title||details)&&<button type="button" disabled={submitting} onClick={discardDraft} className="min-h-11 px-2 text-xs font-semibold text-muted-foreground hover:text-foreground">Discard</button>}
            <button
              type="submit"
              disabled={submitting || !title.trim()}
              className="min-h-11 px-4 py-2 rounded-full bg-foreground text-background text-sm font-semibold disabled:opacity-40 flex items-center gap-1.5">
              
              <Lightbulb size={14} aria-hidden="true"/>
              {submitting?"Submitting…":"Submit idea"}
            </button>
          </div>
        </form>
        }

        </aside>
        <section className="suggestions-feed" aria-label="Community ideas" aria-busy={loading}>
        <div className="collection-tools"><input aria-label="Search suggestions" placeholder="Find an idea" value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==="Escape")setQuery("");}}/><select aria-label="Filter suggestion category" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All ideas</option>{CATEGORIES.map(category=><option key={category.id} value={category.id}>{category.label}</option>)}</select></div>
        <div className="view-switch mb-4" role="group" aria-label="Idea status">{[["all","All statuses"],["open","Open"],["reviewing","Reviewing"],["planned","Planned"],["in_progress","In progress"],["done","Completed"]].map(([id,label])=><button key={id} className="min-h-11" aria-pressed={statusFilter===id} onClick={()=>setStatusFilter(id)}>{label}</button>)}</div>
        {eligible.length > 0 &&
        <div className="flex items-center gap-1.5 mb-4">
            {[
          { id: "recent", label: "Recent" },
          { id: "top", label: "Top voted" }].
          map((opt) =>
          <button
            key={opt.id}
            aria-pressed={sort === opt.id}
            onClick={() => setSort(opt.id)}
            className={`min-h-11 px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
            sort === opt.id ?
            "bg-foreground text-background border-foreground" :
            "border-border text-foreground/60 hover:bg-foreground/5"}`
            }>
            
                {opt.label}
              </button>
          )}
          </div>
        }

        {loading && !items.length ?
        <ContentRows label="Loading community ideas" count={5}/> :
        error&&!items.length ? null : eligible.length === 0 ?
        <EmptyState
          icon={Lightbulb}
          title="No ideas yet"
          description="Be the first to share one." /> :


        <div className="space-y-2">
            {!visibleItems.length&&<div className="collection-empty"><h2>No matching ideas</h2><button className="playlist-action min-h-11" onClick={()=>{setQuery("");setFilter("all");setStatusFilter("all");}}>Show all ideas</button></div>}
            {visibleItems.map((s) =>
          <SuggestionCard
            key={s.id}
            s={s}
            hasVoted={hasVoted(s)} pending={pendingVotes.has(s.id)}
            onVote={() => vote(s)} />

          )}
          </div>
        }
        </section>
        </div>
      </div>
    </PullToRefresh>);

}