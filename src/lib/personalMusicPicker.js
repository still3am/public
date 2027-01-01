import {freshPickerPart} from './playlistPickerRecovery.js';

// A successful empty read replaces that source, even when another source fails.
// An absent result means no online request was made, not an empty successful read.
export function resolvePersonalPickerParts(previous,results,includeUploads){
 const saved=results[0]?freshPickerPart(previous.saved,results[0]):previous.saved;
 const uploads=!includeUploads?[]:results[1]?freshPickerPart(previous.uploads,results[1]):previous.uploads;
 return {saved,uploads,failed:!results.length||results.some(result=>result.status==='rejected')};
}

// Personal picker rows never go into an AI prompt or a shared catalog.
// Keep the signed-in account's actual downloads available alongside native reads.
export function personalPickerRows({uid,native=[],downloads=[],blocked=new Set(),allowExplicit=true}){
 const permitted=row=>!!row?.id&&!blocked.has(row.uploader_id)&&(allowExplicit||!row.explicit);
 const byId=new Map();
 for(const raw of downloads||[]){
  if(!permitted(raw)||!raw._blob?.size)continue;
  const {_blob,_coverBlob,...track}=raw;
  byId.set(track.id,{...track,_offline:true});
 }
 for(const row of native||[]){
  if(!permitted(row)||!(row.uploader_id===uid||row.is_published===true&&row.approval_status==='approved'))continue;
  if(byId.has(row.id))byId.set(row.id,{...row,_offline:true});
  else byId.set(row.id,row);
 }
 return [...byId.values()];
}
// Manual-only entries are deliberately not added to the public mix shortlist.
export function mergeManualTracks(catalog,personal){
 const rows=new Map((catalog||[]).filter(row=>row?.id).map(row=>[row.id,row]));
 for(const row of personal||[]){
  if(!row?.id)continue;
  if(!rows.has(row.id))rows.set(row.id,row);
  else if(row._offline)rows.set(row.id,{...rows.get(row.id),_offline:true});
 }
 return [...rows.values()];
}
export function containsManualOnlyTracks(ids,catalog){
 const publicIds=new Set((catalog||[]).map(row=>row?.id));
 return (ids||[]).some(id=>!publicIds.has(id));
}
