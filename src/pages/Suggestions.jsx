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
  Loader2,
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
  const { user } = useAuth();const uid=user?.id||"";const activeAccount=useRef(uid);activeAccount.current=uid;
  const [params]=useSearchParams();
  const [statusFilter,setStatusFilter]=useState("all");
  const [items, setItems] = useState([]);
  const [error,setError]=useState(false);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState("feature");
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sort, setSort] = useState("recent");const [formError,setFormError]=useState("");const [pendingVotes,setPendingVotes]=useState(new Set());
  const [filter,setFilter]=useState("all"),[query,setQuery]=useState("");
  const voteLocks=useRef(new Set()),submitLock=useRef(false),loadVersion=useRef(0);

  const normalize=rows=>rows.map(row=>{const ids=new Set(Array.isArray(row.voter_ids)?row.voter_ids:[]);return {...row,voted:!!uid&&ids.has(uid),vote_count:ids.size};});
  async function load() {
    const request=++loadVersion.current;setLoading(true);setError(false);
    try {
      const rows=await readAllPages(opts=>base44.entities.Suggestion.filter({},{sort:"-created_date",...opts}));
      if(request===loadVersion.current&&activeAccount.current===uid)setItems(normalize(rows));
    } catch {if(request===loadVersion.current&&activeAccount.current===uid)setError(true);
    } finally {
      if(request===loadVersion.current)setLoading(false);
    }
  }

  useEffect(() => {
    setItems([]);setError(false);setFormError("");setSubmitting(false);submitLock.current=false;voteLocks.current.clear();setPendingVotes(new Set());
    const saved=uid?readMemberDraft('idea',uid):{};setTitle(saved.title||"");setDetails(saved.details||"");setCategory(saved.category||"feature");
    load();return()=>{loadVersion.current++;};
  }, [uid]);
  function changeDraft(next){
    const form={title,details,category,...next};setTitle(form.title);setDetails(form.details);setCategory(form.category);
    if(uid)saveMemberDraft('idea',uid,form);setFormError("");
  }
  function discardDraft(){clearMemberDraft('idea',uid);setTitle("");setDetails("");setCategory("feature");setFormError("");}

  async function submit(e) {
    e?.preventDefault();
    if (!title.trim() || !user?.id || submitLock.current) return;
    submitLock.current=true;setSubmitting(true);setFormError("");
    try {
      const created = await base44.entities.Suggestion.create({
        user_id: user?.id || "",
        user_name: user?.display_name || user?.full_name || "Anonymous",
        category,
        title: title.trim(),
        details: details.trim(),
        voter_ids: [user?.id].filter(Boolean)
      });
      if (!created?.id) throw Error("Suggestion save was not confirmed.");
      if(activeAccount.current!==uid)return;
      discardDraft();
      setItems((prev) => [...normalize([created]), ...prev.filter(Boolean)]);
    } catch (error) {if(activeAccount.current===uid)setFormError(Number(error?.response?.status??error?.status)===402?"Sending ideas is temporarily unavailable. Your draft is still here.":"Your idea couldn't be sent. Your draft is still here.");
    } finally {
      if(activeAccount.current===uid){submitLock.current=false;setSubmitting(false);}
    }
  }

  async function vote(s) {
    if(!uid){base44.auth.redirectToLogin(window.location.href);return;}
    if(voteLocks.current.has(s.id))return;
    const desired=!s.voted;voteLocks.current.add(s.id);setPendingVotes(new Set(voteLocks.current));
    try{
      const result=await voteOnIdea(uid,s.id,desired);
      if(activeAccount.current!==uid)return;
      setItems(current=>current.map(row=>row.id===s.id?{...row,...result}:row));
    }catch{
      if(activeAccount.current===uid)window.dispatchEvent(new CustomEvent("public:error",{detail:{message:"Your vote couldn’t be saved. It was not changed."}}));
    }finally{if(activeAccount.current===uid){voteLocks.current.delete(s.id);setPendingVotes(new Set(voteLocks.current));}}
  }
  const hasVoted=s=>!!uid&&s.voted===true;

  const sortedItems =
  sort === "top" ?
  [...items].sort(
    (a, b) =>
    (b.vote_count || 0) - (a.vote_count || 0)
  ) :
  items;

  useEffect(()=>{const id=params.get("idea");if(!id||loading)return;requestAnimationFrame(()=>document.getElementById("idea-"+id)?.scrollIntoView({block:"center",behavior:window.matchMedia("(prefers-reduced-motion:reduce)").matches?"auto":"smooth"}));},[params,loading]);
  const visibleItems=sortedItems.filter(item=>(statusFilter==="all"||item.status===statusFilter)&&(filter==="all"||item.category===filter)&&(!query.trim()||[item.title,item.details,item.user_name].some(value=>(value||"").toLowerCase().includes(query.trim().toLowerCase()))));

  if(error&&!items.length)return <LoadError onRetry={load}/>;
  return (
    <PullToRefresh onRefresh={load}>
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
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-foreground text-background text-sm font-semibold">
              Sign in
            </Link>
          </div>
        }

        {user &&
        <form
          onSubmit={submit}
          className="rounded-2xl border border-border bg-card p-4 mb-8" aria-busy={submitting}>
          
          <div className="flex flex-wrap gap-1.5 mb-3">
            {CATEGORIES.map((c) => {
              const Icon = c.icon;
              const active = category === c.id;
              return (
                <button
                  type="button"
                  key={c.id}
                  aria-pressed={active} onClick={() => changeDraft({category:c.id})}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition ${
                  active ?
                  "bg-foreground text-background" :
                  "border border-border text-foreground/60 hover:bg-foreground/5"}`
                  }>
                  
                  <Icon size={12} /> {c.label}
                </button>);

            })}
          </div>
          <input
            aria-label="Suggestion title" required
            value={title}
            onChange={(e) => changeDraft({title:e.target.value})}
            placeholder="Short, punchy title"
            className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm font-medium mb-2"
            maxLength={120} />
          
          <textarea
            aria-label="Suggestion details"
            value={details}
            onChange={(e) => changeDraft({details:e.target.value})}
            placeholder="Add details (optional)"
            rows={2}
            className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm resize-none"
            maxLength={800} />
          
          {formError&&<p role="alert" className="text-xs leading-relaxed text-destructive mt-2">{formError}</p>}
          <div className="flex items-center flex-wrap justify-between gap-2 mt-3"><span className="text-xs text-muted-foreground">{(title.trim()||details.trim())?"Draft saved in this tab":""}</span>{(title||details)&&<button type="button" disabled={submitting} onClick={discardDraft} className="text-xs font-semibold text-muted-foreground hover:text-foreground">Discard</button>}
            <button
              type="submit"
              disabled={submitting || !title.trim()}
              className="px-4 py-2 rounded-full bg-foreground text-background text-sm font-semibold disabled:opacity-40 flex items-center gap-1.5">
              
              {submitting ?
              <Loader2 size={14} className="animate-spin" /> :

              <Lightbulb size={14} />
              }
              Submit idea
            </button>
          </div>
        </form>
        }

        </aside>
        <section className="suggestions-feed" aria-label="Community ideas">
        <div className="collection-tools"><input aria-label="Search suggestions" placeholder="Find an idea" value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==="Escape")setQuery("");}}/><select aria-label="Filter suggestion category" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All ideas</option>{CATEGORIES.map(category=><option key={category.id} value={category.id}>{category.label}</option>)}</select></div>
        <div className="view-switch mb-4" role="group" aria-label="Idea status">{[["all","All statuses"],["open","Open"],["reviewing","Reviewing"],["planned","Planned"],["in_progress","In progress"],["done","Completed"]].map(([id,label])=><button key={id} aria-pressed={statusFilter===id} onClick={()=>setStatusFilter(id)}>{label}</button>)}</div>
        {items.length > 0 &&
        <div className="flex items-center gap-1.5 mb-4">
            {[
          { id: "recent", label: "Recent" },
          { id: "top", label: "Top voted" }].
          map((opt) =>
          <button
            key={opt.id}
            aria-pressed={sort === opt.id}
            onClick={() => setSort(opt.id)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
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
        <div className="py-16 grid place-items-center">
            <Loader2 className="animate-spin" />
          </div> :
        items.length === 0 ?
        <EmptyState
          icon={Lightbulb}
          title="No ideas yet"
          description="Be the first to share one." /> :


        <div className="space-y-2">
            {!visibleItems.length&&<div className="collection-empty"><h2>No matching ideas</h2><button className="playlist-action" onClick={()=>{setQuery("");setFilter("all");setStatusFilter("all");}}>Show all ideas</button></div>}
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