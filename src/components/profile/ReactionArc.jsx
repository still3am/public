import {useEffect,useRef} from 'react';
import './note-reel-reactions.css';
const arc=['👏','🥹','😂','😍','🥰','🥵','❤️','💯','🔥','😘','😭','🤩','😮','🙌','💜'];
export default function ReactionArc({selected,disabled,onSelect}){
 const scroller=useRef(null);
 const choices=selected&&!arc.includes(selected)?[...arc.slice(0,6),selected,...arc.slice(6)]:arc;
 useEffect(()=>{
  const el=scroller.current;
  if(!el)return;
  const buttons=Array.from(el.children);
  const index=Math.max(0,choices.indexOf(selected||'❤️'));
  function center(i){const b=buttons[i];el.scrollLeft=b.offsetLeft+(b.offsetWidth-el.clientWidth)/2}
  let frame=0;
  function draw(){
   frame=0;
   const midpoint=el.scrollLeft+el.clientWidth/2;
   for(const b of buttons){
    const x=Math.min(4,Math.abs(b.offsetLeft+b.offsetWidth/2-midpoint)/b.offsetWidth);
    b.style.setProperty('--drop',Math.round(x*x*4)+'px');
    b.style.setProperty('--size',String(Math.max(.71,1-.17*Math.min(1,x)-.05*Math.max(0,x-1))));
   }
  }
  function scroll(){if(!frame)frame=requestAnimationFrame(draw)}
  center(index);draw();
  el.addEventListener('scroll',scroll,{passive:true});
  const observer=typeof ResizeObserver==='function'?new ResizeObserver(scroll):null;
  observer?.observe(el);
  return ()=>{observer?.disconnect();cancelAnimationFrame(frame);el.removeEventListener('scroll',scroll)};
 },[selected]);
 return <div className="pm-emoji-arc" ref={scroller} role="group" aria-label="Swipe for reactions" dir="ltr"
  onKeyDown={e=>{
   if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
   e.preventDefault();
   const next=e.key==='ArrowLeft'?e.target.previousElementSibling:e.target.nextElementSibling;
   next?.focus({preventScroll:true});next?.scrollIntoView({inline:'center',block:'nearest'});
  }}>
  {choices.map(emoji=><button key={emoji} type="button" disabled={disabled} aria-label={'React '+emoji} aria-pressed={selected===emoji} onClick={()=>onSelect(emoji)}><span>{emoji}</span></button>)}
 </div>
}
