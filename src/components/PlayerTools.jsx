import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import './player-tools.css';
export function toolFan(x,y,width,height){
 const cx=Math.max(108,Math.min(width-30,x)),cy=Math.max(108,Math.min(height-108,y));
 return {x:cx,y:cy,points:[[-58,-58],[-82,0],[-58,58]].map(([dx,dy])=>({x:cx+dx,y:cy+dy}))};
}
export default function PlayerTools({actions,className='',selected:controlledSelected,onSelect}){
 const [localSelected,setSelected]=useState('lyrics'),[fan,setFan]=useState(null),[hover,setHover]=useState(-1);
 const anchor=useRef(null),buttons=useRef([]),gesture=useRef({}),current=useRef(null);
 const selected=controlledSelected??localSelected;
 const selectedAction=actions.find(a=>a.id===selected)||actions[0],others=actions.filter(a=>a.id!==selectedAction.id);
 current.current={selectedAction,others,fan};
 function clear(){clearTimeout(gesture.current.timer);gesture.current.timer=null;}
 function close(focus=false){clear();setFan(null);setHover(-1);if(focus)anchor.current?.focus();}
 function activate(action,event){setSelected(action.id);onSelect?.(action.id);close(true);action.onClick({currentTarget:anchor.current,preventDefault:()=>event?.preventDefault?.(),stopPropagation:()=>event?.stopPropagation?.()});}
 function open(keyboard=false){
  if(current.current?.fan)return;
  const node=anchor.current;if(!node)return;
  const rect=node.getBoundingClientRect(),layout=toolFan(rect.left+rect.width/2,rect.top+rect.height/2,window.innerWidth,window.innerHeight);
  window.dispatchEvent(new CustomEvent("public:player-tip-used",{detail:"tools"}));
  gesture.current.consumed=true;setFan({...layout,host:node.closest('[aria-label="Now playing"]')||document.body});
  if(keyboard)requestAnimationFrame(()=>buttons.current[0]?.focus());
 }
 useEffect(()=>()=>clear(),[]);
 useEffect(()=>{if(!fan)return;const cancel=()=>close();window.addEventListener('resize',cancel);window.addEventListener('blur',cancel);return()=>{window.removeEventListener('resize',cancel);window.removeEventListener('blur',cancel);};},[!!fan]);
 const Icon=selectedAction.icon;
 return <span className={'player-tools '+className} onTouchStart={e=>e.stopPropagation()} onPointerDown={e=>e.stopPropagation()}>
  <button type="button" ref={anchor} className="player-tool-main" data-player-tip="tools" aria-label={selectedAction.label+'. Hold for more player tools'} title={selectedAction.label+' · Hold for more'} aria-haspopup="menu" aria-expanded={!!fan} data-active={selectedAction.active||undefined} onContextMenu={e=>{e.preventDefault();open(true);}}
   onPointerDown={e=>{if(e.button!==0||e.isPrimary===false)return;clear();gesture.current={x:e.clientX,y:e.clientY,pointer:e.pointerId,consumed:false};e.currentTarget.setPointerCapture?.(e.pointerId);gesture.current.timer=setTimeout(()=>open(),380);}}
   onPointerMove={e=>{const g=gesture.current;if(g.pointer!==e.pointerId)return;const f=current.current.fan;if(!f){if(Math.hypot(e.clientX-g.x,e.clientY-g.y)>12){clear();g.consumed=true;}return;}setHover(f.points.findIndex(p=>Math.hypot(p.x-e.clientX,p.y-e.clientY)<27));}}
   onPointerUp={e=>{clear();const f=current.current.fan;if(f){const index=f.points.findIndex(p=>Math.hypot(p.x-e.clientX,p.y-e.clientY)<27);if(index>=0)activate(current.current.others[index],e);}if(e.currentTarget.hasPointerCapture?.(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);}}
   onPointerCancel={()=>{gesture.current.consumed=true;close();}}
   onKeyDown={e=>{if(!fan&&(e.key==='Enter'||e.key===' '))gesture.current.consumed=false;if(e.key==='ArrowDown'||e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10')){e.preventDefault();e.stopPropagation();open(true);}else if(e.key==='Escape'&&fan){e.preventDefault();e.stopPropagation();close(true);}}}
   onClick={e=>{if(gesture.current.consumed){gesture.current.consumed=false;return;}activate(selectedAction,e);}}><Icon/></button>
  {fan&&createPortal(<div className="player-tool-overlay" onPointerDown={e=>e.stopPropagation()} onTouchStart={e=>e.stopPropagation()}>
    <div className="player-tool-shade" onClick={()=>close(true)} aria-hidden="true"/>
    <div className="player-tool-fan" role="menu" aria-label="Player tools" style={{left:fan.x,top:fan.y}} onKeyDown={e=>{
     if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close(true);return;}
     if(['ArrowDown','ArrowRight','ArrowUp','ArrowLeft','Home','End','Tab'].includes(e.key)){e.preventDefault();e.stopPropagation();const i=buttons.current.indexOf(document.activeElement),next=e.key==='Home'?0:e.key==='End'?2:(i+(e.key==='ArrowUp'||e.key==='ArrowLeft'||(e.key==='Tab'&&e.shiftKey)?2:1)+3)%3;buttons.current[next]?.focus();}
    }}>
     <span className="player-tool-origin" aria-hidden="true"><Icon/></span>
     {others.map((a,i)=>{const Glyph=a.icon;return <button key={a.id} type="button" role="menuitem" ref={node=>buttons.current[i]=node} aria-label={a.label} data-hover={hover===i||undefined} data-active={a.active||undefined} className="player-tool-choice" style={{'--tool-x':(fan.points[i].x-fan.x)+'px','--tool-y':(fan.points[i].y-fan.y)+'px','--tool-delay':i*25+'ms'}} onClick={e=>activate(a,e)}><Glyph/><span className="player-tool-label">{a.label}</span></button>;})}
    </div>
  </div>,fan.host)}
 </span>;
}
