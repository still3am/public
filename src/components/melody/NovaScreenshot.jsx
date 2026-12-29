import {useEffect,useRef,useState} from "react";
import {canPriorityWakeNova,novaDraft,queueNovaMessage} from "@/lib/novaInbox";
const MAX_BYTES=5*1024*1024;
const TYPES=new Set(["image/png","image/jpeg","image/webp"]);
export function validNovaScreenshot(file){return Boolean(file&&TYPES.has(file.type)&&file.size>0&&file.size<=MAX_BYTES);}
export function screenshotMailURL(id){return "mailto:nova.public@dotmail.com?subject="+encodeURIComponent("PUBLIC NOVA WAKE SCREENSHOT "+id)+"&body="+encodeURIComponent("Please review the attached PUBLIC screenshot and reply in PUBLIC.\n\nAttach the image before sending.");}
export default function NovaScreenshot({user,assist,db,isCurrent,close,onQueued}){
 const [file,setFile]=useState(null),[url,setURL]=useState(""),[caption,setCaption]=useState(""),[request,setRequest]=useState(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const mounted=useRef(true),pending=useRef(null),captureRef=useRef(null);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;captureRef.current?.getTracks().forEach(t=>t.stop());};},[]);
 useEffect(()=>{if(!file){setURL("");return;}const local=URL.createObjectURL(file);setURL(local);return()=>URL.revokeObjectURL(local);},[file]);
 function select(selected){if(!validNovaScreenshot(selected)){setError("Choose a PNG, JPEG or WebP screenshot up to 5 MB.");return;}if(request)return;setError("");setFile(selected);}
 async function capture(){
  if(busy||request||!navigator.mediaDevices?.getDisplayMedia)return;
  setBusy(true);setError("");let stream=null,video=null;
  try{stream=await navigator.mediaDevices.getDisplayMedia({video:{displaySurface:"browser"},audio:false,preferCurrentTab:true});captureRef.current=stream;const track=stream.getVideoTracks()[0];
   if(!mounted.current||track?.getSettings().displaySurface!=="browser")throw Error("Choose the PUBLIC browser tab.");
   video=document.createElement("video");video.srcObject=stream;video.muted=true;await video.play();if(!video.videoWidth||!video.videoHeight)throw Error("No frame captured.");
   const scale=Math.min(1,1600/Math.max(video.videoWidth,video.videoHeight)),canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(video.videoWidth*scale));canvas.height=Math.max(1,Math.round(video.videoHeight*scale));const context=canvas.getContext("2d");if(!context)throw Error("Can't capture a frame.");context.drawImage(video,0,0,canvas.width,canvas.height);
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",.87));if(!blob)throw Error("No image created.");
   if(mounted.current)select(new File([blob],"PUBLIC-screenshot.jpg",{type:"image/jpeg"}));
  }catch(e){if(mounted.current&&e?.name!=="NotAllowedError")setError(e?.message||"Capture unavailable. Choose a screenshot instead.");}
  finally{stream?.getTracks().forEach(t=>t.stop());captureRef.current=null;if(video){video.pause();video.srcObject=null;}if(mounted.current)setBusy(false);}
 }
 async function prepare(){
  if(busy||request||!validNovaScreenshot(file)||!isCurrent()||!canPriorityWakeNova(user))return;
  setBusy(true);setError("");
  try{const text=caption.trim()||"Please review my PUBLIC screenshot.",draft=pending.current||novaDraft(text,user.id,crypto.randomUUID(),assist.pathname,{assistSessionId:assist.session?.id,viewport:assist.viewport,screenshotExpected:true});pending.current=draft;
    const saved=await queueNovaMessage({db,draft,isCurrent:()=>mounted.current&&isCurrent()&&canPriorityWakeNova(user)});
    if(mounted.current&&isCurrent()&&saved?.id){setRequest(saved);onQueued(saved);}
  }catch{if(mounted.current)setError("Couldn't confirm the request. Try again; your image remains on this device.");}
  finally{if(mounted.current)setBusy(false);}
 }
 async function share(){
  if(!request||!validNovaScreenshot(file)||!isCurrent())return;
  const payload={files:[file],title:"PUBLIC NOVA WAKE SCREENSHOT "+request.id,text:"Please review this PUBLIC screenshot and reply in PUBLIC. Recipient: nova.public@dotmail.com"};
  try{if(!navigator.canShare?.(payload))throw Error("File share unavailable");await navigator.share(payload);}
  catch(e){if(e?.name!=="AbortError")setError("Use Save image, then Email and attach the saved image.");}
 }
 const canShare=Boolean(file&&navigator.canShare?.({files:[file]}));
 return <div className="nova-assist-card" role="group" aria-label="Share PUBLIC screenshot"><p>Screenshot</p><small>{request?"Share via Mail to nova.public@dotmail.com. Keep the subject unchanged.":"Choose or capture an image. Preview it first; only send what you want NOVA to see."}</small>
  {!request&&<><input aria-label="Choose screenshot" type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>select(e.target.files?.[0])} disabled={busy}/>{Boolean(navigator.mediaDevices?.getDisplayMedia)&&<button type="button" disabled={busy} onClick={capture} title="Choose the PUBLIC browser tab only">Capture tab</button>}</>}
  {url&&<div className="nova-shot-preview"><img src={url} alt="Screenshot preview"/></div>}
  {!request&&<input aria-label="Optional screenshot description" placeholder="What should I look at?" maxLength={1000} value={caption} onChange={e=>setCaption(e.target.value)} disabled={busy||Boolean(pending.current)} />}
  {error&&<small className="nova-shot-error" role="alert">{error}</small>}
  <div><button type="button" onClick={close}>{request?"Done":"Cancel"}</button>{!request?<button type="button" onClick={prepare} disabled={!file||busy}>Prepare share</button>:<>{url&&<a className="nova-assist-link" href={url} download={file?.name||"PUBLIC-screenshot.jpg"}>Save image</a>}<a className="nova-assist-link" href={screenshotMailURL(request.id)}>Email</a>{canShare&&<button type="button" onClick={share}>Share image</button>}</>}</div>
 </div>;
}
