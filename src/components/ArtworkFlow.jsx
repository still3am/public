import MotionGradient from '@/components/MotionGradient';
import {useCoverUrl} from '@/hooks/useCoverUrl';
import {useColorPalette} from '@/hooks/useColorPalette';
import usePlaybackAppearance from '@/hooks/usePlaybackAppearance';
export default function ArtworkFlow({url,active}){
 const cover=useCoverUrl(url),colors=useColorPalette(cover,true,5),appearance=usePlaybackAppearance();
 return appearance.enabled?<MotionGradient colors={colors} speed={.65} active={active} className="sleeve-flow"/>:null;
}
