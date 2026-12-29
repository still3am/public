import {coalesce} from '@/lib/coalesce';
import {listDevicePlaylists,DEVICE_PLAYLIST_SIGNAL,deviceAccountActive} from '@/lib/devicePlaylists';
import {getPlaylist} from "@/lib/collaborativePlaylists";
import {loadMyPlaylistList} from '@/lib/myPlaylistList';
import {useCallback,useEffect,useRef,useState} from 'react';
import {base44} from '@/api/base44Client';
import {useAuth} from '@/lib/AuthContext';
const cache=new Map(),TTL=30000;
const PARTIAL='public:playlist-source-ready';
window.addEventListener('playlists:changed',()=>{cache.forEach(entry=>{entry.expires=0;entry.version++;entry.inflight=null;});});
window.addEventListener('account:cleared',()=>cache.clear());
async function readMine(uid,fresh=false){
 let entry=cache.get(uid);
 if(!entry){entry={rows:null,expires:0,inflight:null,version:0};cache.set(uid,entry);}
 if(fresh)entry.expires=0;
 if(entry.rows&&Date.now()<entry.expires)return {rows:entry.rows,partial:entry.partial};
 if(entry.inflight)return entry.inflight;
 const version=entry.version;
 const publishOwned=owned=>{
  if(cache.get(uid)!==entry||version!==entry.version)return;
  const local=deviceAccountActive(uid)?(entry.rows||[]).filter(row=>row.device_only&&row.creator_id===uid):[];
  // Do not carry a formerly shared playlist forward while membership is unverified.
  entry.rows=[...new Map([...local,...owned].map(row=>[row.id,row])).values()];entry.partial=true;
  window.dispatchEvent(new CustomEvent(PARTIAL,{detail:{uid}}));
 };
 let request;
 request=Promise.allSettled([loadMyPlaylistList(base44,uid,getPlaylist,{onOwned:publishOwned}),listDevicePlaylists(uid)]).then(async([cloud,device])=>{
  if(cache.get(uid)!==entry)throw Error('Account changed');
  if(version!==entry.version)return readMine(uid);
  const status=Number(cloud.reason?.response?.status??cloud.reason?.status);
  const previousOwned=(entry.rows||[]).filter(row=>!row.device_only&&row.creator_id===uid);
  const cloudRows=cloud.status==='fulfilled'?[...(!cloud.value.ownedDenied&&cloud.value.ownedFailed?previousOwned:[]),...cloud.value.rows]:([401,403].includes(status)?[]:previousOwned);
  const localRows=!deviceAccountActive(uid)?[]:device.status==='fulfilled'?device.value:(entry.rows||[]).filter(row=>row.device_only&&row.creator_id===uid);
  const rows=[...new Map([...localRows,...cloudRows].map(row=>[row.id,row])).values()];
  const partial=cloud.status==='rejected'||device.status==='rejected'||!!cloud.value?.partial;
  if(cloud.status==='rejected'&&device.status==='rejected'&&!rows.length)throw cloud.reason;
  entry.rows=rows;entry.partial=partial;entry.expires=Date.now()+TTL;return {rows,partial};
 }).finally(()=>{if(entry.inflight===request)entry.inflight=null;});
 entry.inflight=request;return request;
}
export function useMyPlaylists(){
 const {user}=useAuth(),uid=user?.id;
 const [playlists,setPlaylists]=useState(()=>cache.get(uid)?.rows||null),[error,setError]=useState(false),[loading,setLoading]=useState(false);
 const owner=useRef(uid),version=useRef(0),account=useRef(uid);account.current=uid;
 const reload=useCallback(async(fresh=true)=>{
  const request=++version.current;setError(false);
  if(!uid){setPlaylists([]);setLoading(false);return;}
  setLoading(true);
  // A cloud timeout must not keep private device collections out of view.
  void listDevicePlaylists(uid).then(rows=>{if(request===version.current&&account.current===uid&&deviceAccountActive(uid)){const previous=(cache.get(uid)?.rows||[]).filter(row=>!row.device_only&&row.creator_id===uid);setPlaylists([...rows,...previous]);}}).catch(()=>{});
  try{const {rows,partial}=await readMine(uid,fresh);if(request===version.current&&account.current===uid){setPlaylists(rows);setError(!!partial);}}
  catch{if(request===version.current&&account.current===uid)setError(true);}
  finally{if(request===version.current)setLoading(false);}
 },[uid]);
 useEffect(()=>{
  owner.current=uid;setPlaylists(cache.get(uid)?.rows||null);
  const partial=event=>{if(event.detail?.uid===uid&&account.current===uid){const rows=cache.get(uid)?.rows;if(rows)setPlaylists(previous=>[...new Map([...(deviceAccountActive(uid)?(previous||[]).filter(row=>row.device_only&&row.creator_id===uid):[]),...rows].map(row=>[row.id,row])).values()])}};
  window.addEventListener(PARTIAL,partial);reload(false);
  const onFocus=()=>reload(false);
  const refresh=coalesce(()=>reload(true),600),storage=event=>{if(event.key==='public:active-account'&&!deviceAccountActive(uid)){const entry=cache.get(uid);if(entry?.rows){entry.rows=entry.rows.filter(row=>!row.device_only);entry.version++;entry.inflight=null;entry.expires=0;}setPlaylists(rows=>rows?.filter(row=>!row.device_only)||[]);}else if(event.key===DEVICE_PLAYLIST_SIGNAL)refresh();};window.addEventListener('playlists:changed',refresh);window.addEventListener('focus',onFocus);window.addEventListener('storage',storage);
  let stop=()=>{};try{if(uid)stop=base44.entities.PlaylistCollaboration.subscribe(refresh);}catch{}
  let stopPlaylists=()=>{};try{if(uid)stopPlaylists=base44.entities.Playlist.subscribe(refresh);}catch{}
  return()=>{version.current++;refresh.cancel();stop();stopPlaylists();window.removeEventListener('playlists:changed',refresh);window.removeEventListener('focus',onFocus);window.removeEventListener(PARTIAL,partial);window.removeEventListener('storage',storage);};
 },[uid,reload]);
 return {playlists:owner.current===uid?playlists:cache.get(uid)?.rows||null,error,loading,reload};
}
