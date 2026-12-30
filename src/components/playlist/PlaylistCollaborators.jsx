import {useEffect,useState,useRef} from "react";
import {playlistDatabase} from "@/api/base44Client";
import {savePlaylistInvitation} from "@/lib/playlistInvitations";
import Avatar from "@/components/Avatar";
import {searchPeople} from "@/lib/globalSearch";
import {getUsersByIds} from "@/lib/userLookup";
import {useAuth} from "@/lib/AuthContext";
import {useSafety} from "@/context/SafetyContext";
import {withReadTimeout} from "@/lib/readTimeout";
import {deviceAccountActive} from "@/lib/devicePlaylists";
import {Plus,X,UserRound} from "lucide-react";
import {useToast} from "@/components/ui/use-toast";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from "@/components/ui/dialog";
export default function PlaylistCollaborators(props){
 const {user}=useAuth();
 if(!user?.id||props.playlist.creator_id!==user.id||props.playlist.device_only)return null;
 return <CollaboratorDialog key={JSON.stringify([props.playlist.id,user.id])} {...props}/>;
}
function CollaboratorDialog({playlist,onSaved,onClose}){
 const {user}=useAuth(),{toast}=useToast(),{blocked}=useSafety(),owner=playlist.creator_id===user?.id;
 const blockedKey=JSON.stringify([...blocked].sort());
 const [query,setQuery]=useState(""),[results,setResults]=useState([]),[resultTerm,setResultTerm]=useState(""),[members,setMembers]=useState([]),[busy,setBusy]=useState(false),[searching,setSearching]=useState(false),[failed,setFailed]=useState(false);
 const lock=useRef(false),live=useRef(true),identity=useRef("");identity.current=playlist.id+":"+user?.id;
 const [saveError,setSaveError]=useState("");
 const current=key=>live.current&&identity.current===key&&deviceAccountActive(user?.id);
 const ids=JSON.stringify(playlist.collaborator_ids||[]);
 useEffect(()=>{live.current=true;return()=>{live.current=false;};},[]);
 const [memberError,setMemberError]=useState(false),[memberLoading,setMemberLoading]=useState(false),[attempt,retryMembers]=useState(0);
 useEffect(()=>{
  let alive=true;
  const requested=JSON.parse(ids);
  setMemberError(false);
  const denied=new Set(JSON.parse(blockedKey)),key=identity.current;
  setMembers(old=>old.filter(member=>requested.includes(member.id)&&!denied.has(member.id)));
  const eligible=requested.filter(id=>!denied.has(id));
  if(!eligible.length){setMemberLoading(false);return;}
  setMemberLoading(true);
  withReadTimeout(getUsersByIds(eligible,{onIncomplete:()=>{if(alive&&current(key))setMemberError(true);}}),10000).then(rows=>{
   if(alive&&current(key))setMembers(rows.filter(member=>eligible.includes(member.id)));
  }).catch(()=>{if(alive&&current(key))setMemberError(true);}).finally(()=>{if(alive&&current(key))setMemberLoading(false);});
  return()=>{alive=false;};
 },[ids,attempt,blockedKey]);
 useEffect(()=>{const online=()=>retryMembers(n=>n+1);window.addEventListener("online",online);return()=>window.removeEventListener("online",online);},[]);
 const term=query.trim().replace(/^@/,"").slice(0,100);
 useEffect(()=>{let alive=true;const key=identity.current;setResults([]);setFailed(false);if(term.length<2){setSearching(false);return;}setSearching(true);const timer=setTimeout(()=>withReadTimeout(searchPeople(term),10000).then(r=>{if(alive&&current(key)){if(!Array.isArray(r?.data?.results))throw Error("Invalid search response");setResults(r.data.results);setResultTerm(term);}}).catch(()=>{if(alive&&current(key)){setFailed(true);setResultTerm(term);}}).finally(()=>{if(alive&&current(key))setSearching(false);}),300);return()=>{alive=false;clearTimeout(timer);};},[term,blockedKey,attempt]);
 async function change(id,add){
  if(lock.current||!owner||!deviceAccountActive(user?.id))return;if(add&&blocked.has(id))return;lock.current=true;setBusy(true);setSaveError("");const key=identity.current;
  try{const saved=await savePlaylistInvitation(playlistDatabase,playlist.id,id,add,user.id);if(!current(key))return;onSaved({...playlist,...saved});window.dispatchEvent(new Event("playlists:changed"));setQuery("");toast({title:add?"Collaborator added":"Collaborator removed"});}
  catch(e){if(current(key))setSaveError(e.response?.data?.error||e.message||"Couldn’t update collaborators. Please retry.");}
  finally{lock.current=false;if(current(key))setBusy(false);}
 }
 const selectedIds=JSON.parse(ids),resolvedSearch=resultTerm===term,memberMap=new Map(members.filter(m=>!blocked.has(m.id)).map(m=>[m.id,m])),eligibleResults=(resolvedSearch?results:[]).filter(m=>m.id!==playlist.creator_id&&!selectedIds.includes(m.id)&&!blocked.has(m.id));
 if(!owner||!deviceAccountActive(user?.id))return null;
 return <Dialog open onOpenChange={open=>{if(!open&&!lock.current)onClose?.();}}><DialogContent className="playlist-collaborators-dialog">
  <DialogHeader><DialogTitle>Collaborators</DialogTitle><DialogDescription>Choose who can add, remove, and reorder songs in {playlist.name}.</DialogDescription></DialogHeader>
  <div className="playlist-collaborator-panel space-y-3"><p className="text-sm text-muted-foreground">Invited listeners can add, remove and reorder songs when collaboration is available. Only you can manage the playlist and invitations.</p>
   {saveError&&<p className="playlist-collaborator-error" role="alert">{saveError}</p>}
   <div className="flex items-center justify-between text-xs text-muted-foreground"><span>Collaborators</span><span>{selectedIds.length} / 30</span></div>
   {memberError&&<p role="status" className="text-sm">Some names are temporarily unavailable. Access can still be removed.</p>}
   {memberLoading&&<p role="status" className="text-sm text-muted-foreground">Loading collaborator names…</p>}
   {!selectedIds.length&&<p className="text-sm text-muted-foreground">Only you can edit this playlist.</p>}
   {selectedIds.map((id,i)=>{const m=memberMap.get(id),name=m?.display_name||m?.full_name||m?.username||((memberLoading&&!blocked.has(id)?"Loading listener ":"Unavailable listener ")+(i+1));return <div key={id} className="flex items-center gap-3 min-h-12">{m?<Avatar user={m} size={32}/>:<span className="w-8 h-8 grid place-items-center rounded-full bg-muted" aria-hidden="true"><UserRound size={16}/></span>}<span className="flex-1 min-w-0 truncate text-sm">{name}</span><button type="button" disabled={busy||memberLoading&&!m&&!blocked.has(id)} onClick={()=>change(id,false)} aria-label={"Remove "+name} className="w-11 h-11 grid place-items-center rounded-full hover:bg-foreground/5"><X size={16}/></button></div>;})}
   <input className="w-full border bg-background rounded-xl px-3 py-3 text-sm" placeholder="Find a listener by name" aria-label="Search for collaborators" value={query} maxLength={100} disabled={busy||selectedIds.length>=30} onChange={e=>{setQuery(e.target.value);setResults([]);setResultTerm("");setFailed(false);}}/>
   {selectedIds.length>=30?<p role="status" className="text-sm text-muted-foreground">This playlist has reached its collaborator limit.</p>:term.length<2?<p className="text-sm text-muted-foreground">Type at least two characters.</p>:searching||!resolvedSearch?<p role="status" className="text-sm text-muted-foreground">Finding listeners…</p>:failed?<p role="status" className="text-sm">Search is temporarily unavailable. It will recover when you reconnect.</p>:!eligibleResults.length?<p role="status" className="text-sm text-muted-foreground">No available listeners match.</p>:null}
   {resolvedSearch&&!searching&&!failed&&selectedIds.length<30&&eligibleResults.map(m=><button key={m.id} type="button" disabled={busy} onClick={()=>change(m.id,true)} className="w-full min-h-11 flex gap-3 items-center py-3 text-sm" aria-label={"Invite "+(m.display_name||m.username||"Listener")}><Avatar user={m} size={32}/><span className="flex-1 text-left truncate">{m.display_name||m.username||"Listener"}</span><Plus size={17}/></button>)}</div>
 </DialogContent></Dialog>;
}
