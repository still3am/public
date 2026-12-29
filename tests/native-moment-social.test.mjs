import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
class ActorError extends Error{constructor(status,message){super(message);this.status=status;}}
class Actor{}
function makeActor(file,name,db,account){
 const clone=value=>JSON.parse(JSON.stringify(value));
 const match=(row,query)=>Object.entries(query||{}).every(([key,value])=>{
  if(key==='$or')return value.some(q=>match(row,q));
  if(key==='$and')return value.every(q=>match(row,q));
  if(value&&typeof value==='object')return Object.entries(value).every(([op,arg])=>op==='$exists'?Object.hasOwn(row,key)===arg:op==='$ne'?row[key]!==arg:op==='$in'?arg.includes(row[key]):op==='$gte'?row[key]>=arg:false);
  return row[key]===value;
 });
 let serial=0;
 const entities=Object.fromEntries(Object.entries(db).map(([name,list])=>[name,{
  get:async id=>{const found=list.find(r=>r.id===id);if(!found)throw new ActorError(404,'missing');return clone(found);},
  filter:async(q,sort,limit=500,offset=0)=>clone(list.filter(row=>match(row,q)).slice(offset,offset+(typeof sort==='object'?sort.limit||500:limit))),
  create:async data=>{const item={...clone(data),id:'record-'+(++serial),created_date:new Date().toISOString()};list.push(item);return clone(item);},
  update:async(id,data)=>{const item=list.find(row=>row.id===id);Object.assign(item,clone(data));return clone(item);},
  updateMany:async(q,ops)=>{for(const row of list.filter(row=>match(row,q))){Object.assign(row,clone(ops.$set||{}));for(const [k,v] of Object.entries(ops.$addToSet||{}))row[k]=[...new Set([...(row[k]||[]),v])];for(const [k,v] of Object.entries(ops.$pull||{}))row[k]=(row[k]||[]).filter(x=>x!==v);}},
  delete:async id=>{const index=list.findIndex(row=>row.id===id);if(index>=0)list.splice(index,1);},
  deleteMany:async q=>{for(let i=list.length-1;i>=0;i--)if(match(list[i],q))list.splice(i,1);}
 }]));
 const source=fs.readFileSync(file,'utf8').replace(/^import .*;\n/gm,'').replace('export default class '+name,'class '+name);
 const Type=new Function('Actor','ActorError','createClientFromRequest','crypto',source+';return '+name)(Actor,ActorError,()=>({auth:{me:async()=>account}}),crypto);
 const actor=new Type();actor.client={asServiceRole:{entities}};
 return (payload,identity={type:'authenticated',userId:account.id})=>actor.interact(payload,{identity,request:{}});
}
const now=Date.now(),until=new Date(now+3600000).toISOString(),key=JSON.stringify(['native:p-owner',until]),scope='note:owner:'+key;
const db={User:['viewer','owner','other','blocked'].map(id=>({id,role:'user'})),PublicProfile:['viewer','owner','other','blocked'].map(user_id=>({id:'p-'+user_id,user_id,visible:true,profile_private:false,updated_date:new Date(now-1000).toISOString(),...(user_id==='owner'?{public_song_note:{mode:'song',track_id:'t1',expires_at:until}}:{})})),Block:[{user_id:'blocked',blocked_user_id:'viewer'}],Track:[{id:'t1',uploader_id:'public-catalog-v1',is_published:true,approval_status:'approved'}],Moment:[{id:'moment',user_id:'owner',status:'published',lifetime:'keep',media:[],liker_ids:['other','blocked'],emoji_reactions:[],reaction_revision:null}],NoteReaction:[{id:'old',profile_id:'owner',note_key:'old',user_id:'viewer',emoji:'😂'}],MomentComment:[{id:'wrong-note',moment_id:scope,note_owner:'owner',note_key:'old',note_expires_at:until,user_id:'other',status:'published',body:'Not this Note'}]};
const user=db.User[0],moment=makeActor('base44/actors/PublicMomentDiscussion/entry.ts','PublicMomentDiscussion',db,user),note=makeActor('base44/actors/PublicNoteSocial/entry.ts','PublicNoteSocial',db,user);
const m=(action,data={})=>moment({id:'moment',action,...data});
const n=(action,data={})=>note({owner:'owner',key,action,...data});
assert.equal((await m('react',{emoji:'❤️'})).reactions.total,2);
assert.equal((await m('react',{emoji:'🔥'})).reactions.mine,'🔥');
assert.equal((await m('react',{emoji:''})).reactions.total,1);
assert.deepEqual(db.Moment[0].liker_ids,['other','blocked']);
assert.deepEqual(await m('comment',{body:'ordinary text',request_id:'request-1'}),{nativeUnsupported:true});
assert.equal((await m('comment',{body:'🔥',request_id:'request-1'})).success,true);
assert.equal((await m('comment',{body:'🔥',request_id:'request-1'})).success,true);
let comments=await m('comments');assert.equal(comments.items.length,1);
assert.equal((await m('delete_comment',{comment_id:comments.items[0].id})).success,true);
db.Moment[0].lifetime='24h';assert.deepEqual(await m('comments'),{nativeUnsupported:true});db.Moment[0].lifetime='keep';
await assert.rejects(()=>moment({id:'moment',action:'comments'},{type:'anonymous'}),e=>e.status===401);
assert.equal((await n('note_reactions')).total,0);
assert.equal((await n('react_note',{emoji:'🔥'})).mine,'🔥');
assert.equal((await n('react_note',{emoji:''})).mine,'');
assert.equal(db.NoteReaction.find(row=>row.id==='old').emoji,'😂');
assert.equal((await n('comments')).items.length,0);
assert.equal((await n('comment',{body:'🙌',request_id:'request-note'})).success,true);
comments=await n('comments');assert.equal(comments.items.length,1);
assert.equal(db.MomentComment.find(row=>row.id===comments.items[0].id).note_key,key);
assert.equal((await n('delete_comment',{comment_id:comments.items[0].id})).success,true);
db.PublicProfile[1].profile_private=true;await assert.rejects(()=>n('note_reactions'),e=>e.status===403);db.PublicProfile[1].profile_private=false;
db.PublicProfile[1].public_song_note.expires_at=new Date(Date.now()-1000).toISOString();await assert.rejects(()=>n('comments'),e=>e.status===404);
console.log('PASS native Moments and exact-revision Note discussion, legacy null revision, blocked aggregates, idempotent emoji comments, removal, privacy and expiration.');
