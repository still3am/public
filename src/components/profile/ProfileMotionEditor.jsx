import {useEffect,useRef,useState} from "react";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import {prepareProfileMotion,profileMotionSeconds} from "@/lib/profileMotion";
import ProfileMedia from "@/components/ProfileMedia";
import "./profile-upgrades.css";
export default function ProfileMotionEditor({file,kind="avatar",onApply,onClose}) {
  const [prepared,setPrepared]=useState(null),[error,setError]=useState(""),[busy,setBusy]=useState(false),[tab,setTab]=useState("mobile");
  const lock=useRef(false),aliveRef=useRef(true);
  useEffect(()=>{aliveRef.current=true;return()=>{aliveRef.current=false;};},[]);
  const [urls,setUrls]=useState(null);
  useEffect(()=>{let alive=true,urls;setPrepared(null);setUrls(null);setError("");
    prepareProfileMotion(file,kind).then(result=>{if(!alive)return;urls={source:URL.createObjectURL(result.file),poster:URL.createObjectURL(result.poster)};setUrls(urls);setPrepared(result);}).catch(e=>{if(alive)setError(e.message);});
    return()=>{alive=false;if(urls){URL.revokeObjectURL(urls.source);URL.revokeObjectURL(urls.poster);}};
  },[file,kind]);
  async function apply(){if(!prepared||lock.current)return;lock.current=true;setBusy(true);setError("");
    try{if(await onApply(prepared)===false)throw Error("The upload did not finish. Your preview is still here; try again.");if(aliveRef.current)onClose();}
    catch(e){if(aliveRef.current)setError(e.message||"Could not upload.");}finally{lock.current=false;if(aliveRef.current)setBusy(false);}
  }
  return <Dialog open onOpenChange={open=>{if(!open&&!lock.current)onClose();}}><DialogContent className="profile-image-editor" onEscapeKeyDown={e=>{if(lock.current)e.preventDefault();}} onPointerDownOutside={e=>{if(busy)e.preventDefault();}}>
    <DialogHeader><DialogTitle>{kind==="banner"?"Bring your banner to life":"A little motion. All you."}</DialogTitle><DialogDescription>Videos and GIF loops up to {profileMotionSeconds(kind)} seconds. Previews play silently.{kind === "avatar" ? " Visitors can open your avatar clip to play its original audio." : ""} Apply here, then save your profile.</DialogDescription></DialogHeader>
    {kind==="banner"&&<div className="profile-crop-tabs" aria-label="Banner preview">{["mobile","desktop"].map(value=><button key={value} type="button" aria-pressed={tab===value} disabled={busy} onClick={()=>setTab(value)}>{value==="mobile"?"Mobile":"Desktop"}</button>)}</div>}
    <div className={"profile-crop-stage "+(kind==="avatar"?"is-circle":"")} style={{aspectRatio:kind==="avatar"?1:tab==="desktop"?4.5:1.85}}>
      {prepared&&urls?<ProfileMedia src={urls.poster} gifSrc={prepared.type==="gif"?urls.source:""} videoSrc={prepared.type==="video"?urls.source:""} style={{width:"100%",height:"100%"}}/>:<p role="status" className="profile-crop-placeholder">{error?"Preview unavailable":"Preparing preview…"}</p>}
    </div>
    {prepared&&<p className="text-xs text-muted-foreground">{prepared.type==="gif"?"Animated GIF":"Video clip"} · {prepared.duration.toFixed(1)} sec · {(file.size/1024/1024).toFixed(1)} MB</p>}
    {error&&<p role="alert" className="profile-editor-error">{error}</p>}
    <div className="profile-crop-footer"><button type="button" disabled={busy} onClick={onClose}>Cancel</button><button type="button" disabled={!prepared||busy} onClick={apply}>{busy?"Uploading…":"Apply to draft"}</button></div>
  </DialogContent></Dialog>;
}
