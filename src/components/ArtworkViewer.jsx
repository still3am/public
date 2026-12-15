import {BrandMark} from '@/components/Logo';
import {useRef,useState,useLayoutEffect} from 'react';
import {Expand,X,ChevronLeft,ChevronRight,Disc3} from 'lucide-react';
import {Dialog,DialogTrigger,DialogContent,DialogTitle,DialogClose} from '@/components/ui/dialog';
import {useCoverUrl} from '@/hooks/useCoverUrl';
import './sleeve.css';

function Sleeve({item,source,direction}) {
  const url=useCoverUrl(item.url);
  const [failed,setFailed]=useState(false);
  const frame=useRef(null);
  useLayoutEffect(()=>{
    const el=frame.current;
    if(!el?.animate || matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const a=(source.current?.querySelector('.pm-mix-samples') || source.current?.closest('.release-header')?.querySelector('.release-art'))?.getBoundingClientRect();
    const b=el.getBoundingClientRect();
    const dx=direction ? direction*Math.min(96,b.width*.2) : a ? a.left+a.width/2-b.left-b.width/2 : 0;
    const dy=direction || !a ? 0 : a.top+a.height/2-b.top-b.height/2;
    const scale=direction ? .96 : a ? Math.min(1.25,Math.max(.55,a.width/b.width)) : .9;
    const animation=el.animate([{transform:'translate('+dx+'px,'+dy+'px) scale('+scale+')',opacity:.45},{transform:'none',opacity:1}],
      {duration:direction?240:340,easing:'cubic-bezier(.2,.8,.25,1)'});
    return ()=>animation.cancel();
  },[]);
  return <div className="sleeve-image" ref={frame}>
    {failed ? <span role="status"><Disc3 size={40}/>Artwork unavailable</span> :
     url && <img draggable={false} src={url} alt={item.title+' artwork'} onError={()=>setFailed(true)}/>}
  </div>;
}

function SleeveThumb({item,index,count}) {
  const src=useCoverUrl(item.url);
  if(!src)return null;
  return <img src={src} alt="" decoding="async" onError={e=>{e.currentTarget.hidden=true;}}
    style={{'--order':index-(count-1)/2,zIndex:count-index}}/>;
}

export default function ArtworkViewer({title,artist,cover,tracks=[],stack=false}) {
  const trigger=useRef(null),drag=useRef(null);
  const [open,setOpen]=useState(false);
  const [slide,setSlide]=useState({index:0,direction:0});
  const items=cover?[{url:cover,title,artist}]:[];
  const seen=new Set([cover]);
  for(const t of tracks){
    if(!t.cover_art_url || seen.has(t.cover_art_url))continue;
    seen.add(t.cover_art_url);
    items.push({url:t.cover_art_url,title:t.title,artist:t.artist||t.uploader_name});
    if(items.length===12)break;
  }
  if(!items.length)return null;
  const index=Math.min(items.length-1,slide.index),item=items[index];
  const samples=items.slice(0,3);
  const names=[...new Set(items.map(row=>row.artist).filter(Boolean))].slice(0,3).join(' · ');
  function step(direction){
    const next=index+direction;
    if(next>=0 && next<items.length)setSlide({index:next,direction});
  }
  function end(event,cancel=false){
    const d=drag.current;
    if(!d || event.pointerId!==d.id)return;
    drag.current=null;
    const el=event.currentTarget,dx=event.clientX-d.x;
    const commit=!cancel && Math.abs(dx)>Math.abs(event.clientY-d.y) &&
      (Math.abs(dx)>62 || (Math.abs(dx)>28 && Math.abs(dx)/Math.max(1,performance.now()-d.time)>.55));
    el.style.transform='';
    el.removeAttribute('data-pulling');
    if(commit)step(dx<0?1:-1);
  }
  return <Dialog open={open} onOpenChange={value=>{drag.current=null;if(value)setSlide({index:0,direction:0});setOpen(value)}}>
    <DialogTrigger asChild>
      {stack ? <button type="button" className="pm-mix-stack" ref={trigger} aria-label="View artwork">
        <span className="pm-mix-samples" aria-hidden="true">{samples.map((row,i)=><SleeveThumb key={row.url} item={row} index={i} count={samples.length}/>)}</span>
        <span className="pm-mix-label"><strong>Inside the mix</strong><span>{names || title}</span></span>
        <Expand size={19} aria-hidden="true"/>
      </button> : <button type="button" className="release-round" ref={trigger} aria-label="View artwork" title="View artwork"><Expand size={19}/></button>}
    </DialogTrigger>
    <DialogContent showClose={false} className="pm-sleeve" aria-describedby={undefined}
      onKeyDown={e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();e.stopPropagation();step(e.key==='ArrowLeft'?-1:1);}}}>
      <header><span><BrandMark/></span><DialogClose aria-label="Close artwork"><X/></DialogClose></header>
      <div className="sleeve-stage"
        onPointerDown={e=>{if(items.length<2||!e.isPrimary||e.button!==0)return;
          e.currentTarget.setPointerCapture(e.pointerId);drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,time:performance.now()};}}
        onPointerMove={e=>{const d=drag.current;if(d?.id!==e.pointerId)return;
          const x=e.clientX-d.x;
          if(Math.abs(x)<6 && !e.currentTarget.dataset.pulling)return;
          const edge=x>0?index===0:index===items.length-1;
          const limit=edge?24:115;
          e.currentTarget.dataset.pulling='true';
          if(!matchMedia('(prefers-reduced-motion: reduce)').matches)e.currentTarget.style.transform='translateX('+limit*Math.tanh(x/limit)+'px)';}}
        onPointerUp={e=>end(e)} onPointerCancel={e=>end(e,true)} onLostPointerCapture={e=>end(e,true)}>
        <Sleeve key={item.url} item={item} source={trigger} direction={slide.direction}/>
      </div>
      <footer><div aria-live="polite" aria-atomic="true"><DialogTitle>{item.title}</DialogTitle><p>{[item.artist,items.length>1?(index+1)+' / '+items.length:''].filter(Boolean).join(' · ')}</p></div>
        {items.length>1 && <><button type="button" disabled={!index} aria-label="Previous artwork" onClick={()=>step(-1)}><ChevronLeft/></button><button type="button" disabled={index===items.length-1} aria-label="Next artwork" onClick={()=>step(1)}><ChevronRight/></button></>}
      </footer>
    </DialogContent>
  </Dialog>;
}
