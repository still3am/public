import {PLAYER_TIP_IDS} from './playerTips.js';
export function findPlayerTip(document,view,done,style=getComputedStyle,preferred){
 const shown=node=>!!node&&node.disabled!==true&&node.getClientRects().length>0&&node.getBoundingClientRect().left<view.innerWidth&&node.getBoundingClientRect().right!==-Infinity&&node.getBoundingClientRect().bottom>0&&node.getBoundingClientRect().top<view.innerHeight&&style(node).visibility!=='hidden';
 const full=document.querySelector('[aria-label="Now playing"]');
 if(document.hidden||document.activeElement?.matches?.('input,textarea,select,[contenteditable=true]')||document.querySelector('.player-tool-overlay')||Array.from(document.querySelectorAll('[role=menu]')).some(shown)||Array.from(document.querySelectorAll('[role=dialog][aria-modal=true]')).some(node=>shown(node)&&node!==full))return null;
 for(const id of [...(PLAYER_TIP_IDS.includes(preferred)?[preferred]:[]),...PLAYER_TIP_IDS.filter(id=>id!==preferred)]){
  if(done.includes(id))continue;
  const node=Array.from(document.querySelectorAll('[data-player-tip="'+id+'"]')).find(node=>shown(node)&&(!shown(full)||full.contains(node)));
  if(node){const rect=node.getBoundingClientRect();return {id,node,layout:[view.innerWidth,view.innerHeight,rect.top,rect.left,rect.width,rect.height].join('|')};}
 }
 return null;
}
