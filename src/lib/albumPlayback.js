// Shuffling changes order, not the identity of the active album.
export function isAlbumQueueActive(albumQueue,queue,currentTrack){
 if(!Array.isArray(albumQueue)||!Array.isArray(queue)||!albumQueue.length||albumQueue.length!==queue.length)return false;
 const ids=new Set(albumQueue.map(track=>track.id));
 if(ids.size!==albumQueue.length||!ids.has(currentTrack?.id))return false;
 const active=new Set(queue.map(track=>track.id));
 return active.size===ids.size&&[...ids].every(id=>active.has(id));
}
