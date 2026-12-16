import {MessageSquareText,ListMusic,Shuffle,Repeat,Repeat1} from 'lucide-react';
import FlowIcon from '@/components/FlowIcon';
export default function TVActions({player,preferences,onPresentation,queueOpen,onQueue}){
 return <div className="public-tv-actions" role="group" aria-label="Player options">
  {!preferences.hiddenPalette&&<button type="button" aria-label={preferences.flow?'Hide Flow':'Show Flow'} aria-pressed={preferences.flow} onClick={()=>onPresentation({flowRequested:!preferences.flow})}><FlowIcon/></button>}
  <button type="button" aria-label={preferences.lyrics?'Hide lyrics':'Show lyrics'} aria-pressed={preferences.lyrics} onClick={()=>onPresentation({lyrics:!preferences.lyrics})}><MessageSquareText/></button>
  <button type="button" aria-label="Queue" aria-pressed={queueOpen} onClick={onQueue}><ListMusic/></button>
  <button type="button" aria-label="Shuffle" aria-pressed={player.shuffle} onClick={()=>player.setShuffle(!player.shuffle)}><Shuffle/></button>
  <button type="button" aria-label={'Repeat '+player.repeat} aria-pressed={player.repeat!=='off'} onClick={()=>player.setRepeat(player.repeat==='off'?'all':player.repeat==='all'?'one':'off')}>{player.repeat==='one'?<Repeat1/>:<Repeat/>}</button>
 </div>;
}
