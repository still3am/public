let pending=null;
export function stageTake(owner,id,blob,title){
  if(!owner||!id||!blob?.size||blob.type!=='audio/wav')throw Error('Missing studio audio');
  const name=String(title||'').replace(/[^\p{L}\p{N} _-]/gu,'').trim().slice(0,90)||'Public Studio';
  pending={owner,id,file:new File([blob],name+'.wav',{type:'audio/wav'}),expires:Date.now()+600000};
}
export function readTake(owner,id){
  if(pending&&pending.expires<=Date.now())pending=null;
  return pending&&pending.owner===owner&&pending.id===id?pending.file:null;
}
export function clearTake(){pending=null;}
if(typeof window!=='undefined')window.addEventListener('account:cleared',clearTake);