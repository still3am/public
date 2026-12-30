// The picker selects only the rows rendered in the current result view.
export const PLAYLIST_SELECTION_LIMIT=5000;
export function validSelectedSongs(selected,eligible){return new Set([...selected].filter(id=>eligible.has(id)));}
export function selectShownSongs(selected,shown,eligible,limit=PLAYLIST_SELECTION_LIMIT){
 const next=validSelectedSongs(selected,eligible),rows=[...new Set(shown)].filter(id=>eligible.has(id));
 if(rows.length&&rows.every(id=>next.has(id))){rows.forEach(id=>next.delete(id));return {selected:next,limited:false};}
 let limited=false;
 for(const id of rows){if(next.has(id))continue;if(next.size>=limit){limited=true;continue;}next.add(id);}
 return {selected:next,limited};
}
