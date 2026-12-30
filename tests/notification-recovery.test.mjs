import {recapNoticeFilter} from '../src/lib/recapRelease.js';
import {markNotificationRead,markAllNotificationsRead} from '../src/lib/notificationRead.js';
import fs from 'node:fs';import assert from 'node:assert/strict';
globalThis.window={dispatchEvent(){}};
let slots=[],index=0,state={},failRead=false,failWrite=false,allAction='',failActors=false,visibleTrack=true;
const records=Array.from({length:120},(_,i)=>({id:String(i),user_id:'owner',actor_id:'actor',...(i===0?{track_id:'song'}:{}),read:false,created_date:'2026-01-01T00:00:00Z'}));
const matches=(row,q)=>Object.entries(q).every(([key,value])=>{
 if(key==='$or')return value.some(option=>matches(row,option));
 if(value&&typeof value==='object')return Object.entries(value).every(([op,operand])=>{
  if(op==='$lte')return row[key]<=operand;
  if(op==='$gte')return row[key]>=operand;
  if(op==='$ne')return row[key]!==operand;
  throw Error('Unsupported fixture predicate '+op);
 });
 return row[key]===value;
});
const sdk={auth:{me:async()=>({id:'owner'})},entities:{Notification:{get:async id=>structuredClone(records.find(row=>row.id===id)),updateMany:async(q,patch)=>{if(failWrite)throw Error('Offline');allAction=q.created_date?'nativeAll':'nativeOne';records.filter(row=>matches(row,q)).forEach(row=>Object.assign(row,patch.$set));},filter:async(q,opts)=>{if(failRead)throw Error('Offline');if(typeof opts==='string')return records.filter(row=>matches(row,q)).slice(0,1);const start=Number(opts.cursor)||0;return {items:records.slice(start,start+50),has_more:start+50<records.length,next_cursor:start+50<records.length?String(start+50):null};},count:async()=>records.filter(n=>!n.read).length,update:async()=>{if(failWrite)throw Error('Offline');},subscribe:()=>()=>{}},Track:{}},functions:{invoke:async(name,body)=>{allAction=body.action;if(body.action==='markAllRead')records.forEach(n=>n.read=true);return {data:{success:true}};}}};
globalThis.__deps={recapNoticeFilter,base44:sdk,notificationReadDatabase:sdk,readTrackMetadata:async()=>visibleTrack?[{id:'song',title:'Known Track'}]:[],markNotificationRead,markAllNotificationsRead,useAuth:()=>({user:{id:'owner'}}),getUsersByIds:async()=>{if(failActors)throw Error("Profile lookup unavailable");return [{id:"actor",display_name:"Sender"}];},coalesce:fn=>Object.assign(fn,{cancel(){}})};
globalThis.__hooks={useRef:v=>{const i=index++;return slots[i]??=({current:v});},useState:v=>{const i=index++;if(!(i in state))state[i]=v;return [state[i],next=>state[i]=typeof next==='function'?next(state[i]):next];},useCallback:fn=>fn,useEffect:()=>{}};
let code=fs.readFileSync('src/hooks/useNotifications.js','utf8').replace(/import[\s\S]*?from\s*["'][^"']+["'];?/g,'');
code='const useArtistReleases=()=>({items:[],unread:0,error:false,markRead:async()=>{},refresh(){}});const reportActionError=()=>{};const {useCallback,useEffect,useRef,useState}=globalThis.__hooks;const {recapNoticeFilter,base44,readTrackMetadata,notificationReadDatabase,markNotificationRead,markAllNotificationsRead,useAuth,getUsersByIds,coalesce}=globalThis.__deps;\n'+code;
const {useNotifications}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
const render=()=>{index=0;return useNotifications();};
let n=render();await n.reload();n=render();assert.equal(n.notifications.length,50);assert.equal(n.unreadCount,120);await n.loadMore();n=render();assert.equal(n.notifications.length,100);await n.loadMore();n=render();assert.equal(n.notifications.length,120);assert.equal(n.hasMore,false);
console.log('PASS older notification pages load without losing current items');
failWrite=true;await n.markAsRead('0');n=render();assert.equal(n.notifications[0].read,false);assert.equal(n.unreadCount,120);failWrite=false;
console.log('PASS failed read update rolls back UI and count');
failRead=true;await n.reload();n=render();assert.equal(n.notifications.length,120);assert.equal(n.error,true);failRead=false;
console.log('PASS failed refresh keeps loaded notifications');
assert.equal(n.notifications[0].actor.display_name,'Sender');failActors=true;await n.reload();n=render();assert.equal(n.notifications[0].actor.display_name,'Sender');failActors=false;
console.log('PASS transient profile lookup failure preserves notification sender');
assert.equal(n.notifications[0].track?.id,'song');visibleTrack=false;await n.reload();n=render();assert.equal(n.notifications[0].track,null);visibleTrack=true;
console.log('PASS unavailable track metadata is not restored from an earlier response');

