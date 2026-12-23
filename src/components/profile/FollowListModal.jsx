import {useAuth} from "@/lib/AuthContext";
import {setFollowState,followError} from "@/lib/followActions";
import { createPortal } from "react-dom";
import { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { getUsersByIds } from "@/lib/userLookup";
import { readAllPages } from "@/lib/readPages";
import { X, Search, Loader2 } from "lucide-react";
import Avatar from "@/components/Avatar";

/** @param {any} props */
export default function FollowListModal({ userId, type, onClose }) {
  const {user}=useAuth();
  const manage=!!user?.id && user.id===userId && type==="following";
  const [confirm,setConfirm]=useState(null),[saving,setSaving]=useState(null);
  const [notice,setNotice]=useState("");
  const lock=useRef(false);
  useEffect(()=>{setConfirm(null);setNotice("");},[userId,type,user?.id]);
  async function unfollow(person){
    if(!manage||lock.current||loading)return;
    if(confirm!==person.id){setConfirm(person.id);setNotice("");return;}
    lock.current=true;setSaving(person.id);
    const name=person.display_name||person.full_name||"this account";
    try{
      const result=await setFollowState(base44,user.id,person.id,false);
      if(result.following!==false)throw Error("Unfollow was not confirmed.");
      window.dispatchEvent(new CustomEvent("follows:changed",{detail:{uid:user.id,followingId:person.id,following:false}}));
      if(identity.current===userId+":following"){
        setUsers(old=>old.filter(row=>row.id!==person.id));
        setNotice("Unfollowed "+name+".");
      }
    }catch(error){setNotice(followError(error));}
    finally{setSaving(null);setConfirm(null);lock.current=false;}
  }
  const searchRef=useRef(null);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [query, setQuery] = useState("");
  const identity = useRef("");
  const [unavailable,setUnavailable]=useState(false);
  const [partial, setPartial] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const key = [userId, type].join(":");
    if (identity.current !== key) {identity.current = key;setUsers([]);setQuery("");setUnavailable(false);setPartial(false);}
    async function load() {
      setLoading(true);setError(false);
      try {
        const filter =
        type === "followers" ?
        { following_id: userId } :
        { follower_id: userId };
        // Every follower, not just the first page — the counts shown on the
        // profile are exact, so the list behind them has to be too.
        const follows = await readAllPages((options) =>
        base44.entities.Follow.filter(filter, {
          sort: "-created_date",
          ...options
        })
        );
        const ids =
        type === "followers" ?
        follows.map((f) => f.follower_id) :
        follows.map((f) => f.following_id);
        if (ids.length === 0) {
          if (!cancelled) {setUsers([]);setUnavailable(false);setPartial(false);}
          return;
        }
        const uniqueIds = [...new Set(ids.filter(Boolean))];
        let incomplete=false;
        const details = await getUsersByIds(uniqueIds,{fresh:retry>0,onIncomplete:()=>{incomplete=true;}});
        if (!cancelled) {const byId = new Map(details.map((person) => [person.id, person]));setUsers(uniqueIds.map((id) => byId.get(id)).filter(Boolean));setPartial(incomplete);setUnavailable(!incomplete && !details.length);}
      } catch {if (!cancelled) setError(true);} finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [userId, type, retry]);

  const visibleUsers = users.filter((person) => [person.display_name, person.full_name, person.bio].join(" ").toLowerCase().includes(query.trim().toLowerCase()));

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={type === "followers" ? "Followers" : "Following"} data-public-dialog tabIndex={-1} onKeyDown={(e) => {if (e.key === "Escape") onClose();}}
    className="fixed inset-0 z-[80] bg-black/50 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-4"
    onClick={onClose}>
      
      <div
        className="bg-card w-full max-w-md rounded-t-3xl md:rounded-3xl motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-200 shadow-2xl flex flex-col max-h-[85dvh] md:max-h-[70vh] pb-[env(safe-area-inset-bottom)]"
        onClick={(e) => e.stopPropagation()}>
        
        <div className="flex items-center justify-between px-5 py-2.5 border-b border-border">
          <h3 className="text-base font-extrabold tracking-tight">
            {type === "followers" ? "Followers" : "Following"}
          </h3>
          <button
            aria-label="Close follow list" onClick={onClose}
            className="w-11 h-11 grid place-items-center rounded-full bg-foreground/[.04] hover:bg-foreground/10 text-muted-foreground">
            
            <X size={18} />
          </button>
        </div>
        {(users.length > 5||query) && <div className="px-4 py-3">
          <div className="relative">
            <Search size={17} aria-hidden="true" className="absolute top-1/2 left-3 -translate-y-1/2 pointer-events-none text-muted-foreground"/>
            <input ref={searchRef} aria-label="Filter this follow list" value={query} autoComplete="off" onChange={event=>{setConfirm(null);setQuery(event.target.value);}}
              onKeyDown={event=>{if(event.key==="Escape" && query){event.stopPropagation();setQuery("");}}}
              placeholder="Find someone in this list" className="w-full min-h-11 rounded-full bg-foreground/5 pl-10 pr-12 text-base md:text-sm focus-visible:ring-2 focus-visible:ring-foreground/30"/>
            {query && <button type="button" aria-label="Clear filter" className="absolute right-0 top-0 size-11 grid place-items-center rounded-full" onClick={()=>{setQuery("");searchRef.current?.focus();}}><X size={16}/></button>}
          </div>
        </div>}
        {manage&&notice&&<p className="px-5 py-2 text-sm" role="status">{notice}</p>}
        <div className="overflow-y-auto overscroll-contain min-h-0 flex-auto">
          {(error || partial) && <div role="status" className="mx-4 my-3 p-3 rounded-2xl bg-foreground/[.04] flex items-center justify-between gap-3 text-sm">
            <span>{loading?"Refreshing…":error?"Couldn’t refresh this list.":"Some profiles couldn’t load."}</span>
            <button type="button" disabled={loading||!!saving} className="min-h-11 px-3 font-semibold rounded-full bg-foreground/[.07] shrink-0" onClick={()=>{if(!lock.current){setConfirm(null);setRetry(n=>n+1);}}}>Retry</button>
          </div>}
          {loading && !users.length ?
          <div role="status" aria-label="Loading profiles" className="py-16 grid place-items-center">
              <Loader2 className="animate-spin text-foreground/30" />
            </div> :
          users.length === 0 && !error ?
          <div className="py-16 text-center text-sm text-foreground/50">
              {unavailable ? "No profiles are available to display." : type === "followers" ?
            "No followers yet." :
            "Not following anyone yet."}
            </div> :

          <div className="divide-y divide-border">
              {!error && !visibleUsers.length && query.trim() && <p className="px-5 py-8 text-center text-sm text-muted-foreground">No matches in this list.</p>}
              {visibleUsers.map((u) =>
            <div key={u.id} className="flex flex-wrap items-center gap-1 pr-3">
            <Link
              to={`/profile/${u.id}`}
              onClick={onClose}
              className="flex flex-1 min-w-[140px] items-center gap-3 pl-5 pr-2 py-3 hover:bg-foreground/5 transition-colors">
              
                  <Avatar user={u} size={40} />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold truncate">
                      {u.display_name || u.full_name || "Unnamed"}
                    </div>
                    {u.bio &&
                <div className="text-xs text-muted-foreground truncate">
                        {u.bio}
                      </div>
                }
                  </div>
                </Link>
                {manage&&<div className="flex items-center ml-auto">
                  {confirm===u.id&&!saving&&<button type="button" className="min-h-11 px-3 text-sm" onClick={()=>setConfirm(null)}>Cancel</button>}
                  <button type="button" className="min-h-11 px-3 text-sm font-semibold rounded-full hover:bg-foreground/5 disabled:opacity-60" disabled={!!saving||loading}
                    onClick={()=>unfollow(u)} aria-label={(confirm===u.id?"Confirm unfollow ":"Unfollow ")+(u.display_name||u.full_name||"this account")}>
                    {saving===u.id?"Saving…":confirm===u.id?"Confirm unfollow":"Unfollow"}
                  </button>
                </div>}
            </div>
            )}
            </div>
          }
        </div>
      </div>
    </div>, document.body
  );
}