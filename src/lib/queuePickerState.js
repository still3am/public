import {normalizeSearch} from "./searchMatching.js";
export function makePickerSearchIndex(rows){
 return rows.map(track=>({track,text:normalizeSearch([track.title,track.artist,track.album_name,track.uploader_name].filter(Boolean).join(" "))}));
}
export function searchPickerIndex(index,query){
 if(!String(query||"").trim())return index.map(row=>row.track);
 const phrase=normalizeSearch(query);if(!phrase)return [];
 const tokens=phrase.split(" ");
 return index.filter(row=>tokens.every(token=>row.text.includes(token))).map(row=>row.track);
}
export function confirmedPickerIds(playlist,chosenIds,queue,current){
 return new Set(playlist?chosenIds||[]:[...(queue||[]).map(track=>track?.id),current].filter(Boolean));
}
export function pendingPickerIds(pending,confirmed){
 return new Set([...pending.keys()].filter(id=>!confirmed.has(id)));
}
