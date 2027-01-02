import "./profile-edit-controls.css";
import ProfileMotionEditor from "./ProfileMotionEditor";
import {isMotionFile,PROFILE_MEDIA_ACCEPT} from "@/lib/profileMotion";
import ProfileImageEditor from "./ProfileImageEditor";
import {useCoverUrl} from "@/hooks/useCoverUrl";
import ProfileMarketplace from "./ProfileMarketplace";
import {useAuth} from "@/lib/AuthContext";
import NoteStickers from "./NoteStickers";
import {createPortal} from "react-dom";
import {useEffect,useRef,useState} from "react";
import {Camera,Loader2} from "lucide-react";
import Avatar from "@/components/Avatar";
import {PetEggButton} from "@/components/pet/PetCompanion";

/** One frame for both uploaded images and initials, with an accessible upload control. */
export default function ProfileAvatar({user,editing=false,busy=false,onUpload,onMotionUpload,onSelect,onSelectBanner,active=true,onView,gallery,setGallery}){
 const {user:viewer}=useAuth();
 const owner=user?.user_id||user?.id;
 const input=useRef(null),frame=useRef(null);
 const [bubble,setBubble]=useState(null);
 useEffect(()=>{
  const host=frame.current?.closest(".profile-avatar-notes");
  if(!host||editing||!active){setBubble(null);return}
  // Notes load asynchronously and the bubble is removed when a note expires.
  const locate=()=>setBubble(host.querySelector("button.public-note-avatar-bubble"));
  locate();
  const observer=new MutationObserver(locate);
  observer.observe(host,{childList:true,subtree:true});
  return ()=>observer.disconnect();
 },[owner,editing,active]);
 const [file,setFile]=useState(null),[error,setError]=useState("");
 const source=useCoverUrl(user?.avatar_url);
 async function editPhoto(){try{const response=await fetch(source);if(!response.ok)throw Error();const blob=await response.blob();setFile(new File([blob],"profile-photo",{type:blob.type}));setGallery(null);setError("");}catch{setError("Couldn’t open this photo. Upload the original to adjust its crop.");}}
 return <div ref={frame} className="profile-avatar-frame relative shrink-0">
  <Avatar user={user} showBadge={false} size={96} className="profile-desktop-avatar" motion active={active}/>
  {!editing && active && owner && viewer?.id && bubble && createPortal(<NoteStickers key={viewer.id+":"+owner} owner={owner} viewer={viewer.id}/>,bubble)}
  {!editing && onView && <button type="button" className="profile-avatar-view-trigger" aria-label={"View " + (user?.display_name || user?.full_name || "user") + " profile media"} onClick={onView} />}
  {!editing&&active&&owner===viewer?.id&&<PetEggButton key={owner} uid={owner}/>}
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