import {BrandMark} from '@/components/Logo';
import {useRef,useState,useEffect,useLayoutEffect} from 'react';
import {Expand,X,ChevronLeft,ChevronRight,Disc3} from 'lucide-react';
import {Dialog,DialogTrigger,DialogContent,DialogTitle,DialogClose} from '@/components/ui/dialog';
import {useCoverUrl} from '@/hooks/useCoverUrl';
import {Image} from '@/components/ui/image';
import ArtworkFlow from './ArtworkFlow';
import './sleeve.css';
import {createSleeveMotion} from '@/lib/sleeveMotion';

function Sleeve({item,nearby}) {
 const url=useCoverUrl(item.url),[failed,setFailed]=useState('');
 useEffect(()=>{if(!url||failed!==url)return;const recover=()=>setFailed('');window.addEventListener('online',recover);return()=>window.removeEventListener('online',recover);},[failed,url]);
 return <div className="sleeve-image">{url&&failed===url?<span role="status"><Disc3 size={40}/>Artwork unavailable</span>:url&&<Image draggable={false} src={url} fittingType="fit" loading={nearby?'eager':'lazy'} alt={item.title+' artwork'} className="w-full h-full" key={url} onError={()=>setFailed(url)}/>}</div>;
}
function SleeveThumb({item,index,count}) {
 const src=useCoverUrl(item.url),[failed,setFailed]=useState('');
 useEffect(()=>{if(!src||failed!==src)return;const recover=()=>setFailed('');window.addEventListener('online',recover);return()=>window.removeEventListener('online',recover);},[failed,src]);
 if(!src||failed===src)return null;
 return <img key={src} src={src} alt="" decoding="async" onError={()=>setFailed(src)} style={{'--order':index-(count-1)/2,zIndex:count-index}}/>;
}
export default function ArtworkViewer({title,artist,cover,tracks=[],stack=false}) {
 const trigger=useRef(null),motion=useRef(null);
 const [open,setOpen]=useState(false),[selected,setSelected]=useState(0),[railElement,setRailElement]=useState(null);
 const items=cover?[{url:cover,title,artist}]:[],seen=new Set([cover]);
 for(const t of tracks){if(!t.cover_art_url||seen.has(t.cover_art_url))continue;seen.add(t.cover_art_url);items.push({url:t.cover_art_url,title:t.title,artist:t.artist||t.uploader_name});if(items.length===12)break;}
 const signature=JSON.stringify(items.map(row=>row.url));
 useLayoutEffect(()=>{
   if(!open||!items.length||!railElement)return;
   const element=railElement,controller=createSleeveMotion(items.length);motion.current=controller;setSelected(0);
   function resize(){const snap=controller.resize(element.clientWidth);if(snap){element.scrollTo({left:snap.left,behavior:'instant'});setSelected(snap.index);}}
   resize();const observer=typeof ResizeObserver==='function'?new ResizeObserver(resize):null;observer?.observe(element);
   window.addEventListener('resize',resize);
   return()=>{observer?.disconnect();window.removeEventListener('resize',resize);if(motion.current===controller)motion.current=null;};
 },[open,signature,railElement]);
 if(!items.length)return null;
 const index=Math.min(items.length-1,selected),item=items[index],samples=items.slice(0,3),names=[...new Set(items.map(row=>row.artist).filter(Boolean))].slice(0,3).join(' · ');
 function step(direction){
   const element=railElement;if(!element)return;
   const next=motion.current?.step(direction,element.scrollLeft);if(!next)return;
   element.scrollTo({left:next.left,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
 }
 return <Dialog open={open} onOpenChange={value=>{if(value)setSelected(0);setOpen(value);}}>
  <DialogTrigger asChild>{stack?<button type="button" className="pm-mix-stack" ref={trigger} aria-label="View artwork"><span className="pm-mix-samples" aria-hidden="true">{samples.map((row,i)=><SleeveThumb key={row.url} item={row} index={i} count={samples.length}/>)}</span><span className="pm-mix-label"><strong>Inside the mix</strong><span>{names||title}</span></span><Expand size={19} aria-hidden="true"/></button>:<button type="button" className="release-round" ref={trigger} aria-label="View artwork" title="View artwork"><Expand size={19}/></button>}</DialogTrigger>
  <DialogContent showClose={false} className="pm-sleeve" aria-describedby={undefined} onKeyDown={e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();e.stopPropagation();step(e.key==='ArrowLeft'?-1:1);}}}>
   <ArtworkFlow url={item.url} active={open}/>
   <header><BrandMark/><DialogClose aria-label="Close artwork"><X/></DialogClose></header>
   <div className="sleeve-stage"><div ref={setRailElement} className="sleeve-strip" role="region" aria-label="Song artwork gallery" tabIndex={0} onPointerDown={()=>motion.current?.interrupt()} onWheel={()=>motion.current?.interrupt()} onScroll={e=>{const el=e.currentTarget;if(motion.current)setSelected(motion.current.scroll(el.scrollLeft,el.clientWidth));}}>
    {items.map((row,i)=><div key={row.url} className="sleeve-slide" role="group" aria-label={'Artwork '+(i+1)+' of '+items.length}><Sleeve item={row} nearby={Math.abs(i-index)<=1}/></div>)}
   </div></div>
   <footer><div aria-live="polite" aria-atomic="true"><DialogTitle>{item.title}</DialogTitle><p>{[item.artist,items.length>1?(index+1)+' / '+items.length:''].filter(Boolean).join(' · ')}</p></div>{items.length>1&&<><button type="button" disabled={!index} aria-label="Previous artwork" onClick={()=>step(-1)}><ChevronLeft/></button><button type="button" disabled={index===items.length-1} aria-label="Next artwork" onClick={()=>step(1)}><ChevronRight/></button></>}</footer>
  </DialogContent>
 </Dialog>;
}
