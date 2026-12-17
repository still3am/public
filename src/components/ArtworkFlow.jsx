import MotionGradient from '@/components/MotionGradient';
import {useCoverUrl} from '@/hooks/useCoverUrl';
import {useColorPalette} from '@/hooks/useColorPalette';
import usePlaybackAppearance from '@/hooks/usePlaybackAppearance';
export default function ArtworkFlow({url,active,reel=false}){
 const cover=useCoverUrl(url),colors=useColorPalette(cover,true,5),appearance=usePlaybackAppearance();
 return (reel||appearance.enabled)?<MotionGradient colors={colors} speed={reel?1.1:.65} active={active} pauseWhenCovered={reel} className={reel?"reel-art-flow":"sleeve-flow"}/>:null;
}
