// Genre playlists render a release hero inside the persistent Search tab.
export function isGenreMixArtworkRoute(location){
 const path=location?.pathname?.replace(/\/+$/,'');
 if(path!=='/search')return false;
 const params=new URLSearchParams(location.search||'');
 return !!(params.get('genre')?.trim()&&params.get('mix')?.trim()&&!params.get('q')?.trim());
}
