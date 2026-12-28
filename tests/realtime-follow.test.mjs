import assert from 'node:assert/strict';
import fs from 'node:fs';
const source=fs.readFileSync('base44/actors/FollowGraph/entry.ts','utf8')
 .replace("import { Actor, ActorError } from 'base44:runtime/actors';","class Actor{};class ActorError extends Error{constructor(status,message){super(message);this.status=status;}}")
 .replace("import { createClientFromRequest } from 'npm:@base44/sdk@0.8.72';","const createClientFromRequest=()=>globalThis.__caller;");
const {default:Graph}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
let identity={type:'authenticated',userId:'listener'},me={id:'listener',role:'user'},person={id:'target'},profile={user_id:'target',visible:true},blocks=[],data=[],creates=0,deletes=0,lateBlock=false;
globalThis.__caller={auth:{me:async()=>me}};
const db={Block:{filter:async()=>({items:blocks})},User:{get:async()=>person},PublicProfile:{filter:async()=>[profile]},Follow:{filter:async q=>({items:data.filter(row=>row.follower_id===q.follower_id&&row.following_id===q.following_id)}),create:async q=>{const saved={id:'follow-'+(++creates),...q};data.push(saved);if(lateBlock)blocks=[{id:'block'}];return saved;},delete:async id=>{deletes++;data=data.filter(row=>row.id!==id);}}};
const graph=new Graph();graph.client={asServiceRole:{entities:db}};
const call=(args={targetId:'target'},info=identity)=>graph.followPublicProfile(args,{identity:info,request:{}});
assert.deepEqual(await call(),{id:'follow-1',follower_id:'listener',following_id:'target'});assert.equal(creates,1);
assert.equal((await call()).id,'follow-1');assert.equal(creates,1);
await assert.rejects(call({targetId:'target'},{type:'anonymous'}),e=>e.status===401);
await assert.rejects(call({targetId:'target',follower_id:'another'}),e=>e.status===422);
await assert.rejects(call({targetId:'listener'}),e=>e.status===422);
me={id:'other',role:'admin'};await assert.rejects(call(),e=>e.status===403);me={id:'listener',role:'user'};
blocks=[{id:'blocked'}];await assert.rejects(call(),e=>e.status===403);blocks=[];
person.disabled=true;await assert.rejects(call(),e=>e.status===403);person.disabled=false;
profile.profile_private=true;await assert.rejects(call(),e=>e.status===403);profile.profile_private=false;
data=[];lateBlock=true;await assert.rejects(call(),e=>e.status===403);assert.equal(data.length,0);assert.equal(deletes,1);
assert.deepEqual(Graph.callable,['followPublicProfile']);
console.log('PASS authenticated regular follow, idempotency, spoof rejection, blocked/disabled/private refusal and late-block rollback');

import {followWrite} from '../src/lib/followActions.js';
let fallbackCalls=0,actorCalls=0,actorStatus=0;
const client={auth:{me:async()=>({id:'listener',role:'user'})},entities:{Follow:{}},actors:{FollowGraph:room=>({followPublicProfile:async input=>{actorCalls++;assert.equal(room,'listener-target');assert.deepEqual(input,{targetId:'target'});if(actorStatus)throw {status:actorStatus};return {id:'confirmed',follower_id:'listener',following_id:'target'};}})}};
const followQuery={follower_id:'listener',following_id:'target'};
const fallback=()=>{fallbackCalls++;return {id:'legacy'};};
assert.equal((await followWrite(client,'create',[followQuery],fallback)).id,'confirmed');assert.equal(actorCalls,1);assert.equal(fallbackCalls,0);
actorStatus=403;await assert.rejects(followWrite(client,'create',[followQuery],fallback),e=>e.status===403);
actorStatus=402;await assert.rejects(followWrite(client,'create',[followQuery],fallback),e=>e.status===402);assert.equal(fallbackCalls,0);
actorStatus=404;assert.equal((await followWrite(client,'create',[followQuery],fallback)).id,'legacy');assert.equal(fallbackCalls,1);
await assert.rejects(followWrite(client,'create',[{follower_id:'other',following_id:'target'}],fallback));assert.equal(fallbackCalls,1);
console.log('PASS actor route uses exact signed-in pair and never retries authorization or quota denials through a privileged fallback');
