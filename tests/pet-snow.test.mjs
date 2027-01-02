import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
const {petPawContact,planPetSnow,pawSnowBank}=await import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync('src/lib/petSnow.js','utf8')).toString('base64'));
test('paw contact follows all four dock faces',()=>{
 const r={left:10,top:20,right:54,bottom:64};
 assert.deepEqual(petPawContact(r,'bottom'),{x:32,y:62});
 assert.deepEqual(petPawContact(r,'top'),{x:32,y:22});
 assert.deepEqual(petPawContact(r,'left'),{x:12,y:42});
 assert.deepEqual(petPawContact(r,'right'),{x:52,y:42});
 assert.equal(petPawContact(r,'unknown'),null);
});
test('walk puffs bounded, tap pounces once, nearby snow initiates swat',()=>{
 let p=planPetSnow(null,{x:10,y:10},false,0);assert.equal(p.action,null);
 p=planPetSnow(p.next,{x:13,y:10},false,120);assert.equal(p.action,'walk');
 p=planPetSnow(p.next,{x:16,y:10},false,240);assert.equal(p.action,null);
 p=planPetSnow(p.next,{x:16,y:10},true,360);assert.equal(p.action,'pounce');
 p=planPetSnow(p.next,{x:16,y:10},true,480);assert.equal(p.action,null);
 p=planPetSnow(p.next,{x:16,y:10},false,700);assert.equal(p.action,null);
 p=planPetSnow(p.next,{x:16,y:10},false,1200,true);assert.equal(p.action,null);
 p=planPetSnow(p.next,{x:16,y:10},false,1320,true);assert.equal(p.action,'swat');
});
test('dock teleport, hidden or stale sample are not snow disturbances',()=>{
 const next=planPetSnow(null,{x:10,y:10},false,0).next;
 assert.equal(planPetSnow(next,{x:140,y:10},true,130,true).action,null);
 assert.equal(planPetSnow(next,{x:11,y:10},true,1000,true).action,null);
 assert.equal(planPetSnow(next,null,false,130).next,null);
});
test('pet paws deform only nearby snow, never initial rise or icicles',()=>{
 const bank={kind:'snow',riseStart:null,width:100,height:18,base:Array(26).fill(12),heights:Array(26).fill(12)};
 bank.base[0]=bank.base[25]=bank.heights[0]=bank.heights[25]=0;
 assert.ok(pawSnowBank(bank,40,1,.1,100)>0);assert.ok(bank.heights[10]<12);assert.equal(bank.heights[1],12);assert.equal(bank.touched,100);
 assert.ok(bank.heights.every(h=>h>=0&&h<=18*.86));
 const before=bank.heights.slice();bank.riseStart=0;assert.equal(pawSnowBank(bank,40,1,.2,110),0);assert.deepEqual(bank.heights,before);
 bank.riseStart=null;bank.kind='icicles';assert.equal(pawSnowBank(bank,40,1,.2,120),0);
});
test('snow simulation samples the real dock pet and clears it when hidden or unmounted',()=>{
 const ui=fs.readFileSync('src/components/home/WinterSnow.jsx','utf8');
 const pet=fs.readFileSync('src/components/pet/PetCompanion.jsx','utf8');
 assert.match(ui,/playWithPet\(now\)/);assert.match(ui,/lastPetCheck<120/);assert.match(ui,/sweepSnow\(flakes,point.x-dx/);assert.match(ui,/pawSnowBank\(/);assert.match(ui,/stopped=true;syncMotion\(\);clearPetSnow/);assert.match(pet,/data-pet-edge=/);
});
