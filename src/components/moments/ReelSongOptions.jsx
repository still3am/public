import {Link} from 'react-router-dom';
import {UserRound,Disc3,Bookmark,Clapperboard} from 'lucide-react';
import LibraryButton from '@/components/LibraryButton';

export default function ReelSongOptions({track,onUse}){
 if(!track?.id)return null;
 return <>
  <Link aria-label="Explore artist" to={'/artist?name='+encodeURIComponent((track.artist||'').split(/,|&| feat\.\s| ft\.\s/i)[0].trim())}><UserRound size={17}/>Explore artist</Link>
  <Link aria-label="More with this song" to={'/moments?song='+encodeURIComponent(track.id)}><Disc3 size={17}/>More with this song</Link>
  <LibraryButton track={track} label icon={Bookmark} size={17}/>
  {onUse&&<button type="button" className="moment-use-song" aria-label="Use song" onClick={()=>onUse(track)}><Clapperboard size={17}/>Use song</button>}
 </>;
}
