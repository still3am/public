import {useEffect,useRef,useState} from "react";
import {canPriorityWakeNova,novaDraft,queueNovaMessage} from "@/lib/novaInbox";
const MAX_BYTES=5*1024*1024;
const TYPES=new Set(["image/png","image/jpeg","image/webp"]);
export function validNovaScreenshot(file){return Boolean(file&&TYPES.has(file.type)&&file.size>0&&file.size<=MAX_BYTES);}
export default function NovaScreenshot({user,assist,db,isCurrent,close,onQueued}){
 const [file,setFile]=useState(null),[url,setURL]=useState(""),[caption,setCaption]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const mounted=useRef(true),pending=useRef(null),privateFile=useRef(null);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>{if(!file){setURL("");return;}const local=URL.createObjectURL(file);setURL(local);return()=>URL.revokeObjectURL(local);},[file]);
 function select(selected){if(!validNovaScreenshot(selected)){setError("Choose a PNG, JPEG or WebP screenshot up to 5 MB.");return;}if(pending.current||privateFile.current)return;setError("");setFile(selected);}
 async function capture(){
  if(busy||pending.current||privateFile.current||!assist.pathname)return;
  setBusy(true);setError("");
  try{
   const {default:html2canvas}=await import("html2canvas");
   if(!mounted.current||!isCurrent())return;
   const w=Math.max(1,window.innerWidth),h=Math.max(1,window.innerHeight),scale=Math.min(1,1600/Math.max(w,h));
   const canvas=await html2canvas(document.body,{x:window.scrollX,y:window.scrollY,width:w,height:h,scrollX:window.scrollX,scrollY:window.scrollY,windowWidth:w,windowHeight:h,scale,allowTaint:false,useCORS:false,logging:false,imageTimeout:3000,removeContainer:true,ignoreElements:element=>{if(element.matches?.(".nova-melody-root,script,iframe,video,input,textarea,[data-nova-private],[data-html2canvas-ignore]"))return true;if(element.matches?.("img,canvas,svg")){const box=element.getBoundingClientRect();return box.bottom<=0||box.top>=h||box.right<=0||box.left>=w;}return false;}});
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",.87));
   if(!blob)throw Error("Could not render this page.");
   if(mounted.current&&isCurrent())select(new File([blob],"PUBLIC-page.jpg",{type:"image/jpeg"}));
  }catch{if(mounted.current)setError("This page could not be rendered. Choose a device screenshot instead.");}
  finally{if(mounted.current)setBusy(false);}
 }
 async function sendImage(){
  if(busy||!validNovaScreenshot(file)||!isCurrent()||!canPriorityWakeNova(user))return;
  setBusy(true);setError("");
  try{
   const actor=await db.auth.me();
   if(!mounted.current||!isCurrent()||actor?.id!==user.id||!canPriorityWakeNova(actor))throw Error("Admin session changed.");
   const core=db.integrations?.Core;
   if(typeof core?.UploadPrivateFile!=="function"||typeof core?.CreateFileSignedUrl!=="function")throw Error("Private uploads unavailable.");
   if(!privateFile.current){const uploaded=await core.UploadPrivateFile({file});if(!uploaded?.file_uri)throw Error("Private upload not confirmed.");privateFile.current=uploaded.file_uri;}
   if(!mounted.current||!isCurrent())return;
   if(!pending.current){
    const result=await core.CreateFileSignedUrl({file_uri:privateFile.current,expires_in:3600});
    const safe=new URL(result?.signed_url||"");
    if(safe.protocol!=="https:"||safe.username||safe.password)throw Error("Private image link invalid.");
    const expires=new Date(Date.now()+55*60*1000).toISOString();
    pending.current=novaDraft(caption.trim()||"Please review my PUBLIC screenshot.",user.id,crypto.randomUUID(),assist.pathname,{assistSessionId:assist.session?.id,viewport:assist.viewport,screenshotExpected:true,screenshotURL:safe.href,screenshotExpiresAt:expires,screenshotMime:file.type});
   }
   const saved=await queueNovaMessage({db,draft:pending.current,isCurrent:()=>mounted.current&&isCurrent()&&canPriorityWakeNova(user)});
   if(mounted.current&&isCurrent()&&saved?.id){onQueued(saved);close();}
  }catch{if(mounted.current)setError("Private image upload isn't available right now. Send page details or save the image instead. No public upload was made.");}
  finally{if(mounted.current)setBusy(false);}
 }
 async function sendDetails(){
  if(busy||pending.current||!isCurrent()||!canPriorityWakeNova(user))return;
  setBusy(true);setError("");
  try{const details=caption.trim()||"Please inspect this PUBLIC page.",text=details+"\n\nPage report (no screenshot attached): "+(assist.pathname||"Unknown page")+" · "+assist.viewport;
    const draft=novaDraft(text,user.id,crypto.randomUUID(),assist.pathname,{assistSessionId:assist.session?.id,viewport:assist.viewport});
    const saved=await queueNovaMessage({db,draft,isCurrent:()=>mounted.current&&isCurrent()&&canPriorityWakeNova(user)});if(mounted.current&&isCurrent()&&saved?.id){onQueued(saved);close();}
  }catch{if(mounted.current)setError("Couldn’t send the page report. Try again.");}finally{if(mounted.current)setBusy(false);}
 }
 return <div className="nova-assist-card" role="group" aria-label="Share PUBLIC screenshot"><p>Screenshot</p><small>Capture or choose an image. Preview before sending privately. Image upload uses an available integration credit.</small>
  <input aria-label="Choose screenshot" type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>select(e.target.files?.[0])} disabled={busy||Boolean(pending.current)||Boolean(privateFile.current)}/><button type="button" disabled={busy||!assist.pathname||Boolean(pending.current)||Boolean(privateFile.current)} onClick={capture}>{busy?"Preparing…":"Capture PUBLIC"}</button>
  {url&&<div className="nova-shot-preview"><img src={url} alt="Screenshot preview"/></div>}
  {canPriorityWakeNova(user)&&<input aria-label="Optional screenshot description" placeholder="What should I look at?" maxLength={1000} value={caption} onChange={e=>setCaption(e.target.value)} disabled={busy||Boolean(pending.current)} />}
  {error&&<small className="nova-shot-error" role="alert">{error}</small>}
  <div><button type="button" onClick={close}>Cancel</button>{url&&<a className="nova-assist-link" href={url} download={file?.name||"PUBLIC-screenshot.jpg"}>Save</a>}{canPriorityWakeNova(user)&&<><button type="button" disabled={busy||Boolean(pending.current)} onClick={sendDetails}>Send page details</button><button type="button" disabled={!file||busy} onClick={sendImage}>Send screenshot</button></>}</div>
 </div>;
}
