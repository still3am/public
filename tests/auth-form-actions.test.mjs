import test from 'node:test';
import assert from 'node:assert/strict';
import {createAuthActionGate,authAvailabilityMessage} from '../src/lib/authFormActions.js';
test('rapid email/provider/resend actions have one synchronous owner',()=>{let gate=createAuthActionGate(),done=gate.begin();assert.equal(gate.busy,true);assert.equal(gate.begin(),null);done();assert.equal(gate.busy,false);const second=gate.begin();done();assert.equal(gate.busy,true);second();assert.equal(gate.busy,false);});
test('concurrent components do not share auth state',()=>{const first=createAuthActionGate(),second=createAuthActionGate();assert.ok(first.begin());assert.ok(second.begin());});
test('availability errors do not expose raw internal provider messages',()=>{assert.match(authAvailabilityMessage({status:429,message:'secret'},'fallback'),/Too many attempts/);assert.match(authAvailabilityMessage({response:{status:402}},'fallback'),/temporarily unavailable/);assert.match(authAvailabilityMessage({status:503},'fallback'),/temporarily unavailable/);assert.equal(authAvailabilityMessage({status:401,message:'private'},'fallback'),'fallback');});
