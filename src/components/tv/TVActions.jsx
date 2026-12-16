import {ListMusic,Shuffle,Repeat,Repeat1} from 'lucide-react';
export default function TVActions({player,queueOpen,onQueue}){
 return <div className="public-tv-actions" role="group" aria-label="Player options">
  <button type="button" aria-label="Queue" aria-pressed={queueOpen} onClick={onQueue}><ListMusic/></button>
  <button type="button" aria-label="Shuffle" aria-pressed={player.shuffle} onClick={()=>player.setShuffle(!player.shuffle)}><Shuffle/></button>
  <button type="button" aria-label={'Repeat '+player.repeat} aria-pressed={player.repeat!=='off'} onClick={()=>player.setRepeat(player.repeat==='off'?'all':player.repeat==='all'?'one':'off')}>{player.repeat==='one'?<Repeat1/>:<Repeat/>}</button>
 </div>;
}
