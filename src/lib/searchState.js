export function searchKey(uid,scope,term){return JSON.stringify([uid||'',scope||'all',term.trim()])}
export const EMPTY_SEARCH=Object.freeze({tracks:[],artists:[],people:[],playlists:[]});
export function pendingSearch(key,term,cached){
 return {key,results:cached||EMPTY_SEARCH,searching:!!term,failed:false,peopleFailed:false}
}
export function searchStateFor(state,key,term,cached){
 return state?.key===key?state:pendingSearch(key,term,cached)
}