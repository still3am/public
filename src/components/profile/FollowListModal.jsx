import AutoRecover from "@/components/AutoRecover";
import {useAuth} from "@/lib/AuthContext";
import {setFollowState,followError} from "@/lib/followActions";
import { createPortal } from "react-dom";
import { useState, useEffect, useLayoutEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { getUsersByIds } from "@/lib/userLookup";
import { readAllPages } from "@/lib/readPages";
import { loadFollowList, followListEmptyText } from "@/lib/followListScope";
import { X, Search } from "lucide-react";
import Avatar from "@/components/Avatar";

/** @param {any} props */
export default function FollowListModal(props) {
  const {user}=useAuth();
  // The key prevents a previous account or target's rows, query and mutation
  // state from surviving even the first render of a new session.
  if(!user?.id || user.disabled || user.is_blocked || !props.userId) return null;
  return <ScopedFollowList key={JSON.stringify([user.id,props.userId,props.type])} {...props} viewerId={user.id}/>;
}

function ScopedFollowList({userId,type,onClose,viewerId}) {
  const manage=viewerId===userId && type==="following";
  const [confirm,setConfirm]=useState(null),[saving,setSaving]=useState(null);
  const [notice,setNotice]=useState("");
  const lock=useRef(false),mounted=useRef(false),epoch=useRef(0);
  const [revoked,setRevoked]=useState(false);
  const searchRef=useRef(null);
  const [users,setUsers]=useState([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState(false);
  const [retry,setRetry]=useState(0);
  const [query,setQuery]=useState("");
  const [unavailable,setUnavailable]=useState(false);
  const [partial,setPartial]=useState(false);
  const currentAccount=()=>{try{return localStorage.getItem("public:active-account")===viewerId;}catch{return false;}};
  const active=()=>mounted.current&&currentAccount();
  useLayoutEffect(()=>{
    mounted.current=true;
    const clear=()=>{mounted.current=false;++epoch.current;setRevoked(true);setUsers([]);};
    const revalidate=()=>{if(!active())return;++epoch.current;setUsers([]);setConfirm(null);setNotice("");setLoading(true);setRetry(n=>n+1);};
    window.addEventListener("account:cleared",clear);
    window.addEventListener("blocks:changed",revalidate);
    window.addEventListener("profiles:changed",revalidate);
    return()=>{mounted.current=false;++epoch.current;window.removeEventListener("account:cleared",clear);window.removeEventListener("blocks:changed",revalidate);window.removeEventListener("profiles:changed",revalidate);};
  },[viewerId]);
  async function unfollow(person){
    if(!manage||!active()||lock.current||loading||!users.some(row=>row.id===person.id))return;
    if(confirm!==person.id){setConfirm(person.id);setNotice("");return;}
    lock.current=true;setSaving(person.id);
    const started=epoch.current;
    const valid=()=>active()&&epoch.current===started;
    const name=person.display_name||person.full_name||"this account";
    try{
      const result=await setFollowState(base44,viewerId,person.id,false,{canWrite:valid});
      if(result.following!==false)throw Error("Unfollow was not confirmed.");
      if(currentAccount())window.dispatchEvent(new CustomEvent("follows:changed",{detail:{uid:viewerId,followingId:person.id,following:false}}));
      if(valid()){
        setUsers(old=>old.filter(row=>row.id!==person.id));
        setNotice("Unfollowed "+name+".");
      }
    }catch(error){if(valid())setNotice(followError(error));}
    finally{lock.current=false;if(active()){setSaving(null);setConfirm(null);}}
  }

  useEffect(()=>{
    const started=++epoch.current;
    const valid=()=>active()&&epoch.current===started;
    async function load(){
      if(!valid())return;
      setLoading(true);setError(false);setPartial(false);setUnavailable(false);setUsers([]);
      try{
        const result=await loadFollowList({
          viewerId,targetId:userId,type,isCurrent:valid,
          readBlocks:()=>readAllPages(options=>base44.entities.Block.filter({$or:[{user_id:viewerId},{blocked_user_id:viewerId}]},{sort:"-created_date",...options})),
          readFollows:filter=>readAllPages(options=>base44.entities.Follow.filter(filter,{sort:"-created_date",...options})),
          // Missing profiles remain omitted; native projection and authorized
          // server lookups share their original bounded recovery/cache policy.
          lookup:(ids,onIncomplete)=>getUsersByIds(ids,{onIncomplete})
        });
        if(valid()&&result){setUsers(result.users);setPartial(result.partial);setUnavailable(result.unavailable);}
      }catch{if(valid()){setUsers([]);setError(true);}}finally{if(valid())setLoading(false);}
    }
    load();
    return()=>{++epoch.current;};
  },[viewerId,userId,type,retry]);

  if(revoked||!currentAccount())return null;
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
            <AutoRecover scope={"follow-list:"+viewerId+":"+userId+":"+type} run={()=>{if(active()&&!lock.current){setConfirm(null);setRetry(n=>n+1);}}} disabled={loading||!!saving}/>
          </div>}
          {loading && !users.length ?
          <div role="status" className="py-16 text-center text-sm text-muted-foreground">Loading profiles…</div> :
          users.length === 0 && !error ?
          <div className="py-16 text-center text-sm text-foreground/50">
              {followListEmptyText({type,partial,unavailable})}
            </div> :

          <div className="divide-y divide-border">
              {!error && !visibleUsers.length && query.trim() && <p className="px-5 py-8 text-center text-sm text-muted-foreground">{followListEmptyText({type,partial,query:true})}</p>}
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