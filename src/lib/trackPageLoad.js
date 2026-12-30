import {withReadTimeout} from './readTimeout.js';
import {entityRows} from './entityRows.js';
// Preserve the existing authenticated SDK read and exact-ID fallback. Never
// retry an authorization denial, timeout, or obsolete request; a metered denial may still permit a separate public metadata-only read.
export async function loadTrackPage(client,id,isCurrent=()=>true,readPublicMetadata=null){
 if(typeof id!=="string"||!id||!isCurrent())return null;
 let row;
 try{row=await withReadTimeout(client.entities.Track.get(id),12000);}
 catch(error){
  if(!isCurrent())return null;
  const status=Number(error?.status??error?.response?.status);
  if([401,403,404].includes(status))return null;
  if(status===402&&typeof readPublicMetadata==='function'){
   // Metadata is independently permitted; do not request a signed link again.
   const page=await withReadTimeout(readPublicMetadata({id,is_published:true,approval_status:'approved'},{limit:1}),12000);
   const publicRow=entityRows(page).find(item=>item?.id===id&&item.is_published===true&&item.approval_status==='approved');
   return isCurrent()&&publicRow?publicRow:null;
  }
  if([402,408,429].includes(status))throw error;
  const rows=entityRows(await withReadTimeout(client.entities.Track.filter({id},"-created_date",1),12000));
  row=rows.find(item=>item?.id===id);
  if(!row)throw error;
 }
 return isCurrent()&&row?.id===id?row:null;
}
