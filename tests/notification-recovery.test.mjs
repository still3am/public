import {recapNoticeFilter} from '../src/lib/recapRelease.js';
import {markNotificationRead,markAllNotificationsRead} from '../src/lib/notificationRead.js';
import fs from 'node:fs';import assert from 'node:assert/strict';
globalThis.window={dispatchEvent(){}};
let slots=[],index=0,state={},failRead=false,failWrite=false,allAction='',failActors=false;
const records=Array.from({length:120},(_,i)=>({id:String(i),user_id:'owner',actor_id:'actor',read:false,created_date:'2026-01-01T00:00:00Z'}));
const matches=(row,q)=>Object.entries(q).every(([key,value])=>value&&typeof value==='object'&&'$lte' in value?row[key]<=value.$lte:row[key]===value);
const sdk={auth:{me:async()=>({id:'owner'})},entities:{Notification:{get:async id=>structuredClone(records.find(row=>row.id===id)),updateMany:async(q,patch)=>{if(failWrite)throw Error('Offline');allAction=q.created_date?'nativeAll':'nativeOne';records.filter(row=>matches(row,q)).forEach(row=>Object.assign(row,patch.$set));},filter:async(q,opts)=>{if(failRead)throw Error('Offline');if(typeof opts==='string')return records.filter(row=>matches(row,q)).slice(0,1);const start=Number(opts.cursor)||0;return {items:records.slice(start,start+50),has_more:start+50<records.length,next_cursor:start+50<records.length?String(start+50):null};},count:async()=>records.filter(n=>!n.read).length,update:async()=>{if(failWrite)throw Error('Offline');},subscribe:()=>()=>{}},Track:{}},functions:{invoke:async(name,body)=>{allAction=body.action;if(body.action==='markAllRead')records.forEach(n=>n.read=true);return {data:{success:true}};}}};
globalThis.__deps={recapNoticeFilter,base44:sdk,notificationReadDatabase:sdk,markNotificationRead,markAllNotificationsRead,useAuth:()=>({user:{id:'owner'}}),getUsersByIds:async()=>{if(failActors)throw Error("Profile lookup unavailable");return [{id:"actor",display_name:"Sender"}];},coalesce:fn=>Object.assign(fn,{cancel(){}})};
globalThis.__hooks={useRef:v=>{const i=index++;return slots[i]??=({current:v});},useState:v=>{const i=index++;if(!(i in state))state[i]=v;return [state[i],next=>state[i]=typeof next==='function'?next(state[i]):next];},useCallback:fn=>fn,useEffect:()=>{}};
let code=fs.readFileSync('src/hooks/useNotifications.js','utf8').replace(/import[\s\S]*?from\s*["'][^"']+["'];?/g,'');
code='const useArtistReleases=()=>({items:[],unread:0,error:false,markRead:async()=>{},refresh(){}});const reportActionError=()=>{};const {useCallback,useEffect,useRef,useState}=globalThis.__hooks;const {recapNoticeFilter,base44,notificationReadDatabase,markNotificationRead,markAllNotificationsRead,useAuth,getUsersByIds,coalesce}=globalThis.__deps;\n'+code;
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
assert(allowsNotification(notificationSchema.rls.update,recipient,delivery));
assert(!allowsNotification(notificationSchema.rls.update,member,delivery));
assert.equal(notificationSchema.properties.source_key.rls.write,false);
assert.equal(notificationSchema.properties.target_path.rls.write,false);
console.log('PASS caller-only create permissions, sender identity, recipient privacy and immutable notification content');
const mobileNavigation=fs.readFileSync('src/components/MobileTabBar.jsx','utf8');
assert(!/\bBell\b|useNotificationRing|to: "\/notifications"/.test(mobileNavigation));
assert.match(mobileNavigation,/More pages, \$\{unread\} unread notifications/);
assert.match(mobileNavigation,/unread > 99 \? "99\+" : unread/);
assert.match(fs.readFileSync('src/public-redesign.css','utf8'),/\.public-app \.mobile-nav-pill\s*\{\s*display:grid;grid-template-columns:repeat\(5,/);
console.log('PASS mobile menu owns the unread number, with five navigation slots and no bell tab');
console.log(JSON.stringify({passed:7,environment:'isolated hook and documented permission-model regressions; no live delivery tested or data changed'}));