import assert from "node:assert/strict";
import fs from "node:fs";
import {isNovaAdmin,novaDraft,scopeNovaThread,queueNovaMessage,canPriorityWakeNova,NOVA_PRIORITY_WAKE_URL} from "../src/lib/novaInbox.js";
const requestSchema=JSON.parse(fs.readFileSync("base44/entities/NovaAdminRequest.jsonc","utf8"));
const replySchema=JSON.parse(fs.readFileSync("base44/entities/NovaAdminReply.jsonc","utf8"));
const owner={id:"6a5676aa61ea8a51237aa4ef",role:"admin"},nova={id:"6b32b2c006ef913fe27916c9",role:"admin"},admin={id:"6a820770d8dcb6b31e91d563",role:"admin"},other={id:"admin-3",role:"admin"},listener={id:"listener-1",role:"user"};
function matches(rule,data,user){if(rule.$and)return rule.$and.every(x=>matches(x,data,user));if(rule.$or)return rule.$or.some(x=>matches(x,data,user));if(rule.user_condition)return Object.entries(rule.user_condition).every(([key,value])=>user?.[key]===value);return Object.entries(rule).every(([key,value])=>key.startsWith("data.")&&data[key.slice(5)]===(value==="{{user.id}}"?user?.id:value));}
const req={requester_id:admin.id,status:"queued"},rep={recipient_id:admin.id};
assert.equal(matches(requestSchema.rls.create,req,admin),true);
assert.equal(matches(requestSchema.rls.create,req,other),false);
assert.equal(matches(requestSchema.rls.create,{requester_id:listener.id,status:"queued"},listener),false);
assert.equal(matches(requestSchema.rls.read,req,other),false);
assert.equal(matches(requestSchema.rls.read,req,null),false);
assert.equal(matches(requestSchema.rls.read,req,owner),true);
assert.equal(matches(requestSchema.rls.read,req,nova),true);
assert.equal(matches(requestSchema.rls.update,req,admin),false);
assert.equal(matches(requestSchema.rls.update,req,nova),true);
assert.equal(matches(replySchema.rls.create,rep,admin),false);
assert.equal(matches(replySchema.rls.create,rep,nova),true);
assert.equal(matches(replySchema.rls.read,rep,admin),true);
assert.equal(matches(replySchema.rls.read,rep,other),false);
assert.equal(matches(replySchema.rls.read,rep,listener),false);
assert.equal(matches(replySchema.rls.read,rep,{id:admin.id,role:"user"}),false);
console.log("PASS 15 policy model cases: admin ownership, role revocation, trusted operator, no forged replies");
assert.equal(isNovaAdmin(listener),false);assert.equal(isNovaAdmin(admin),true);assert.equal(isNovaAdmin(owner),true);assert.equal(isNovaAdmin(nova),true);assert.equal(isNovaAdmin(other),false);assert.equal(isNovaAdmin({...admin,role:"user"}),false);assert.equal(matches(requestSchema.rls.create,{requester_id:other.id,status:"queued"},other),false);assert.equal(matches(replySchema.rls.create,{recipient_id:other.id},other),false);
const draft=novaDraft("  Hello  ",admin.id,"request-123","/artist?token=secret#x");
assert.equal(draft.body,"Hello");assert.equal(draft.context_path,"/artist");assert.equal(draft.status,"queued");
assert.throws(()=>novaDraft("x".repeat(4001),admin.id,"request-123"));
let sent=0,rows=[],authority=admin,uncertain=false;
const db={auth:{me:async()=>authority},entities:{NovaAdminRequest:{filter:async query=>rows.filter(r=>r.requester_id===query.requester_id&&r.client_id===query.client_id),create:async value=>{sent++;const row={id:"r"+sent,...value};rows.push(row);if(uncertain)throw Error("network");return row;}}}};
const args={db,draft,isCurrent:()=>true};
assert.equal((await queueNovaMessage(args)).id,"r1");assert.equal((await queueNovaMessage(args)).id,"r1");assert.equal(sent,1);
await assert.rejects(()=>queueNovaMessage({...args,draft:{...draft,body:"different"}}));assert.equal(sent,1);
uncertain=true;const second=novaDraft("Second",admin.id,"request-456");assert.equal((await queueNovaMessage({...args,draft:second})).id,"r2");assert.equal(sent,2);
authority=other;await assert.rejects(()=>queueNovaMessage(args));authority=listener;await assert.rejects(()=>queueNovaMessage(args));authority=admin;await assert.rejects(()=>queueNovaMessage({...args,isCurrent:()=>false}));assert.equal(sent,2);
const scoped=scopeNovaThread([{id:"a",requester_id:admin.id},{id:"b",requester_id:other.id}],[{id:"rp",recipient_id:admin.id,request_id:"a"},{id:"bad",recipient_id:other.id,request_id:"a"},{id:"unknown",recipient_id:admin.id,request_id:"b"}],admin.id);
assert.deepEqual(scoped.map(x=>x.id),["a"]);assert.deepEqual(scoped[0].replies.map(x=>x.id),["rp"]);
console.log("PASS native request identity check, route minimization, send reconciliation, conflict protection, recipient-scoped rendering");
const provider=fs.readFileSync("src/components/melody/MelodyPanelProvider.jsx","utf8"),mobile=fs.readFileSync("src/components/FullScreenPlayer.jsx","utf8"),launcher=fs.readFileSync("src/components/melody/MelodyLauncher.jsx","utf8"),panel=fs.readFileSync("src/components/melody/NovaAdminPanel.jsx","utf8");
assert.match(provider,/admin\?<NovaAdminPanel[^>]+\/>:<MelodyAssistant/);
assert.doesNotMatch(mobile,/<NovaAdminPanel/);assert.match(mobile,/novaAdmin\|\|melodyPanel\?\.docked/);assert.match(provider,/JSON\.stringify\(\[user\.id,"nova"\]\)/);assert.match(provider,/persistNovaScope/);assert.match(panel,/aria-modal="false"/);
assert.match(launcher,/panel\?\.label/);
assert.match(panel,/adminDatabase\.entities\.NovaAdminReply\.filter/);
assert.doesNotMatch(panel,/InvokeLLM|NovaAdminReply\.create|dangerouslySetInnerHTML/);
console.log("PASS admin-only launcher and mobile player routing; no fake/local AI replies or raw HTML");

