// Unsaved discussion drafts exist only in the active tab and are scoped to
// the signed-in account, exact Moment or Note revision, never sent automatically.
const prefix='public:moment-comment-draft:';
const id=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(value);
const tokenId=value=>typeof value==='string'&&/^[a-zA-Z0-9-]{8,100}$/.test(value);
const draftKey=(uid,post)=>{if(!id(uid)||typeof post?.id!=='string'||!post.id||post.id.length>350)return null;const note=post.discussion?.note_key;if(note!==undefined&&(typeof note!=='string'||note.length>350))return null;return prefix+JSON.stringify([uid,post.id,note||'']);};
const expiry=post=>{if(post?.discussion?.note_key){try{return Date.parse(JSON.parse(post.discussion.note_key)[1]);}catch{return NaN;}}return post?.lifetime==='24h'?Date.parse(post.expires_at):Infinity;};
const fresh=()=>({body:'',gif:'',reply:null,requestId:crypto.randomUUID()});
function clean(input){return {body:typeof input?.body==='string'?input.body.slice(0,1000):'',gif:typeof input?.gif==='string'&&/^[a-zA-Z0-9]{1,64}$/.test(input.gif)?input.gif:'',reply:id(input?.reply?.parent)?{parent:input.reply.parent,label:String(input.reply.label||'').slice(0,100)}:null,requestId:tokenId(input?.requestId)?input.requestId:crypto.randomUUID()};}
export function readCommentDraft(uid,post,now=Date.now()){
 const key=draftKey(uid,post),until=expiry(post);if(!key||!(until>now))return fresh();
 try{const value=JSON.parse(sessionStorage.getItem(key)||'null');if(!value||!Number.isFinite(value.at)||value.at>now||now-value.at>=86400000){sessionStorage.removeItem(key);return fresh();}return clean(value);}catch{return fresh();}
}
export function updateCommentDraft(previous,changes){
 const next=clean({...previous,...changes});
 if(next.body!==previous.body||next.gif!==previous.gif||(next.reply?.parent||'')!==(previous.reply?.parent||''))next.requestId=crypto.randomUUID();
 return next;
}
export function saveCommentDraft(uid,post,draft,now=Date.now()){
 const key=draftKey(uid,post);if(!key||!(expiry(post)>now))return;
 const data=clean(draft);
 try{if(data.body.trim()||data.gif)sessionStorage.setItem(key,JSON.stringify({...data,at:now}));else sessionStorage.removeItem(key);}catch{}
}
export function clearCommentDraft(uid,post,expectedRequest){
 const key=draftKey(uid,post);if(!key)return false;
 try{const old=JSON.parse(sessionStorage.getItem(key)||'null');if(expectedRequest&&old?.requestId!==expectedRequest)return false;sessionStorage.removeItem(key);return true;}catch{return false;}
}
export function clearAllCommentDrafts(){try{for(const k of Object.keys(sessionStorage))if(k.startsWith(prefix))sessionStorage.removeItem(k);}catch{}}
