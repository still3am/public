import {useEffect,useRef,useState} from 'react';
import {RotateCw,RotateCcw} from 'lucide-react';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {INITIAL_CROP,drawCrop,cropFile} from '@/lib/profileCrop';
import {normalizedCrop,startCropGesture,moveCropGesture} from '@/lib/profileCropGestures';
import './profile-upgrades.css';

async function openCropImage(file){
 if(!file?.type?.startsWith('image/')||!file.size||file.size>10*1024*1024)throw Error('Choose an image under 10 MB.');
 if(typeof createImageBitmap==='function'){
  try{const bitmap=await createImageBitmap(file,{imageOrientation:'from-image'});if(bitmap.width&&bitmap.height)return {image:bitmap,release:()=>bitmap.close()};bitmap.close();}
  catch{/* Older Safari and some formats need native image decoding. */}
 }
 const url=URL.createObjectURL(file),image=new Image();
 try{
  await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('This image took too long to open.')),15000);image.onload=()=>{clearTimeout(timer);resolve();};image.onerror=()=>{clearTimeout(timer);reject(Error('This image format is not supported. Try JPEG or PNG.'));};image.src=url;});
  if(!image.naturalWidth||!image.naturalHeight)throw Error('Invalid image');
  return {image,release:()=>{image.onload=null;image.onerror=null;image.src='';URL.revokeObjectURL(url);}};
 }catch(error){image.onload=null;image.onerror=null;image.src='';URL.revokeObjectURL(url);throw error;}
}
const freshCrops=()=>({avatar:{...INITIAL_CROP},desktop:{...INITIAL_CROP},mobile:{...INITIAL_CROP}});
export default function ProfileImageEditor({file,kind='avatar',onApply,onClose}){
 const banner=kind==='banner',canvas=useRef(null),pointers=useRef(new Map()),gesture=useRef(null),lock=useRef(false),alive=useRef(true);
 const [image,setImage]=useState(null),[tab,setTab]=useState(banner?'desktop':'avatar'),[crops,setCrops]=useState(freshCrops),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const cropsRef=useRef(crops),tabRef=useRef(tab);const current=crops[tab],aspect=tab==='desktop'?4.5:tab==='mobile'?1.85:1;
 function cancelGesture(){
  const el=canvas.current,ids=[...pointers.current.keys()];pointers.current.clear();gesture.current=null;
  for(const id of ids)try{if(el?.hasPointerCapture(id))el.releasePointerCapture(id);}catch{}
 }
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;cancelGesture();};},[]);
 useEffect(()=>{let active=true,decoded;cancelGesture();setError('');setImage(null);const next=freshCrops();cropsRef.current=next;setCrops(next);
  openCropImage(file).then(result=>{if(!active){result.release();return;}decoded=result;setImage(result.image);}).catch(e=>{if(active)setError(e.message||'This image could not be opened.');});
  return()=>{active=false;decoded?.release();};
 },[file]);
 useEffect(()=>{if(!image||!canvas.current)return;const frame=requestAnimationFrame(()=>{if(canvas.current)drawCrop(canvas.current,image,current,900,Math.round(900/aspect));});return()=>cancelAnimationFrame(frame);},[image,current,aspect]);
 useEffect(()=>{
  const hide=()=>{if(document.hidden)cancelGesture();};window.addEventListener('blur',cancelGesture);window.addEventListener('resize',cancelGesture);document.addEventListener('visibilitychange',hide);
  return()=>{window.removeEventListener('blur',cancelGesture);window.removeEventListener('resize',cancelGesture);document.removeEventListener('visibilitychange',hide);};
 },[]);
 function update(patch){
  if(lock.current)return;
  const key=tabRef.current,old=cropsRef.current,next={...old,[key]:normalizedCrop({...old[key],...patch})};cropsRef.current=next;setCrops(next);
 }
 function switchTab(value){if(lock.current)return;cancelGesture();tabRef.current=value;setTab(value);}
 function rebase(el){
  gesture.current=startCropGesture([...pointers.current.values()],cropsRef.current[tabRef.current],el.getBoundingClientRect(),image);
 }
 function begin(e){
  if(!image||lock.current||pointers.current.has(e.pointerId)||pointers.current.size>=2||e.pointerType==='mouse'&&e.button!==0)return;
  try{e.currentTarget.setPointerCapture(e.pointerId);}catch{return;}
  pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});rebase(e.currentTarget);
 }
 function move(e){
  if(!pointers.current.has(e.pointerId)||!image||!gesture.current||lock.current)return;
  pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
  const next=moveCropGesture(gesture.current,[...pointers.current.values()],e.currentTarget.getBoundingClientRect());
  if(next)update(next);else rebase(e.currentTarget);
 }
 function end(e){
  if(!pointers.current.has(e.pointerId))return;
  if(e.type==='pointerup')move(e);
  pointers.current.delete(e.pointerId);rebase(e.currentTarget);
 }
 function lost(e){if(pointers.current.has(e.pointerId))cancelGesture();}
 async function apply(){
  if(!image||lock.current)return;lock.current=true;cancelGesture();setBusy(true);setError('');
  const selected=cropsRef.current;try{
   const files=banner?{desktop:await cropFile(image,selected.desktop,1600,Math.round(1600/4.5),'profile-banner.jpg'),mobile:await cropFile(image,selected.mobile,900,Math.round(900/1.85),'profile-banner-mobile.jpg')}:{avatar:await cropFile(image,selected.avatar,768,768,'profile-avatar.jpg')};
   if(!alive.current)return;
   if(await onApply(files)===false)throw Error('Upload did not finish. Your crop is still here; try again.');
   if(alive.current)onClose();
  }catch(e){if(alive.current)setError(e.message||'Could not prepare your photo.');}
  finally{lock.current=false;if(alive.current)setBusy(false);}
 }
 function keyPan(e){
  if(lock.current||!image)return;const c=cropsRef.current[tabRef.current],d={ArrowLeft:{x:c.x-.05},ArrowRight:{x:c.x+.05},ArrowUp:{y:c.y-.05},ArrowDown:{y:c.y+.05}}[e.key];
  if(d){e.preventDefault();cancelGesture();update(d);}
 }
 return <Dialog open onOpenChange={open=>{if(!open&&!lock.current)onClose();}}><DialogContent className="profile-image-editor" onEscapeKeyDown={e=>{if(lock.current)e.preventDefault();}} onPointerDownOutside={e=>{if(lock.current)e.preventDefault();}} aria-busy={busy}>
 <DialogHeader><DialogTitle>{banner?'Frame your banner':'Make it fit your circle'}</DialogTitle><DialogDescription>Drag to position. Pinch or use the slider to zoom.{banner?' Adjust both crops before applying.':''}</DialogDescription></DialogHeader>
 {banner&&<div className="profile-crop-tabs" role="group" aria-label="Banner preview">{['desktop','mobile'].map(value=><button key={value} type="button" disabled={busy} aria-pressed={tab===value} onClick={()=>switchTab(value)}>{value==='desktop'?'Desktop':'Mobile'}</button>)}</div>}
 <div className={'profile-crop-stage '+(!banner?'is-circle':'')} style={{aspectRatio:aspect}}>{image?<canvas ref={canvas} tabIndex={0} role="img" aria-label="Image crop preview. Use arrow keys to reposition." onPointerDown={begin} onPointerMove={move} onPointerUp={end} onPointerCancel={cancelGesture} onLostPointerCapture={lost} onKeyDown={keyPan}/>:<p role="status" className="profile-crop-placeholder">{error?'Preview unavailable':'Preparing preview…'}</p>}</div>
 <label className="profile-crop-zoom">Zoom <span>{Math.round(current.zoom*100)}%</span><input aria-label="Image zoom" type="range" min="1" max="4" step=".01" value={current.zoom} disabled={!image||busy} onChange={e=>{cancelGesture();update({zoom:Number(e.target.value)});}}/></label>
 <div className="profile-crop-tools"><button type="button" disabled={busy||!image} onClick={()=>{cancelGesture();update({rotation:(current.rotation+90)%360,x:0,y:0});}}><RotateCw size={17}/>Rotate</button><button type="button" disabled={busy||!image} onClick={()=>{cancelGesture();update({...INITIAL_CROP});}}><RotateCcw size={17}/>Reset</button></div>
 {error&&<p role="alert" className="profile-editor-error">{error}</p>}
 <div className="profile-crop-footer"><button type="button" disabled={busy} onClick={onClose}>Cancel</button><button type="button" disabled={!image||busy} onClick={apply}>{busy?'Preparing…':'Apply to draft'}</button></div>
 </DialogContent></Dialog>;
}
