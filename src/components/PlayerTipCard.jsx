import {createPortal} from 'react-dom';
import {PLAYER_TIPS,playerTipPosition} from '@/lib/playerTips';
export default function PlayerTipCard({candidate,onDone,onSkip}){
 const {id,node}=candidate;if(!node.isConnected)return null;
 const touch=window.matchMedia('(pointer:coarse)').matches,avoid=node.closest('[aria-label="Now playing"]')?.querySelector('.full-player-transport')?.getBoundingClientRect();
 const {left,top,width}=playerTipPosition(node.getBoundingClientRect(),window.innerWidth,window.innerHeight,avoid);

 return createPortal(<aside className="player-tip" role="status" aria-live="polite" aria-label="Player tip" style={{left,top,width}} onPointerDown={e=>e.stopPropagation()} onTouchStart={e=>e.stopPropagation()} onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();onDone();}}}>
  <span className="player-tip-eyebrow">PLAYER TIP</span><strong>{PLAYER_TIPS[id].title}</strong><p>{PLAYER_TIPS[id][touch?'touch':'desktop']}</p>
  <div><button type="button" onClick={onDone}>Got it</button><button type="button" onClick={onSkip}>Skip tips</button></div>
 </aside>,node.closest('[aria-label="Now playing"]')||document.body);
}
