import "./profile-edit-controls.css";
import ProfileMotionEditor from "./ProfileMotionEditor";
import {isMotionFile,PROFILE_MEDIA_ACCEPT} from "@/lib/profileMotion";
import ProfileImageEditor from "./ProfileImageEditor";
import {useCoverUrl} from "@/hooks/useCoverUrl";
import ProfileMarketplace from "./ProfileMarketplace";
import {useAuth} from "@/lib/AuthContext";
import {base44,publicNoteDatabase} from "@/api/base44Client";
import {requestPublicNote} from "@/lib/publicNoteActions";
import {useEffect,useRef,useState} from "react";
import {Camera,Loader2} from "lucide-react";
import Avatar from "@/components/Avatar";

function topReactions(result){
 const seen=new Set();
 return [...(result?.counts||[])].filter(item=>item?.count>0&&typeof item.emoji==="string"&&item.emoji.trim())
  .sort((a,b)=>b.count-a.count)
  .filter(({emoji})=>!seen.has(emoji)&&seen.add(emoji)).slice(0,3);
}

function NoteStickers({owner,viewer}){
 const [items,setItems]=useState([]);
 useEffect(()=>{
  let version=0,timer,key="",last=0,closed=false;
  async function refresh(saved=undefined){
   if(closed)return;
   last=Date.now();
   const run=++version;
   try{
    const note=saved===undefined?await requestPublicNote(base44,"readNote",[owner],publicNoteDatabase):saved;
    if(closed||run!==version)return;
    clearTimeout(timer);
    const ttl=Date.parse(note?.expires_at)-Date.now();
    const next=note?.id&&ttl>0?JSON.stringify([note.id,note.expires_at]):"";
    if(next!==key)setItems([]);
    key=next;
    if(!key)return;
    timer=setTimeout(()=>{version++;key="";setItems([])},Math.min(ttl,2147483647));
    const data=await requestPublicNote(base44,"noteReactions",[owner,key]);
    if(!closed&&run===version)setItems(topReactions(data));
   }catch{if(!closed&&run===version)setItems([])}
  }
  function changed({detail}){
   if(detail?.userId===owner)refresh(detail.note);
  }
  function reacted({detail}){
   if(detail?.owner!==owner||detail.viewer!==viewer)return;
   if(!key){refresh();return}
   if(detail.key===key){version++;setItems(topReactions(detail.data))}
  }
  function resume(){
   if(document.visibilityState==="visible"&&Date.now()-last>5000)refresh();
  }
  refresh();
  window.addEventListener("public-notes:changed",changed);
  window.addEventListener("public-notes:reacted",reacted);
  document.addEventListener("visibilitychange",resume);
  window.addEventListener("focus",resume);
  return ()=>{
   closed=true;clearTimeout(timer);
   window.removeEventListener("public-notes:changed",changed);
   window.removeEventListener("public-notes:reacted",reacted);
   document.removeEventListener("visibilitychange",resume);
   window.removeEventListener("focus",resume);
  };
 },[owner,viewer]);
 if(!items.length)return null;
 return <span className="pm-note-stickers" role="img" aria-label={"Note reactions, "+items.map(r=>r.emoji+" "+r.count).join(", ")}>
  {items.map(({emoji})=><span key={emoji} aria-hidden="true">{emoji}</span>)}
 </span>;
}

/** One frame for both uploaded images and initials, with an accessible upload control. */
export default function ProfileAvatar({user,editing=false,busy=false,onUpload,onMotionUpload,onSelect,onSelectBanner,active=true,onView,gallery,setGallery}){
 const {user:viewer}=useAuth();
 const input=useRef(null);
 const [file,setFile]=useState(null),[error,setError]=useState("");
 const source=useCoverUrl(user?.avatar_url);
 async function editPhoto(){try{const response=await fetch(source);if(!response.ok)throw Error();const blob=await response.blob();setFile(new File([blob],"profile-photo",{type:blob.type}));setGallery(null);setError("");}catch{setError("Couldn’t open this photo. Upload the original to adjust its crop.");}}
 return <div className="profile-avatar-frame relative shrink-0">
  <Avatar user={user} showBadge={false} size={96} className="profile-desktop-avatar" motion active={active}/>
  {!editing && active && user?.id && viewer?.id && <NoteStickers key={viewer.id+":"+user.id} owner={user.id} viewer={viewer.id}/>}
  {!editing && onView && <button type="button" className="profile-avatar-view-trigger" aria-label={"View " + (user?.display_name || user?.full_name || "user") + " profile media"} onClick={onView} />}
  {editing&&<>
   <button type="button" aria-label={busy?"Uploading profile image":"Choose profile image"} disabled={busy} onClick={()=>setGallery("avatars")} className="profile-edit-circle profile-avatar-upload absolute bottom-1 right-1 w-10 h-10 rounded-full bg-foreground text-background grid place-items-center border-2 border-card shadow-sm disabled:opacity-60" title="Change profile image">
    {busy?<Loader2 size={16} className="animate-spin"/>:<Camera size={17}/>}
   </button>
   {gallery&&<ProfileMarketplace kind={gallery} user={user} busy={busy} allowMotion={!!onMotionUpload} error={error} onClose={()=>setGallery(null)} onSelectAvatar={value=>onSelect?.(value)} onSelectBanner={onSelectBanner} onEditPhoto={editPhoto} onAvatarUpload={()=>{setGallery(null);input.current?.click();}}/>}
   {file&&(isMotionFile(file)&&onMotionUpload?<ProfileMotionEditor file={file} onClose={()=>setFile(null)} onApply={onMotionUpload}/>:<ProfileImageEditor file={file} onClose={()=>setFile(null)} onApply={files=>onUpload?.(files.avatar)}/>)}
   <input ref={input} disabled={busy} type="file" accept={onMotionUpload?PROFILE_MEDIA_ACCEPT:"image/*"} className="hidden" aria-label="Profile image file" onChange={event=>{const file=event.target.files?.[0];event.target.value="";if(file)setFile(file);}}/>
  </>}
 </div>;
}