await n.markAllAsRead();n=render();assert.equal(allAction,'nativeAll');assert.equal(n.unreadCount,0);assert(n.notifications.every(n=>n.read));
console.log('PASS mark-all confirms native read flags and updates visible inbox');
// Notification permission regression: field-create checks run before payload data exists.
const notificationSchema=JSON.parse(fs.readFileSync('base44/entities/Notification.jsonc','utf8'));
const allowsNotification=(rule,caller,record={})=>{
 if(rule===false)return false;
 if(rule===undefined||rule===true)return true;
 if(rule.$or)return rule.$or.some(item=>allowsNotification(item,caller,record));
 if(rule.$and)return rule.$and.every(item=>allowsNotification(item,caller,record));
 if(rule.user_condition)return !!caller&&Object.entries(rule.user_condition).every(([key,value])=>caller[key]===value);
 return Object.entries(rule).every(([key,value])=>{
  if(value==='{{user.id}}'&&!caller)return false;
  return (key.startsWith('data.')?record[key.slice(5)]:record[key])===(value==='{{user.id}}'?caller.id:value);
 });
};
const member={id:'sender',role:'user'},admin={id:'admin',role:'admin'},recipient={id:'recipient',role:'user'};
const delivery={user_id:'recipient',type:'track_shared',actor_id:'sender',actor_name:'Sender',actor_avatar_url:'',track_id:'song',comment:'Listen to this'};
assert(allowsNotification(notificationSchema.rls.create,member,delivery));
for(const key of Object.keys(delivery)){
 const rules=notificationSchema.properties[key].rls||{};
 const createRule=Object.hasOwn(rules,'create')?rules.create:rules.write;
 assert(allowsNotification(createRule,member,{}),key+' must allow member creation without submitted data');
 assert(allowsNotification(createRule,admin,{}),key+' must allow admin creation without submitted data');
 assert(!allowsNotification(createRule,null,{}),key+' must deny anonymous creation');
 assert.equal(rules.update,false,key+' must not change after delivery');
}
assert(!allowsNotification(notificationSchema.rls.create,member,{...delivery,actor_id:'impersonated'}));
assert(!allowsNotification(notificationSchema.rls.create,member,{...delivery,type:'support_reply'}));
assert(!allowsNotification(notificationSchema.rls.create,null,delivery));
assert(allowsNotification(notificationSchema.rls.read,recipient,delivery));
assert(allowsNotification(notificationSchema.rls.read,admin,delivery));
assert(!allowsNotification(notificationSchema.rls.read,member,delivery));
assert(!allowsNotification(notificationSchema.rls.read,{id:'stranger',role:'user'},delivery));
const senderReceipt={...delivery,created_by_id:member.id};
assert(allowsNotification(notificationSchema.rls.read,member,senderReceipt),'senders can confirm only deliveries they created');
assert(!allowsNotification(notificationSchema.rls.read,member,{...senderReceipt,created_by_id:'someone-else'}));
assert(!allowsNotification(notificationSchema.rls.read,member,{...senderReceipt,type:'support_reply'}));
assert(!allowsNotification(notificationSchema.rls.read,{id:'stranger',role:'user'},senderReceipt));
assert(!allowsNotification(notificationSchema.rls.update,member,senderReceipt),'confirmation access never grants sender edit access');
assert(allowsNotification(notificationSchema.rls.update,recipient,delivery));
assert(!allowsNotification(notificationSchema.rls.update,member,delivery));
assert.equal(notificationSchema.properties.source_key.rls.write,false);
assert.equal(notificationSchema.properties.target_path.rls.write,false);
console.log('PASS caller-only create permissions, sender identity, recipient privacy and immutable notification content');
const mobileNavigation=fs.readFileSync('src/components/MobileTabBar.jsx','utf8');
assert(!/\bBell\b|to: "\/notifications"/.test(mobileNavigation));
assert.match(mobileNavigation,/moreUnread=unread/, "the menu uses the actual shared unread count");
assert.match(mobileNavigation,/More pages, \$\{moreUnread\} unread updates/);
assert.doesNotMatch(mobileNavigation,/99\+/, 'the menu button shows no unread number');
assert.match(mobileNavigation,/<MenuDots size=\{23\} unread=\{moreUnread\}/);
const menuDots=fs.readFileSync('src/components/MenuDots.jsx','utf8');
assert.match(menuDots,/unread>previous.current/);
assert.match(menuDots,/setTimeout\(hide,2650\)/);
assert.match(menuDots,/unread>0 && <span style=\{\{position:"absolute",right:-2,top:-1,width:7,height:7/);
assert.match(menuDots,/pm-alert-count/);
assert.match(fs.readFileSync('src/components/navigation-glass.css','utf8'),/\.pm-alert-count\{animation:pm-notice-in 2650ms/);
assert.doesNotMatch(mobileNavigation,/notification-alert/,"the menu no longer pulses indefinitely");
assert.match(fs.readFileSync('src/public-redesign.css','utf8'),/\.public-app \.mobile-nav-pill\s*\{\s*display:grid;grid-template-columns:repeat\(5,/);
console.log('PASS transient notice, stationary unread dot, five navigation slots, no extra bell tab');
// Delivery reconciliation uses a stable draft ID, not the create response alone.
const {sendTrack,sendTrackError}=await import('../src/lib/sendTrack.js');
let sender={id:'sender',role:'user'},deliveries=[],createCalls=0,loseResponse=false,ignoreCreate=false,denyCreate=false,blockSend=false,publicTrack=true,lookupFails=false;
const deliveryClient={auth:{me:async()=>sender},entities:{
 Notification:{filter:async query=>{if(lookupFails)throw Error('Offline');return {items:deliveries.filter(row=>Object.entries(query).every(([key,value])=>row[key]===value)).map(row=>({...row}))};},create:async payload=>{createCalls++;if(denyCreate)throw Object.assign(Error('Denied'),{status:403});if(!ignoreCreate)deliveries.push({...payload,id:'delivery-'+createCalls,created_by_id:sender.id});if(loseResponse)throw Error('Lost response');return {id:'unconfirmed'};}},
 Block:{filter:async()=>({items:blockSend?[{id:'block'}]:[]})},
 Track:{get:async()=>({id:'song',is_published:publicTrack,approval_status:publicTrack?'approved':'private'})}
}};
const draft={userId:'sender',recipientId:'recipient',trackId:'song',note:'Listen to this',requestId:'stable-request'};
loseResponse=true;const confirmed=await sendTrack(deliveryClient,draft);assert.equal(confirmed.id,'delivery-1');assert.equal(createCalls,1);
await sendTrack(deliveryClient,draft);assert.equal(createCalls,1,'retry must reconcile the previous write');loseResponse=false;
const parallelDraft={...draft,requestId:'parallel-request'};
await Promise.all([sendTrack(deliveryClient,parallelDraft),sendTrack(deliveryClient,parallelDraft)]);assert.equal(createCalls,2,'concurrent taps must share one delivery');
ignoreCreate=true;await assert.rejects(sendTrack(deliveryClient,{...draft,requestId:'ignored-request'}),/not be confirmed/);ignoreCreate=false;
denyCreate=true;await assert.rejects(sendTrack(deliveryClient,{...draft,requestId:'denied-request'}),error=>sendTrackError(error).includes('authorize'));denyCreate=false;
let before=createCalls;lookupFails=true;await assert.rejects(sendTrack(deliveryClient,{...draft,requestId:'offline-request'}));assert.equal(createCalls,before);lookupFails=false;
blockSend=true;await assert.rejects(sendTrack(deliveryClient,{...draft,requestId:'blocked-request'}),/unavailable/);blockSend=false;
publicTrack=false;await assert.rejects(sendTrack(deliveryClient,{...draft,requestId:'private-request'}),/published/);publicTrack=true;
sender={id:'different',role:'user'};await assert.rejects(sendTrack(deliveryClient,{...draft,requestId:'changed-account'}),/account changed/);assert.equal(createCalls,before);
console.log('PASS confirmed delivery, lost responses, duplicate retry protection, ignored and denied writes, blocks, publication and account isolation');
console.log(JSON.stringify({passed:8,environment:'isolated regressions; no live two-account delivery or device testing'}));