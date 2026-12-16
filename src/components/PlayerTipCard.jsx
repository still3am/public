import {createPortal} from 'react-dom';
import {PLAYER_TIPS} from '@/lib/playerTips';
export default function PlayerTipCard({candidate,onDone,onSkip}){
 const {id,node}=candidate,rect=node.getBoundingClientRect(),width=Math.min(296,window.innerWidth-32),touch=window.matchMedia('(pointer:coarse)').matches;
 const left=Math.max(16,Math.min(window.innerWidth-width-16,rect.left+rect.width/2-width/2)),top=Math.max(16,Math.min(window.innerHeight-202,rect.bottom+12+190<window.innerHeight?rect.bottom+12:rect.top-190));
 return createPortal(<aside className="player-tip" role="status" aria-live="polite" aria-label="Player tip" style={{left,top,width}} onPointerDown={e=>e.stopPropagation()} onTouchStart={e=>e.stopPropagation()} onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();onDone();}}}>
  <span className="player-tip-eyebrow">PLAYER TIP</span><strong>{PLAYER_TIPS[id].title}</strong><p>{PLAYER_TIPS[id][touch?'touch':'desktop']}</p>
  <div><button type="button" onClick={onDone}>Got it</button><button type="button" onClick={onSkip}>Skip tips</button></div>
 </aside>,node.closest('[aria-label="Now playing"]')||document.body);
}
