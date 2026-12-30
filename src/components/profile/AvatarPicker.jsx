import GalleryContribute from "./GalleryContribute";
import GiphyPicker from "./GiphyPicker";
import {useAuth} from "@/lib/AuthContext";
import {useAvatarGallery} from "@/hooks/useAvatarGallery";
import {useState} from "react";
import {Upload,Check,X} from "lucide-react";
import {AVATAR_PRESETS} from "@/lib/avatarPresets";
import Avatar from "@/components/Avatar";
import "./avatar-picker.css";
import "./marketplace-dialog.css";
export default function AvatarPicker({user,busy=false,onClose,onSelect,onUpload,onEditPhoto,error,allowMotion=false,onOpenGiphy,onGiphySelect,backgroundMode=false}){
 const {user:viewer}=useAuth();
 const {avatars:sharedAvatars,loading,error:galleryError,deleting,remove}=useAvatarGallery();
 const avatars=[...(!backgroundMode&&viewer?.id&&viewer.id===user?.id?AVATAR_PRESETS.filter(item=>item.ownerId===viewer.id):[]),...sharedAvatars];
 const [pendingDelete,setPendingDelete]=useState(null);
 const [selected,setSelected]=useState(user?.avatar_url||""),[showGiphy,setShowGiphy]=useState(false),[selectedGiphy,setSelectedGiphy]=useState(null);
 const [category,setCategory]=useState(AVATAR_PRESETS.some(item=>item.url===user?.avatar_url&&(item.gifUrl||item.videoUrl))?"gifs":"pfp");
 const visibleAvatars=avatars.filter(item=>category==="gifs"?!!(item.gifUrl||item.videoUrl):!(item.gifUrl||item.videoUrl));
 const chosen=AVATAR_PRESETS.find(item=>item.url===selected);
 return <div className="public-avatar-picker marketplace-inner">
 <div className="sr-only">{allowMotion?"Choose a gallery avatar or upload a photo, short video or GIF.":"Choose a gallery avatar or upload your own photo."}</div>
 <div className="avatar-picker-preview"><Avatar showBadge={false} user={{...user,avatar_url:selected,avatar_preset:"",avatar_video_url:selectedGiphy?.videoUrl||(selected===user?.avatar_url?user?.avatar_video_url:""),avatar_gif_url:selectedGiphy?.gifUrl||(selected===user?.avatar_url?user?.avatar_gif_url:"")}} size={100} motion/><div><strong>{chosen?.name||(selected?(selected===user?.avatar_url&&user?.avatar_video_url?"Your video":selected===user?.avatar_url&&user?.avatar_gif_url?"Your GIF":"Your photo"):"Default avatar")}</strong><p>Made to fit your circle.</p></div></div>
 {!backgroundMode&&<button type="button" className="avatar-picker-upload" disabled={busy} onClick={onUpload}><Upload size={18}/><span>{allowMotion?"Upload photo, video or GIF":"Upload a photo"}<small>{allowMotion?"10-second loops · video up to 25 MB · images up to 10 MB":"Choose an image from your device · up to 10 MB"}</small></span></button>}
 {(allowMotion||backgroundMode)&&<button type="button" className="avatar-picker-upload" disabled={busy} onClick={()=>onOpenGiphy?onOpenGiphy():setShowGiphy(true)}><span>Find a GIF on GIPHY<small>{backgroundMode?"Use it as this conversation’s background":"Use it as your avatar and add it to the Marketplace"}</small></span></button>}
 {!backgroundMode&&onEditPhoto&&!user?.avatar_video_url&&!user?.avatar_gif_url&&selected===user?.avatar_url&&selected&&!chosen&&<button type="button" className="avatar-picker-upload" disabled={busy} onClick={onEditPhoto}>Adjust current photo</button>}
 {selectedGiphy&&<p className="text-xs text-muted-foreground">Powered by GIPHY{selectedGiphy.creatorName?" · "+selectedGiphy.creatorName:""}</p>}
 {(error||galleryError)&&<p role="alert" className="profile-editor-error">{error||galleryError}</p>}
 <div className="avatar-picker-categories" role="group" aria-label="Avatar categories">{[{id:"pfp",label:"PFP Boys"},{id:"gifs",label:"GIFs & clips"}].map(tab=><button key={tab.id} type="button" aria-pressed={category===tab.id} aria-controls="avatar-picker-results" disabled={busy||!!deleting} onClick={()=>{setCategory(tab.id);setPendingDelete(null);}}>{tab.label}<span>{avatars.filter(item=>tab.id==="gifs"?!!(item.gifUrl||item.videoUrl):!(item.gifUrl||item.videoUrl)).length}</span></button>)}</div>
 {loading&&<p role="status">Loading avatars…</p>}
 {!loading&&!galleryError&&!visibleAvatars.length&&<p className="avatar-picker-empty" role="status">{category==="gifs"?"No GIFs or clips available yet.":"No PFP Boys available right now."}</p>}
 {pendingDelete&&<div className="avatar-delete-confirm"><p>Delete {pendingDelete.name} from everyone’s gallery? Existing profile images will stay.</p><button type="button" disabled={!!deleting} onClick={()=>setPendingDelete(null)}>Cancel</button><button type="button" disabled={!!deleting||busy} onClick={async()=>{const item=pendingDelete;if(await remove(item.id)){setPendingDelete(null);}}}>{deleting?"Deleting…":"Delete avatar"}</button></div>}
 <div id="avatar-picker-results" className="avatar-picker-grid" role="group" aria-label={category==="gifs"?"GIF and clip avatars":"PFP Boys avatars"}>{visibleAvatars.map(item=><div className="avatar-gallery-item" key={item.id}><button type="button" key={item.id} disabled={busy} aria-label={"Choose "+item.name+" avatar"} aria-pressed={selected===item.url} onClick={()=>{setSelected(item.url);setSelectedGiphy(item.source==="giphy"||item.gifUrl||item.videoUrl?{...item}:null);}}><span className="avatar-picker-thumb"><Avatar showBadge={false} user={{avatar_url:item.url,avatar_gif_url:item.gifUrl||"",avatar_video_url:item.videoUrl||""}} size="100%" motion active={false}/>{selected===item.url&&<span className="avatar-picker-check"><Check size={14}/></span>}</span><strong>{item.name}</strong>{item.source==="giphy"&&<small>GIPHY{item.creatorName?" · "+item.creatorName:""}</small>}</button>{viewer?.role==="admin"&&!item.ownerId&&<span className="avatar-gallery-controls"><button type="button" className="avatar-gallery-delete" aria-label={"Delete "+item.name+" avatar"} disabled={busy||!!deleting} onClick={()=>setPendingDelete(item)}><X size={13} strokeWidth={2} aria-hidden="true"/></button></span>}</div>)}</div>
 <button type="button" disabled={busy} className="avatar-picker-initials" aria-pressed={!selected} onClick={()=>{setSelected("");setSelectedGiphy(null);}}>Use default avatar</button>
 <div className="avatar-picker-footer"><button type="button" disabled={busy} onClick={onClose}>Cancel</button><button type="button" className="avatar-picker-confirm" disabled={busy} onClick={()=>onSelect(selectedGiphy||selected)}>{backgroundMode?"Use as background":`Use ${chosen?"avatar":selected?(selected===user?.avatar_url&&(user?.avatar_video_url||user?.avatar_gif_url)?"animation":"photo"):"default avatar"}`}</button></div>
 <p className="avatar-picker-hint">{backgroundMode?"Your selection will appear for both people in this conversation.":<>{chosen?.credit||"Artwork by mu.staffa · supplied by PUBLIC."}<br/>Your choice is applied when you save your profile changes.</>}</p>
 {showGiphy&&<GiphyPicker kind="avatar" disabled={busy} onClose={()=>setShowGiphy(false)} onSelect={item=>{if(onGiphySelect){onGiphySelect(item);return;}setSelected(item.gifUrl);setSelectedGiphy(item);setCategory("gifs");setShowGiphy(false);}}/>}
 {!backgroundMode&&<GalleryContribute kind="avatar"/>}
 </div>;
}