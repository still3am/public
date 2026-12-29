import {useEffect,useRef,useState} from "react";
import {canPriorityWakeNova,novaDraft,queueNovaMessage} from "@/lib/novaInbox";
const MAX_BYTES=5*1024*1024;
const TYPES=new Set(["image/png","image/jpeg","image/webp"]);
export function validNovaScreenshot(file){return Boolean(file&&TYPES.has(file.type)&&file.size>0&&file.size<=MAX_BYTES);}
export function screenshotMailURL(id){return "mailto:nova.public@dotmail.com?subject="+encodeURIComponent("PUBLIC NOVA WAKE SCREENSHOT "+id)+"&body="+encodeURIComponent("Please review the attached PUBLIC screenshot and reply in PUBLIC.\n\nAttach the image before sending.");}
export default function NovaScreenshot({user,assist,db,isCurrent,close,onQueued}){
 const [file,setFile]=useState(null),[url,setURL]=useState(""),[caption,setCaption]=useState(""),[request,setRequest]=useState(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const mounted=useRef(true),pending=useRef(null);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>{if(!file){setURL("");return;}const local=URL.createObjectURL(file);setURL(local);return()=>URL.revokeObjectURL(local);},[file]);
 function select(selected){if(!validNovaScreenshot(selected)){setError("Choose a PNG, JPEG or WebP screenshot up to 5 MB.");return;}if(request)return;setError("");setFile(selected);}
 async function capture(){
  if(busy||request||!assist.pathname)return;
  setBusy(true);setError("");
  try{
   const {default:html2canvas}=await import("html2canvas");
   if(!mounted.current||!isCurrent())return;
   const w=Math.max(1,window.innerWidth),h=Math.max(1,window.innerHeight),scale=Math.min(1,1600/Math.max(w,h));
   const canvas=await html2canvas(document.body,{x:window.scrollX,y:window.scrollY,width:w,height:h,scrollX:window.scrollX,scrollY:window.scrollY,windowWidth:w,windowHeight:h,scale,allowTaint:false,useCORS:false,logging:false,imageTimeout:3000,removeContainer:true,ignoreElements:element=>Boolean(element.matches?.(".nova-melody-root,script,iframe,video,input,textarea,[data-nova-private],[data-html2canvas-ignore]"))});
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",.87));
   if(!blob)throw Error("Could not render this page.");
   if(mounted.current&&isCurrent())select(new File([blob],"PUBLIC-page.jpg",{type:"image/jpeg"}));
  }catch{if(mounted.current)setError("This page could not be rendered. Choose a device screenshot instead.");}
  finally{if(mounted.current)setBusy(false);}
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
  const subject="PUBLIC NOVA WAKE SCREENSHOT "+request.id;const payload={files:[file],title:subject,text:subject+"\nPlease review this PUBLIC screenshot and reply in PUBLIC. Recipient: nova.public@dotmail.com"};
  try{if(!navigator.canShare?.(payload))throw Error("File share unavailable");await navigator.share(payload);}
  catch(e){if(e?.name!=="AbortError")setError("Use Save image, then Email and attach the saved image.");}
 }
 let canShare=false;try{canShare=Boolean(file&&navigator.canShare?.({files:[file]}));}catch{}
 return <div className="nova-assist-card" role="group" aria-label="Share PUBLIC screenshot"><p>Screenshot</p><small>{request?"Share via Mail to nova.public@dotmail.com. Keep the subject unchanged.":"Preview this PUBLIC page or choose a device screenshot. Page preview may omit artwork and video. Nothing is sent until you share."}</small>
  {!request&&<><input aria-label="Choose screenshot" type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>select(e.target.files?.[0])} disabled={busy}/><button type="button" disabled={busy||!assist.pathname} onClick={capture}>{busy?"Preparing…":"Capture PUBLIC"}</button></>}
  {request&&<small className="nova-shot-subject">PUBLIC NOVA WAKE SCREENSHOT {request.id}</small>}{url&&<div className="nova-shot-preview"><img src={url} alt="Screenshot preview"/></div>}
  {!request&&canPriorityWakeNova(user)&&<input aria-label="Optional screenshot description" placeholder="What should I look at?" maxLength={1000} value={caption} onChange={e=>setCaption(e.target.value)} disabled={busy||Boolean(pending.current)} />}
  {error&&<small className="nova-shot-error" role="alert">{error}</small>}
  <div><button type="button" onClick={close}>{request?"Done":"Cancel"}</button>{!request?canPriorityWakeNova(user)?<button type="button" onClick={prepare} disabled={!file||busy}>Prepare share</button>:null:<>{url&&<a className="nova-assist-link" href={url} download={file?.name||"PUBLIC-screenshot.jpg"}>Save image</a>}<a className="nova-assist-link" href={screenshotMailURL(request.id)}>Email</a>{canShare&&<button type="button" onClick={share}>Share image</button>}</>}</div>
 </div>;
}