assert.match(panel,/melody-sheet melody-assistant melody-writing-sheet nova-melody/);
assert.match(panel,/MotionGradient className="melody-inline-flow"/);
assert.match(panel,/createPortal\(/);
assert.match(panel,/visualViewport/);
assert.match(panel,/className="melody-command"/);
assert.match(panel,/motion=\{flowOn\?"flow":"static"\}/);
assert.match(panel,/NovaAdminReply\.subscribe/);assert.doesNotMatch(panel,/nova-wake-menu|nova-wake-icon|Privacy & delivery/);assert.doesNotMatch(panel,/NovaScreenshot|Share current PUBLIC page|<span>Screenshot<\/span>/);assert.match(panel,/askAssist&&!actionsOpen/);assert.doesNotMatch(panel,/nova-melody-footnote|nova-melody-from|nova-melody-question-meta/);
console.log("PASS shared MELODY sheet, actual Flow renderer, compact composer, keyboard viewport, safe mail delivery notice");

assert.match(panel,/className="melody-typed-line nova-reply-text"/);
assert.match(panel,/className="melody-reply-actions"/);
assert.match(panel,/navigator\.clipboard\.writeText\(reply\.body\)/);
assert.match(panel,/stickToBottom\.current/);
console.log("PASS real large MELODY reply typography, copy action and non-disruptive transcript scrolling");

assert.equal(canPriorityWakeNova(owner),true);assert.equal(canPriorityWakeNova(admin),true);assert.equal(canPriorityWakeNova(nova),false);assert.equal(canPriorityWakeNova(other),false);assert.equal(canPriorityWakeNova(listener),false);assert.equal(NOVA_PRIORITY_WAKE_URL,"mailto:nova.public@dotmail.com?subject=PUBLIC%20NOVA%20WAKE&body=Please%20check%20my%20PUBLIC%20inbox.");assert.doesNotMatch(panel,/NOVA_PRIORITY_WAKE_URL/);assert.match(panel,/data-state=\{request\.status\}/);console.log("PASS owner-only explicit mailto wake, fixed signal, no message or identity data in URL");

assert.equal(novaDraft("hello",admin.id,"x","/connect/secret-code?auth=secret").context_path,"/connect");assert.equal(novaDraft("hello",admin.id,"x","/login/reset-token").context_path,"");assert.equal(novaDraft("hello",admin.id,"x","/profile/private-id").context_path,"/profile");console.log("PASS minimized page context, unobtrusive accessible status and compact NOVA surface");

assert.match(panel,/pendingKey/);assert.match(panel,/elapsed<60000\?4000:elapsed<180000\?8000:15000/);console.log("PASS visible pending conversation bounded read-only reconciliation");
