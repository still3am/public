import assert from 'node:assert/strict';
import fs from 'node:fs';
const source=fs.readFileSync(new URL('../base44/functions/deleteMyAccount/entry.ts',import.meta.url),'utf8');
const start=source.indexOf(' const groups=await collect(s,');const end=source.indexOf(' const queries={',start);
assert.ok(start>0&&end>start);
const cleanup=new Function('s','id','collect','return (async()=>{'+source.slice(start,end)+'})()');
let chats=[{id:'group',is_group:true,participant_ids:['gone','remaining'],participant_names:['Gone','Remaining'],participant_avatars:['gone-avatar','remaining-avatar'],admin_ids:['gone'],invited_ids:[],muted_ids:['gone','remaining'],pinned_ids:['gone'],archived_ids:['gone'],group_reads:'{"gone":"2026-01-01","remaining":"2026-01-01"}',last_sender_id:'gone'},{id:'other',is_group:true,participant_ids:['x','y'],participant_names:['X','Y'],admin_ids:['x']}];
let messages=[{id:'own',conversation_id:'group',sender_id:'gone',recipient_ids:['remaining'],text:'old authored'},{id:'reply',conversation_id:'group',sender_id:'remaining',recipient_ids:['gone'],reply_to_id:'own',reply_preview:'old authored',text:'Keep this reply'}];
let typing=[{user_id:'remaining',recipient_ids:['gone','x']}];
function matches(row,q){return Object.entries(q).every(([k,v])=>k==='$or'?v.some(x=>matches(row,x)):typeof v==='object'&&v!==null?(v.$in? v.$in.some(x=>Array.isArray(row[k])?row[k].includes(x):row[k]===x):v.$exists!==undefined?(row[k]!==undefined)===v.$exists:false):row[k]===v);}
function transform(row,op){if(op.$set)Object.assign(row,structuredClone(op.$set));if(op.$pull)for(let [k,v] of Object.entries(op.$pull))row[k]=(row[k]||[]).filter(x=>x!==v);}
const store={Conversation:chats,Message:messages,MessageTyping:typing};
const entities=Object.fromEntries(Object.entries(store).map(([name,rows])=>[name,{get:async(id)=>structuredClone(rows.find(x=>x.id===id)),updateMany:async(q,op)=>{for(const row of rows.filter(x=>matches(x,q)))transform(row,op);return {success:true};}}]));
await cleanup({entities},'gone',async(s,name,q)=>structuredClone(store[name].filter(x=>matches(x,q))));
assert.deepEqual(chats[0].participant_ids,['remaining']);
assert.deepEqual(chats[0].admin_ids,['remaining']);
assert.deepEqual(chats[0].participant_names,['Remaining']);
assert.deepEqual(chats[0].muted_ids,['remaining']);
assert.equal(JSON.parse(chats[0].group_reads).gone,undefined);
assert.deepEqual(chats[1].participant_ids,['x','y']);
assert.equal(messages[1].text,'Keep this reply');
assert.equal(messages[1].reply_preview,'');
assert.deepEqual(messages[1].recipient_ids,[]);
assert.deepEqual(typing[0].recipient_ids,['x']);
assert.match(source,/Conversation:\{participant_ids:\{\$in:\[id\]\},is_group:\{\$ne:true\}\}/);
assert.match(source,/MessagePreference:\{user_id:id\},MessageTyping:\{user_id:id\}/);
console.log('Account messaging cleanup preserves unrelated groups and remaining group messages.');
