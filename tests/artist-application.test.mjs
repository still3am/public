import assert from 'node:assert/strict';
import {submitArtistApplication,validateArtistApplication,normalizeMusicLink,readArtistApplication} from '../src/lib/artistApplication.js';
import {reviewArtistApplication} from '../src/lib/reviewArtistApplication.js';
import {readAdminRows} from '../src/lib/adminData.js';
import {readArtistDraft,saveArtistDraft,clearArtistDraft} from '../src/lib/artistApplicationDraft.js';
const storage=new Map();globalThis.localStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
globalThis.window={dispatchEvent(){}};
let actor={id:'member',role:'user'},rows=[],creates=0,mode='',member={id:'member',role:'user',creator_role:'listener'},updates=0;
const client={auth:{me:async()=>actor},entities:{ArtistApplication:{
 filter:async query=>rows.filter(row=>Object.entries(query).every(([k,v])=>row[k]===v)),
 get:async id=>{const row=rows.find(r=>r.id===id);if(!row)throw Error('Application missing');assert(actor.role==='admin'||row.user_id===actor.id);return {...row};},
 create:async data=>{assert.equal(actor.role,'user');assert.equal(data.user_id,actor.id);assert.equal(data.status,'pending');creates++;if(mode==='denied')throw Object.assign(Error('Permission denied'),{status:403});if(mode==='not-saved')return {id:'missing'};const row={id:'app'+creates,...data};rows.push(row);if(mode==='lost')throw Error('Response lost');return {...row};},
 update:async(id,patch)=>{assert.equal(actor.role,'admin');updates++;if(mode==='review-fail')throw Error('Review write unavailable');Object.assign(rows.find(r=>r.id===id),patch);if(mode==='review-lost')throw Error('Response lost');return rows.find(r=>r.id===id);}
 },User:{get:async()=>({...member}),update:async(id,patch)=>{assert.equal(actor.role,'admin');Object.assign(member,patch);}},PublicProfile:{filter:async()=>[{id:'profile'}],update:async()=>{assert.equal(actor.role,'admin');}}}};
const draft={artist_name:'Artist',genre:'Soul',bio:'I make independent soul music and perform original songs.',music_url:'example.com/artist',confirm:true};
assert.equal(normalizeMusicLink(draft.music_url),'https://example.com/artist');assert(!normalizeMusicLink('javascript:alert(1)'));assert(!normalizeMusicLink('https://user:pass@example.com'));
assert.deepEqual(validateArtistApplication(draft),{});assert.deepEqual(validateArtistApplication({...draft,bio:'',music_url:'',music_details_skipped:true}),{});assert(validateArtistApplication({...draft,bio:'',music_url:'',music_details_skipped:true,confirm:false}).confirm);const invalid=validateArtistApplication({...draft,artist_name:'a',bio:'short',music_url:'bad',confirm:false});for(const field of ['artist_name','bio','music_url','confirm'])assert(invalid[field]);
const original=readArtistDraft('member');saveArtistDraft('member',{...original,...draft});assert.equal(readArtistDraft('member').bio,draft.bio);assert.equal(readArtistDraft('other').artist_name,'');
const first=submitArtistApplication(client,'member',draft,original.submission_key),second=submitArtistApplication(client,'member',draft,original.submission_key);assert.equal(first,second);const saved=await first;assert.equal(saved.status,'pending');assert.equal(creates,1);assert.equal((await readArtistApplication(client,'member')).id,saved.id);
await submitArtistApplication(client,'member',draft,'another-submission-key');assert.equal(creates,1,'pending application prevents duplicate retry');
actor={id:'admin',role:'admin'};assert.equal((await readAdminRows(client,'ArtistApplication',{status:'pending'}))[0].id,saved.id);
mode='review-lost';await reviewArtistApplication(client,saved,true,'Approved.');assert.equal(member.creator_role,'artist');assert.equal(rows[0].status,'approved');assert.equal(rows[0].review_note,'Approved.');assert.equal((await readAdminRows(client,'ArtistApplication',{status:'pending'})).length,0);
rows[0].status='pending';member.creator_role='listener';mode='review-fail';await assert.rejects(reviewArtistApplication(client,saved,true),/unavailable/);assert.equal(rows[0].status,'pending');assert.equal(member.creator_role,'artist');await assert.rejects(reviewArtistApplication(client,saved,false),/already granted/);mode='';await reviewArtistApplication(client,saved,true);assert.equal(rows[0].status,'approved');
actor={id:'member',role:'user'};assert.equal((await readArtistApplication(client,'member')).status,'approved');await assert.rejects(reviewArtistApplication(client,saved,false),/Administrator/);
rows=[];member.creator_role='listener';mode='lost';const lost=await submitArtistApplication(client,'member',draft,'lost-response-key-123');assert(lost.id);const count=creates;await submitArtistApplication(client,'member',draft,'lost-response-key-123');assert.equal(creates,count);
rows=[];mode='denied';await assert.rejects(submitArtistApplication(client,'member',draft,'denied-response-key'),/Permission/);assert.equal(readArtistDraft('member').bio,draft.bio,'failed submission retains draft');
mode='not-saved';await assert.rejects(submitArtistApplication(client,'member',draft,'missing-response-key'),/missing|confirmed/);
mode='';actor={id:'another',role:'user'};const before=creates;await assert.rejects(submitArtistApplication(client,'member',draft,'wrong-account-key-1'),/account changed/);assert.equal(creates,before);
clearArtistDraft('member');assert.equal(readArtistDraft('member').bio,'');
console.log('PASS application validation, account drafts, repeated taps, saved read-back, Admin listing/review, lost responses, permission failure and account switching');
