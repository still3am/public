import assert from 'node:assert/strict';import {test} from 'node:test';
import {TV_CONNECT_TIMEOUT,TV_CONFIRM_TIMEOUT,armTVPairingDeadline,clearTVPairingDeadline,checkTVPairingDeadline,matchingTVPin,initialTVPairingError} from '../src/lib/tvPairing.js';
import {readFileSync} from 'node:fs';
test('network deadline is bounded and confirmation replaces it with a full approval window',()=>{
 let seq=0,events=[],cleared=[],timers=new Map(),owner={timeout:null};
 const clock={setTimeout(fn,delay){const id=++seq;timers.set(id,{fn,delay});return id;},clearTimeout(id){cleared.push(id);}};
 armTVPairingDeadline(owner,TV_CONNECT_TIMEOUT,()=>events.push('network'),clock);const first=owner.timeout;
 assert.equal(timers.get(first).delay,18000);
 armTVPairingDeadline(owner,TV_CONFIRM_TIMEOUT,()=>events.push('confirmation'),clock);const second=owner.timeout;
 assert.equal(timers.get(second).delay,60000);assert(cleared.includes(first));
 timers.get(first).fn();assert.deepEqual(events,[]);
 timers.get(second).fn();assert.deepEqual(events,['confirmation']);assert.equal(owner.timeout,null);
});
test('PIN must match exactly including leading zero',()=>{
 assert(matchingTVPin('0123','0123'));assert(!matchingTVPin('0123',123));assert(!matchingTVPin('0123','0124'));assert(!matchingTVPin('123','123'));
 assert.match(initialTVPairingError({type:'peer-unavailable'}),/expired/);assert.match(initialTVPairingError({type:'network'}),/online/);
});
test('actual controller arms deadline before PeerJS import and exposes explicit cancel',()=>{
 const ctl=readFileSync(new URL('../src/hooks/useTVController.js',import.meta.url),'utf8');
 const menu=readFileSync(new URL('../src/components/ConnectMenu.jsx',import.meta.url),'utf8');
 assert(ctl.indexOf('initialDeadline(TV_CONNECT_TIMEOUT')<ctl.indexOf("await import('peerjs')"));
 assert.match(ctl,/if\(!owner.confirmedPin\)\{owner.confirmedPin=true;initialDeadline\(TV_CONFIRM_TIMEOUT/);
 assert.match(ctl,/!owner.confirmedPin\|\|data.resumed/);
 assert.match(ctl,/user:user\?\.id\?\?null/);
 assert.match(ctl,/function cancelPairing\(\)\{[\s\S]*?clearTVPairing\(\);clearTVPairingURL\(\)/);
 assert.match(menu,/onClick=\{tv.cancelPairing\}>Cancel pairing/);
});

test('wall clock expires once even if background timers are suspended',()=>{
 const callbacks=[];let calls=0;const clock={setTimeout(fn){callbacks.push(fn);return callbacks.length;},clearTimeout(){}};
 const owner={};armTVPairingDeadline(owner,18000,()=>calls++,clock,1000);
 assert.equal(checkTVPairingDeadline(owner,18999),false);assert.equal(calls,0);
 assert.equal(checkTVPairingDeadline(owner,19000),true);assert.equal(calls,1);
 callbacks[0]();assert.equal(checkTVPairingDeadline(owner,90000),false);assert.equal(calls,1);
 armTVPairingDeadline(owner,60000,()=>calls++,clock,20000);clearTVPairingDeadline(owner,clock);callbacks[1]();
 assert.equal(calls,1,'canceled old callback cannot affect later attempts');
});
test('controller checks expired foreground before accepting handshake; receiver binds approval to channel and time',()=>{
 const ctl=readFileSync(new URL('../src/hooks/useTVController.js',import.meta.url),'utf8');
 const receiver=readFileSync(new URL('../src/hooks/useTVReceiver.js',import.meta.url),'utf8');
 assert.match(ctl,/window.addEventListener\('focus',checkForeground\)/);
 assert.match(ctl,/owner.connection!==connection\|\|expired\(\)\)return/);
 assert.match(receiver,/pending.channel!==connection/);
 assert.match(receiver,/Date.now\(\)>=pending.expires\|\|Date.now\(\)>=pairExpiry/);
 assert.match(receiver,/pending.approve\(\);pendingApproval=null;owner=pending.token/);
});

test('default scheduler calls browser-native timer methods with their global receiver',()=>{
 const savedSet=globalThis.setTimeout,savedClear=globalThis.clearTimeout;
 let callback,cleared=0,fired=0;
 globalThis.setTimeout=function(fn){assert.equal(this,globalThis,'native timer requires its global receiver');callback=fn;return 7;};
 globalThis.clearTimeout=function(id){assert.equal(this,globalThis,'native timer requires its global receiver');if(id===7)cleared++;};
 try{
  const owner={};armTVPairingDeadline(owner,18000,()=>fired++);assert.equal(owner.timeout,7);
  callback();assert.equal(fired,1);assert.equal(cleared,1);assert.equal(owner.timeout,null);
 }finally{globalThis.setTimeout=savedSet;globalThis.clearTimeout=savedClear;}
});
