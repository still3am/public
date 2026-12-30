import {readAllPages} from './readPages.js';
import {withReadTimeout} from './readTimeout.js';

const STATUS=new Set(['pending','approved','rejected','withdrawn']);
export const PUBLICATION_STATUS_FIELDS=['id','owner_id','source_track_id','status','review_note','catalog_track_id','created_date'];

// Always use the caller's own identity, including when the caller is an admin.
// Never put snapshots, file URIs, review locks or retained file data into UI state.
export function publicationStatusRow(row,uid,trackId){
 if(!uid||row?.owner_id!==uid||typeof row.id!=='string'||!row.id||typeof row.source_track_id!=='string'||!row.source_track_id||(trackId&&row.source_track_id!==trackId)||!STATUS.has(row.status))return null;
 return {id:row.id,source_track_id:row.source_track_id,status:row.status,review_note:typeof row.review_note==='string'?row.review_note.slice(0,1000):'',catalog_track_id:typeof row.catalog_track_id==='string'?row.catalog_track_id:'',created_date:row.created_date};
}
async function requireOwner(client,uid){
 const me=await withReadTimeout(client.auth.me(),12000);
 if(!uid||me?.id!==uid||me.disabled||me.is_blocked)throw Error('Your account changed.');
}
export async function readOwnPublicationIndex(client,uid){
 await requireOwner(client,uid);
 const rows=await readAllPages(options=>client.entities.CatalogSubmission.filter({owner_id:uid},{...options,limit:200,sort:'-created_date',fields:PUBLICATION_STATUS_FIELDS}));
 await requireOwner(client,uid);
 const byTrack=new Map();
 // Newest status per private source, matching the original per-card review status.
 for(const row of rows){
  const item=publicationStatusRow(row,uid);
  if(!item)throw Error('Review status response could not be verified.');
  if(!byTrack.has(item.source_track_id))byTrack.set(item.source_track_id,item);
 }
 return byTrack;
}
