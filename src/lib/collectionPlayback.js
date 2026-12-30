import {playlistQueueMatches} from "./playlistPresentation.js";

// Shuffling should change the actual starting queue, not merely flip a player
// setting while passing the original ranking order. Preserve the whole set.
export function collectionQueueActive(tracks,queue,currentTrack) {
 return tracks.some(track=>track.id===currentTrack?.id)&&playlistQueueMatches(tracks,queue);
}
export function collectionPlaybackQueue(tracks,shuffle=false,random=Math.random) {
 const queue=[...tracks];
 if(shuffle) for(let i=queue.length-1;i>0;i--){
  const j=Math.floor(random()*(i+1));
  [queue[i],queue[j]]=[queue[j],queue[i]];
 }
 return queue;
}
