import {useEffect, useMemo, useRef, useState} from 'react';
import {useSafety} from '@/context/SafetyContext';
import {audience,publishedPage} from '@/lib/catalogCache';
import {readAllPages} from '@/lib/readPages';
import {withReadTimeout} from '@/lib/readTimeout';
import {linkedAlbumRecords} from '@/lib/albumData';
import {buildRecap} from '@/lib/recapModel';
import {recapMix} from '@/lib/recapPresentation';
import {recapTrackIds,recapCatalogScope,publicRecapTracks} from '@/lib/recapDataScope';
import {useRecapHistory} from './useRecapHistory';

const EMPTY=[];
export function useRecapData(uid, selection, includeAlbums = false) {
  const {blocked} = useSafety();
  const valid = !!selection&&!!uid;
  const history = useRecapHistory(valid?uid:null);
  const [catalog, setCatalog] = useState(null);
  const [albumData, setAlbumData] = useState(null);
  const [revision, setRevision] = useState(0);
  const historyReady=valid&&!history.loading&&!history.error;
  const wanted=useMemo(()=>historyReady?recapTrackIds(history.sessions,history.events,selection):EMPTY,[historyReady,history.sessions,history.events,selection?.period,selection?.value]);
  const scope=recapCatalogScope(uid,selection,wanted,blocked,revision);
  const current=useRef(scope);current.current=scope;

  useEffect(() => {
    if (!historyReady) return;
    let active=true;
    const live=()=>active&&current.current===scope;
    if(!wanted.length){setCatalog({scope,tracks:[],error:false});return;}
    (async()=>{
      try{
        const hidden=await withReadTimeout(audience());
        const rows=[];
        for(let offset=0;offset<wanted.length;offset+=200){
          if(!live())return;
          const ids=wanted.slice(offset,offset+200);
          const batch=await readAllPages(opts=>{if(!live())throw Error("Recap changed");return publishedPage({id:{$in:ids}},opts,hidden);});
          rows.push(...batch);
        }
        if(live())setCatalog({scope,tracks:publicRecapTracks(rows,wanted,new Set([...blocked,...hidden])),error:false});
      }catch{if(live())setCatalog({scope,tracks:[],error:true});}
    })();
    return()=>{active=false;};
  }, [scope,historyReady]);

  useEffect(() => {
    const refresh = () => setRevision(value => value + 1);
    window.addEventListener('catalog:invalidate', refresh);
    window.addEventListener('online',refresh);
    return () => {window.removeEventListener('catalog:invalidate', refresh);window.removeEventListener('online',refresh);};
  }, []);

  const matching=catalog?.scope===scope;
  const ready=historyReady&&matching;
  const error=valid&&(history.error||(matching&&catalog.error));
  const tracks=ready&&!error?catalog.tracks:EMPTY;
  const albumIds=includeAlbums&&ready&&!error?JSON.stringify([...new Set(tracks.map(t=>t.album_id).filter(Boolean))].sort()):'[]';
  const albumScope=JSON.stringify([scope,albumIds]);
  const currentAlbum=useRef(albumScope);currentAlbum.current=albumScope;
  useEffect(() => {
    if (!includeAlbums||!ready||error||albumIds==='[]')return;
    let active=true;
    withReadTimeout(linkedAlbumRecords(JSON.parse(albumIds).map(id=>({album_id:id}))),10000).catch(()=>[]).then(records => {
      if(active&&currentAlbum.current===albumScope)setAlbumData({scope:albumScope,records});
    });
    return()=>{active=false;};
  }, [albumScope,includeAlbums,ready,error]);
  const albumsReady=!includeAlbums||albumIds==='[]'||albumData?.scope===albumScope;
  const records=albumData?.scope===albumScope?albumData.records:EMPTY;
  const mix=useMemo(()=>{
    if(!ready||error||!albumsReady)return null;
    return recapMix(selection,buildRecap(history.sessions,history.events,tracks,selection.period,selection.date,includeAlbums?records:EMPTY));
  },[ready,error,albumsReady,selection?.period,selection?.value,history.sessions,history.events,tracks,records,includeAlbums]);
  const retry=()=>{history.retry();setRevision(value=>value+1);};
  return {mix,error,retry};
}
