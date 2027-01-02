import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {hatchPet} from '../src/lib/publicPet.js';
import {createPetAccountStore,readPetValue,petValue,writeAccountPet,PetConflict,PET_FIELD} from '../src/lib/petAccountSync.js';
const pet=hatchPet('Midnight','cat','0123456789abcdef0123456789abcdef'),other=hatchPet('Mochi','rabbit','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
function fixture(initial='',local=pet){
 let account='alice',online=true,raw=initial,writeCount=0,fail=false;const locals=new Map(local?[['alice',local]]:[]),backups=[];
 const client={auth:{me:async()=>({id:account,[PET_FIELD]:raw}),updateMe:async patch=>{assert.deepEqual(Object.keys(patch),[PET_FIELD]);writeCount++;if(fail)throw Error('Unavailable');raw=patch[PET_FIELD];}}};
 const newStore=localMap=>createPetAccountStore({isActive:uid=>uid===account,isOnline:()=>online,readLocal:uid=>localMap.get(uid),writeLocal:(uid,val)=>localMap.set(uid,val),backupLocal:(uid,val)=>backups.push([uid,val]),readCloud:async uid=>{if(uid!==account)throw Error('Account mismatch');return readPetValue(raw);},writeCloud:(uid,expected,value,guard)=>writeAccountPet(client,uid,expected,value,guard)});
 return {store:newStore(locals),newStore,client,locals,backups,setAccount:v=>account=v,setOnline:v=>online=v,setRaw:v=>raw=v,setFail:v=>fail=v,getRaw:()=>raw,writes:()=>writeCount};
}
test('legacy hatch migrates once; second device loads same name and seed, changes sync back',async()=>{
 const f=fixture();await f.store.refresh('alice');assert.equal(f.writes(),1);assert.deepEqual(f.store.snapshot('alice').pet,pet);
 const second=f.newStore(new Map());await second.refresh('alice');assert.deepEqual(second.snapshot('alice').pet,pet);assert.equal(f.writes(),1);
 assert.equal(await second.save('alice',{...pet,name:'Nova',visible:false}),true);
 await f.store.refresh('alice',{force:true});assert.deepEqual(f.store.snapshot('alice').pet,{...pet,name:'Nova',visible:false});assert.equal(f.writes(),2);
});
test('cloud reset remains a tombstone and stale device cannot resurrect the companion',async()=>{
 const f=fixture(petValue(pet));await f.store.refresh('alice');assert.equal(await f.store.save('alice',null),true);assert.equal(f.getRaw(),'none');
 const second=f.newStore(new Map([['alice',pet]]));await second.refresh('alice');assert.equal(second.snapshot('alice').pet,null);assert.equal(f.writes(),1);
});
test('cloud wins over conflicting legacy companion, backup preserves old local pet',async()=>{
 const f=fixture(petValue(other),pet);await f.store.refresh('alice');assert.deepEqual(f.store.snapshot('alice').pet,other);assert.deepEqual(f.backups,[['alice',pet]]);assert.equal(f.writes(),0);
});
test('offline and failed migration retain the old pet, do not present a successful sync',async()=>{
 const f=fixture();f.setOnline(false);await f.store.refresh('alice');assert.equal(f.store.snapshot('alice').phase,'offline');assert.deepEqual(f.store.snapshot('alice').pet,pet);assert.equal(await f.store.save('alice',null),false);
 f.setOnline(true);f.setFail(true);await f.store.refresh('alice',{force:true});assert.equal(f.store.snapshot('alice').phase,'unavailable');assert.deepEqual(f.locals.get('alice'),pet);
 f.setFail(false);await f.store.refresh('alice',{force:true});assert.equal(f.store.snapshot('alice').phase,'synced');
});
test('stale device edit is rejected rather than rewriting an already changed account',async()=>{
 const f=fixture(petValue(pet));await f.store.refresh('alice');f.setRaw(petValue(other));assert.equal(await f.store.save('alice',{...pet,name:'Stale'}),false);assert.deepEqual(f.store.snapshot('alice').pet,other);assert.equal(f.writes(),0);
});
test('account switch or blocked account cannot write or surface previous companion',async()=>{
 const f=fixture(petValue(pet));await f.store.refresh('alice');f.setAccount('bob');f.store.clear();assert.equal(f.store.snapshot('alice').pet,null);assert.equal(await f.store.save('alice',other),false);
 await assert.rejects(writeAccountPet(f.client,'alice',petValue(pet),petValue(other)),/account changed/i);assert.equal(f.writes(),0);
 const blocked={auth:{me:async()=>({id:'alice',disabled:true}),updateMe:async()=>assert.fail('no update')}};
 await assert.rejects(writeAccountPet(blocked,'alice','',petValue(pet)),/account changed/i);
});
test('lost response confirms existing exact value; ignored writes are not success',async()=>{
 let v='';const client={auth:{me:async()=>({id:'alice',[PET_FIELD]:v}),updateMe:async patch=>{v=patch[PET_FIELD];throw Error('lost response')}}};
 assert.equal((await writeAccountPet(client,'alice','',petValue(pet))).raw,petValue(pet));
 client.auth.updateMe=async()=>{};await assert.rejects(writeAccountPet(client,'alice',petValue(pet),'none'),/confirmed/);
 await assert.rejects(writeAccountPet(client,'alice','',petValue(other)),PetConflict);
});
test('account storage is field-private; only this setting is written',()=>{
 const schema=JSON.parse(fs.readFileSync('base44/entities/User.jsonc','utf8')).properties[PET_FIELD];assert.deepEqual(schema.rls.read,{'data.id':'{{user.id}}'});assert.deepEqual(schema.rls.write.$and[0],{'data.id':'{{user.id}}'});assert.equal(schema.maxLength,512);
 const ui=fs.readFileSync('src/components/pet/PetCompanion.jsx','utf8');assert.match(ui,/Private • account synced/);assert.match(ui,/disabled=\{!canHatch\}/);assert.match(ui,/disabled=\{!canTune\}/);assert.match(ui,/all your devices/);
 const source=fs.readFileSync('src/lib/petAccountClient.js','utf8');assert.match(source,/public:active-account/);assert.doesNotMatch(source,/asServiceRole|functions\.invoke|entities\.User/);
});
test('side and top dock never rotate pet body; drag shifts away from the bar',()=>{
 const css=fs.readFileSync('src/components/pet/pet.css','utf8');assert.doesNotMatch(css,/rotate\(var\(--pet-angle\)\)/);assert.match(css,/data-pet-edge=right\]\[data-gesture=dragging\].*translateX\(-6px\)/);assert.match(css,/data-pet-edge=left\]\[data-gesture=dragging\].*translateX\(6px\)/);assert.match(css,/data-pet-edge=top\]\[data-gesture=dragging\].*translateY\(6px\)/);
});
test('failed quota reads are not repeatedly polled; explicit retry remains available',async()=>{
 let reads=0,now=0;const store=createPetAccountStore({readCloud:async()=>{reads++;throw Object.assign(Error('quota'),{status:402});},writeCloud:async()=>assert.fail('no write'),readLocal:()=>pet,writeLocal:()=>{},isActive:()=>true,now:()=>now});
 await store.refresh('alice');now=60000;await store.refresh('alice');assert.equal(reads,1);await store.refresh('alice',{force:true});assert.equal(reads,2);
});
