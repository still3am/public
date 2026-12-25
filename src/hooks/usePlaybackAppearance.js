import useFlowPreference from '@/hooks/useFlowPreference';
import {useEffect,useState} from 'react';
import {hiddenPlaybackPalette} from '@/lib/playbackAppearance';
import {getPersonalThemePalette} from '@/lib/useTheme';
const applied=getPersonalThemePalette;
export default function usePlaybackAppearance(){
 const flow=useFlowPreference();
 const [palette,setPalette]=useState(applied);
 useEffect(()=>{const refresh=()=>setPalette(applied());const observer=new MutationObserver(refresh);observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-public-palette']});window.addEventListener('public-theme-change',refresh);return()=>{observer.disconnect();window.removeEventListener('public-theme-change',refresh);};},[]);
 const hiddenPalette=hiddenPlaybackPalette(palette);
 return {hiddenPalette,palette,available:!hiddenPalette,enabled:!hiddenPalette&&flow.enabled,wanted:flow.enabled,flowLoading:flow.loading,flowSaving:flow.saving,flowError:flow.error,setFlow:flow.setEnabled,retryFlow:flow.retry};
}
