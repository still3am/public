import {readAllPages} from './readPages.js';
import {withReadTimeout} from './readTimeout.js';
// The owner list is native and never waits on a metered collaboration lookup.
export function loadOwnedPlaylistList(client,uid){
 return readAllPages(options=>client.entities.Playlist.filter({creator_id:uid},{sort:'-created_date',...options})).then(rows=>rows.filter(row=>row?.id&&row.creator_id===uid));
}
// Membership lists are authorized by the server, including private playlists
// and owner blocks. Legacy rows alone never grant editing access.
export async function loadSharedPlaylistList(client,uid,loadPlaylist,{gatewayTimeout=7000,deadline=Date.now()+15000}={}){
 try{
   const response=await withReadTimeout(client.functions.invoke('securityGateway',{entity:'Playlist',action:'collaborationList',args:[]}),gatewayTimeout);
   if(!Array.isArray(response?.data?.result))throw Error('Shared playlists could not load.');
   return {rows:response.data.result,partial:false};
 }catch{
   const found=[];
   if(Date.now()>=deadline)return {rows:found,partial:true};
   try{
    const legacy=await readAllPages(options=>client.entities.PlaylistCollaboration.filter({member_ids:uid},{...options}));
    for(const id of [...new Set(legacy.map(row=>row.playlist_id).filter(Boolean))]){
     if(Date.now()>=deadline)break;
     try{const playlist=await loadPlaylist(id);if(playlist?.creator_id!==uid&&playlist?.collaborator_ids?.includes(uid))found.push(playlist);}catch{/* Never infer current access from an old invitation. */}
    }
   }catch{/* The partial flag exposes failed shared-list recovery. */}
   return {rows:found,partial:true};
 }
}
export async function loadMyPlaylistList(client,uid,loadPlaylist,{onOwned,ownedTimeout=15000,sharedTimeout=15000,gatewayTimeout=7000}={}){
 const owned=withReadTimeout(loadOwnedPlaylistList(client,uid),ownedTimeout).then(rows=>{onOwned?.(rows);return rows});
 const shared=withReadTimeout(loadSharedPlaylistList(client,uid,loadPlaylist,{gatewayTimeout:Math.min(gatewayTimeout,sharedTimeout),deadline:Date.now()+sharedTimeout}),sharedTimeout);
 const [a,b]=await Promise.allSettled([owned,shared]);
 const status=Number(a.reason?.response?.status??a.reason?.status);
 const ownRows=a.status==='fulfilled'?a.value:[];
 const sharedRows=b.status==='fulfilled'?b.value.rows:[];
 return {rows:[...new Map([...ownRows,...sharedRows].filter(row=>row?.id).map(row=>[row.id,row])).values()],
   partial:a.status==='rejected'||b.status==='rejected'||!!b.value?.partial,ownedFailed:a.status==='rejected',ownedDenied:[401,403].includes(status)};
}