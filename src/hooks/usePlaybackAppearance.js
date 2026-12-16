import {useCallback,useEffect,useState} from 'react';
import {hiddenPlaybackPalette} from '@/lib/playbackAppearance';
const applied=()=>document.documentElement.getAttribute('data-public-palette')||'Original';
export default function usePlaybackAppearance(){
 const [palette,setPalette]=useState(applied),[wanted,setWanted]=useState(()=>{try{return localStorage.getItem('public:player-flow')!=='false';}catch{return true;}});
 useEffect(()=>{const refresh=()=>setPalette(applied());const observer=new MutationObserver(refresh);observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-public-palette']});window.addEventListener('public-theme-change',refresh);return()=>{observer.disconnect();window.removeEventListener('public-theme-change',refresh);};},[]);
 const setEnabled=useCallback(value=>{setWanted(!!value);try{localStorage.setItem('public:player-flow',String(!!value));}catch{}},[]);
 const hiddenPalette=hiddenPlaybackPalette(palette);
 return {hiddenPalette,palette,available:!hiddenPalette,enabled:wanted&&!hiddenPalette,wanted,setEnabled};
}
