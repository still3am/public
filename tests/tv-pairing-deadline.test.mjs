import assert from 'node:assert/strict';import {test} from 'node:test';
import {TV_CONNECT_TIMEOUT,TV_CONFIRM_TIMEOUT,armTVPairingDeadline,matchingTVPin,initialTVPairingError} from '../src/lib/tvPairing.js';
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
