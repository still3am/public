import {BrandMark} from '@/components/Logo';
import {useRef,useState,useEffect} from 'react';
import {Expand,X,ChevronLeft,ChevronRight,Disc3} from 'lucide-react';
import {Dialog,DialogTrigger,DialogContent,DialogTitle,DialogClose} from '@/components/ui/dialog';
import {useCoverUrl} from '@/hooks/useCoverUrl';
import {Image} from '@/components/ui/image';
import ArtworkFlow from './ArtworkFlow';
import './sleeve.css';

function Sleeve({item,nearby}) {
 const url=useCoverUrl(item.url),[failed,setFailed]=useState(false);
 useEffect(()=>setFailed(false),[url]);
 return <div className="sleeve-image">{failed?<span role="status"><Disc3 size={40}/>Artwork unavailable</span>:url&&<Image draggable={false} src={url} fittingType="fit" loading={nearby?'eager':'lazy'} alt={item.title+' artwork'} className="w-full h-full" onError={()=>setFailed(true)}/>}</div>;
}
function SleeveThumb({item,index,count}) {
 const src=useCoverUrl(item.url);
 if(!src)return null;
 return <img src={src} alt="" decoding="async" onError={e=>{e.currentTarget.hidden=true;}} style={{'--order':index-(count-1)/2,zIndex:count-index}}/>;
}
export default function ArtworkViewer({title,artist,cover,tracks=[],stack=false}) {
 const trigger=useRef(null),rail=useRef(null);
 const [open,setOpen]=useState(false),[selected,setSelected]=useState(0);
 const items=cover?[{url:cover,title,artist}]:[],seen=new Set([cover]);
 for(const t of tracks){if(!t.cover_art_url||seen.has(t.cover_art_url))continue;seen.add(t.cover_art_url);items.push({url:t.cover_art_url,title:t.title,artist:t.artist||t.uploader_name});if(items.length===12)break;}
 if(!items.length)return null;
 const index=Math.min(items.length-1,selected),item=items[index],samples=items.slice(0,3),names=[...new Set(items.map(row=>row.artist).filter(Boolean))].slice(0,3).join(' · ');
 function step(direction){
   const element=rail.current;if(!element)return;
   const next=Math.max(0,Math.min(items.length-1,index+direction));
   element.scrollTo({left:next*element.clientWidth,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
 }
 return <Dialog open={open} onOpenChange={value=>{if(value)setSelected(0);setOpen(value);}}>
  <DialogTrigger asChild>{stack?<button type="button" className="pm-mix-stack" ref={trigger} aria-label="View artwork"><span className="pm-mix-samples" aria-hidden="true">{samples.map((row,i)=><SleeveThumb key={row.url} item={row} index={i} count={samples.length}/>)}</span><span className="pm-mix-label"><strong>Inside the mix</strong><span>{names||title}</span></span><Expand size={19} aria-hidden="true"/></button>:<button type="button" className="release-round" ref={trigger} aria-label="View artwork" title="View artwork"><Expand size={19}/></button>}</DialogTrigger>
  <DialogContent showClose={false} className="pm-sleeve" aria-describedby={undefined} onKeyDown={e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();e.stopPropagation();step(e.key==='ArrowLeft'?-1:1);}}}>
   <ArtworkFlow url={item.url} active={open}/>
   <header><BrandMark/><DialogClose aria-label="Close artwork"><X/></DialogClose></header>
   <div className="sleeve-stage"><div ref={rail} className="sleeve-strip" role="region" aria-label="Song artwork gallery" tabIndex={0} onScroll={e=>{const el=e.currentTarget;if(el.clientWidth)setSelected(Math.max(0,Math.min(items.length-1,Math.round(el.scrollLeft/el.clientWidth))));}}>
    {items.map((row,i)=><div key={row.url} className="sleeve-slide" role="group" aria-label={'Artwork '+(i+1)+' of '+items.length}><Sleeve item={row} nearby={Math.abs(i-index)<=1}/></div>)}
   </div></div>
   <footer><div aria-live="polite" aria-atomic="true"><DialogTitle>{item.title}</DialogTitle><p>{[item.artist,items.length>1?(index+1)+' / '+items.length:''].filter(Boolean).join(' · ')}</p></div>{items.length>1&&<><button type="button" disabled={!index} aria-label="Previous artwork" onClick={()=>step(-1)}><ChevronLeft/></button><button type="button" disabled={index===items.length-1} aria-label="Next artwork" onClick={()=>step(1)}><ChevronRight/></button></>}</footer>
  </DialogContent>
 </Dialog>;
}
