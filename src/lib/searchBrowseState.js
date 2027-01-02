// Empty snapshots are authoritative revocation/reset signals from catalogCache.
export function browseSnapshot(previous,rows,complete){
 if(!Array.isArray(rows))return previous;
 if(!rows.length)return [];
 return complete&&rows.length<previous.length?previous:rows;
}
export function browseFailure(error){
 const status=Number(error?.response?.status??error?.status??error?.statusCode);
 if(status===401||status===403)return {clear:true,retry:false,message:"The music catalog is unavailable for this account."};
 if(status===402)return {clear:false,retry:false,message:"The music catalog is temporarily unavailable."};
 return {clear:false,retry:true,message:"The catalog will refresh when the connection returns."};
}
