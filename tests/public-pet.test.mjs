import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const {petKey,normalizePet,hatchPet,petRunway,PET_SIZE,newPetSeed,legacyPetSeed,petTraits,hatchMysteryPet,PET_RARITY_TIERS,selectablePetKinds,petRarity}=await import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync('src/lib/publicPet.js','utf8')).toString('base64'));
const r=(left,top,right,bottom)=>({left,top,right,bottom});
const viewport={width:390,height:844};
test('pets are opt-in, validated, scoped per account',()=>{
 assert.equal(normalizePet(null),null);assert.equal(normalizePet('malformed'),null);
 assert.equal(normalizePet({kind:'invalid-beast',hatched:true}),null);assert.equal(hatchPet(undefined,'rabbit').name,'Mochi');assert.equal(hatchPet(undefined,'orbit').name,'Orbit');assert.equal(hatchPet('Star','orbit').kind,'orbit');assert.equal(hatchPet('bad','invalid-beast'),null);
 assert.notEqual(petKey('ownerA'),petKey('ownerB'));assert.equal(petKey(''),null);assert.equal(petKey('owner/other'),null);
 const seed='1234567890abcdef1234567890abcdef';assert.deepEqual(hatchPet('  Moon  ','cat',seed),{kind:'cat',hatched:true,seed,name:'Moon',visible:true});
 assert.equal(normalizePet({...hatchPet(),visible:false}).visible,false);
 assert.equal(hatchPet('x'.repeat(100)).name.length,24);
});
test('bottom dock runway sits outside controls',()=>{
 const path=petRunway(r(14,770,310,826),'bottom',viewport);
 assert.equal(path.y,726);assert.equal(path.angle,0);assert.equal(path.travel,296-PET_SIZE);
});
test('top, left and right edge positions face their rim',()=>{
 const top=petRunway(r(14,24,310,80),'top',viewport);
 assert.equal(top.y,80);assert.equal(top.angle,180);
 const left=petRunway(r(12,160,62,530),'left',viewport);
 assert.equal(left.x,62);assert.equal(left.angle,90);assert.equal(left.vertical,true);
 const right=petRunway(r(328,160,378,530),'right',viewport);
 assert.equal(right.x,284);assert.equal(right.angle,-90);
});
test('avoids obstacles and chooses largest safe runway',()=>{
 const path=petRunway(r(14,770,310,826),'bottom',viewport,[r(90,726,160,770)]);
 assert.equal(path.x,162);assert.equal(path.travel,310-162-PET_SIZE);
 assert.equal(petRunway(r(14,770,310,826),'bottom',viewport,[r(0,700,390,770)]),null);
});
test('cannot overlap controls or escape the viewport when tightly docked',()=>{
 assert.equal(petRunway(r(0,20,100,60),'bottom',viewport),null);
 assert.equal(petRunway(r(300,120,390,340),'left',viewport),null);
 assert.equal(petRunway(r(10,770,40,820),'bottom',viewport),null);
 assert.equal(petRunway(null,'left',viewport),null);assert.equal(petRunway(r(10,200,120,250),'unknown',viewport),null);
});
test('profile button is owner only and global companion excludes modal moments',()=>{
 const profile=fs.readFileSync('src/pages/Profile.jsx','utf8');const avatar=fs.readFileSync('src/components/profile/ProfileAvatar.jsx','utf8');
 const layout=fs.readFileSync('src/components/Layout.jsx','utf8');
 const pet=fs.readFileSync('src/components/pet/PetCompanion.jsx','utf8');
 const css=fs.readFileSync('src/components/pet/pet.css','utf8');
 assert.match(profile,/aria-label="Settings"[\s\S]{0,1800}isOwn\s*&&\s*!editMode\s*&&\s*isCurrentPage\s*&&\s*!showMedia\s*&&\s*me\?\.id\s*&&\s*<PetEggButton/);assert.doesNotMatch(avatar,/<PetEggButton/);
 assert.match(layout,/PetCompanion key=\{user.id\} uid=\{user.id\} route=\{location.pathname\} hidden=\{momentsRoute\}/);
 assert.match(pet,/dataset.collapsed==="true"/);assert.match(pet,/document.hidden/);assert.match(pet,/resize\?\.disconnect\(\)/);
 assert.match(pet,/createPortal\(/);assert.match(css,/pointer-events:none/);assert.match(css,/prefers-reduced-motion:reduce/);
 assert.doesNotMatch(pet,/\bbase44\.(?:auth|entities|functions)|fetch\(/);
});
test('digital DNA is stable, varied and survives renames/hiding',()=>{
 const seed=newPetSeed(),pet=hatchPet('Moon','fox',seed);
 assert.match(seed,/^[a-f0-9]{32}$/);assert.notEqual(seed,newPetSeed());
 assert.deepEqual(petTraits(pet.kind,pet.seed),petTraits(pet.kind,normalizePet({...pet,name:'Star',visible:false}).seed));
 assert.equal(normalizePet({kind:'cat',hatched:true,name:'Old'},legacyPetSeed('ownerA')).seed,legacyPetSeed('ownerA'));
 assert.notEqual(legacyPetSeed('ownerA'),legacyPetSeed('ownerB'));
 const signatures=new Set();for(let i=0;i<1000;i++){const p=hatchPet('Test','rabbit');const dna=petTraits(p.kind,p.seed);assert.ok(dna.marks.length>0);signatures.add(dna.signature);}
 assert.equal(signatures.size,1000);
});
test('mystery egg has no pre-hatch selection and draws each animal from its saved seed',()=>{
 const seedForKind=kind=>{const tier=PET_RARITY_TIERS.find(t=>t.kinds.includes(kind));const lower=PET_RARITY_TIERS.slice(0,PET_RARITY_TIERS.indexOf(tier)).reduce((sum,t)=>sum+t.weight,0);const roll=(lower+tier.weight/2)/100;const pick=(tier.kinds.indexOf(kind)+.5)/tier.kinds.length;return Math.floor(roll*0x100000000).toString(16).padStart(8,'0')+Math.floor(pick*0x100000000).toString(16).padStart(8,'0')+'1234567890abcdef'};
 const seen=new Set(selectablePetKinds.map(k=>hatchMysteryPet(seedForKind(k)).kind));assert.equal(seen.size,32);assert.deepEqual([...seen].sort(),[...selectablePetKinds].sort());
 const seed='1234567890abcdef1234567890abcdef';assert.deepEqual(hatchMysteryPet(seed),hatchMysteryPet(seed));
 const ui=fs.readFileSync('src/components/pet/PetCompanion.jsx','utf8');assert.doesNotMatch(ui,/Choose a pet|Shuffle your egg|Hatch \{PET_KINDS/);assert.match(ui,/hatchMysteryPet\(\)/);
});
