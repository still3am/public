import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {profilePrivacyReadFailure,readProfilePrivacy,saveProfilePrivacy} from '../src/lib/profilePrivacy.js';
const uid='owner',row={id:'p',user_id:uid,profile_private:false};
test('quota, denied, missing and validation errors do not schedule retries',()=>{
 for(const error of [{response:{status:402}},{code:'CREDITS_EXHAUSTED'},{status:401},{statusCode:'403'},{status:404},{status:422},{code:'PROFILE_UNAVAILABLE'}])assert.equal(profilePrivacyReadFailure(error).retryable,false);
});
test('timeout, rate limited, network and server failures support bounded recovery',()=>{
 for(const error of [{status:408},{response:{status:429}},{status:503},new TypeError('Network failed')])assert.equal(profilePrivacyReadFailure(error).retryable,true);
});
test('empty or wrong-owner records fail closed without recurring requests',async()=>{
 for(const rows of [[],[{...row,user_id:'other'}]])await assert.rejects(readProfilePrivacy({entities:{PublicProfile:{filter:async()=>rows}}},uid),e=>e.code==='PROFILE_UNAVAILABLE'&&!profilePrivacyReadFailure(e).retryable);
});
test('account switch while read outstanding rejects old response',async()=>{
 let live=true,finish;const query=new Promise(r=>finish=r);const request=readProfilePrivacy({entities:{PublicProfile:{filter:()=>query}}},uid,()=>live);live=false;finish([row]);await assert.rejects(request,/account changed/i);
});
test('denied read prevents mutation',async()=>{
 let writes=0;const client={auth:{me:async()=>({id:uid})},entities:{PublicProfile:{filter:async()=>{throw {status:403}},update:async()=>{writes++}}}};
 await assert.rejects(saveProfilePrivacy(client,uid,true),e=>e.status===403);assert.equal(writes,0);
});
test('lost write response confirms actual setting without replay',async()=>{
 let stored={...row},writes=0;const client={auth:{me:async()=>({id:uid})},entities:{PublicProfile:{filter:async()=>[{...stored}],update:async(id,data)=>{writes++;stored={...stored,...data};throw new Error('lost response')}}}};
 assert.equal(await saveProfilePrivacy(client,uid,true),true);assert.equal(writes,1);
});
test('account scope remains enforced before every mutation',async()=>{
 let writes=0,live=true;const client={auth:{me:async()=>({id:uid})},entities:{PublicProfile:{filter:async()=>{live=false;return [row]},update:async()=>writes++}}};
 await assert.rejects(saveProfilePrivacy(client,uid,true,()=>live),/account changed/i);assert.equal(writes,0);
});
test('Settings checks active owner synchronously, reads once after unconfirmed save, retries reads only',()=>{
 const source=readFileSync(new URL('../src/components/profile/SettingsSheet.jsx',import.meta.url),'utf8');
 assert.match(source,/sheetAlive\.current&&privacyOwner\.current===uid&&request===privacyVersion\.current/);
 assert.match(source,/active&&sheetAlive\.current&&privacyOwner\.current===uid/);
 assert.match(source,/setPrivacyRetryable\(false\);\s*retryPrivacy\(n=>n\+1\)/);
 assert.match(source,/setPrivacyRetryable\(failure.retryable\)/);
 assert.match(source,/<AutoRecover scope="privacy" run=\{\(\)=>retryPrivacy\(n=>n\+1\)\}/);
});
