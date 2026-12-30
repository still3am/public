// Account-keyed SupportWorkspace owns one of these. No receipt token is put
// in the URL, diagnostic output or a cache key. Object identity distinguishes
// a newly imported capability even if its ticket ID matches an older one.
export function createSupportScope(){
 let version=0;
 return {advance(){return ++version;},capture(){return version;},isCurrent(candidate){return candidate===version;}};
}
export function readTicketView(value,receipt,linked,uid){
 const empty={ticket:null,error:'',retryable:false};
 if(!receipt||uid&&linked&&linked!==receipt.id||value?.receipt!==receipt)return empty;
 return {ticket:value.ticket?.id===receipt.id?value.ticket:null,error:typeof value.error==='string'?value.error:'',retryable:value.retryable===true};
}
export function appendSupportPage(previous,incoming){
 const rows=new Map();
 for(const row of [...previous,...incoming]){
  if(typeof row?.id==='string'&&row.id)rows.set(row.id,row);
 }
 return [...rows.values()];
}
