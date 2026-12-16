import {Music2} from 'lucide-react';
import {usePlayer} from '@/context/PlayerContext';
import {useCoverUrl} from '@/hooks/useCoverUrl';
import {Image} from '@/components/ui/image';
export default function ConnectNowPlaying(){
 const p=usePlayer(),track=p.currentTrack,cover=useCoverUrl(track?.cover_art_url);
 if(!track)return null;
 return <div className="connect-now-playing"><div>{cover?<Image src={cover} alt="" className="w-full h-full" fittingType="fill"/>:<Music2 size={22}/>}</div><span><small>{p.isPlaying?'Now playing':'Paused'}</small><strong>{track.title}</strong><span>{track.artist||track.uploader_name}</span></span></div>;
}
