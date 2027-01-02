import MotionGradient from '@/components/MotionGradient';
import {useCoverUrl} from '@/hooks/useCoverUrl';
import {useColorPalette} from '@/hooks/useColorPalette';
import usePlaybackAppearance from '@/hooks/usePlaybackAppearance';

function PlaybackFlow({url,active}){
 const appearance=usePlaybackAppearance(),enabled=appearance.enabled&&active!==false;
 const cover=useCoverUrl(enabled?url:""),colors=useColorPalette(cover,true,5,enabled);
 return appearance.enabled?<MotionGradient colors={colors} speed={.65} active={active} className="sleeve-flow"/>:null;
}

function ReelFlow({url,active}){
 const enabled=active!==false;
 const cover=useCoverUrl(enabled?url:""),colors=useColorPalette(cover,true,5,enabled);
 return <MotionGradient colors={colors} speed={1.1} active={active} pauseWhenCovered className="reel-art-flow"/>;
}

export default function ArtworkFlow({url,active,reel=false}){
 return reel?<ReelFlow url={url} active={active}/>:<PlaybackFlow url={url} active={active}/>;
}
