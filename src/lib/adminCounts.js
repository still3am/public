// Independent, read-only dashboard counts. Unknown is never displayed as zero.
const KEYS=["catalog","submissions","reports","support"];
export async function readAdminCounts(readers){
 const results=await Promise.allSettled(KEYS.map(key=>Promise.resolve().then(()=>readers[key]())));
 const counts={},unavailable=[];
 results.forEach((result,i)=>{
  if(result.status==="fulfilled"&&Number.isSafeInteger(result.value)&&result.value>=0)counts[KEYS[i]]=result.value;
  else unavailable.push(KEYS[i]);
 });
 if(Number.isSafeInteger(counts.catalog)&&Number.isSafeInteger(counts.submissions)&&Number.isSafeInteger(counts.catalog+counts.submissions))counts.pending=counts.catalog+counts.submissions;
 else unavailable.push("pending");
 return {counts,unavailable};
}
export function describeAdminCount(stats,unavailable,key,loading){
 const n=stats[key],known=Number.isSafeInteger(n)&&n>=0;
 const stale=known&&unavailable.includes(key);
 return {fresh:known&&!stale,stale,text:known?n.toLocaleString()+(stale?" · old":""):loading?"…":"—",label:known?(stale?"Last known count: ":"Count: ")+n:loading?"Updating count":"Count unavailable"};
}
