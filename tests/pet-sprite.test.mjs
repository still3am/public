import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {PET_CELL,PET_ATLAS_SIZE,supportedSprite,spritePose,spriteColorDesign,ledMatrix} from '../src/lib/petSprite.js';
import {hatchMysteryPet,petTraits} from '../src/lib/publicPet.js';
test('render atlas has three aligned digital poses for each species',()=>{
 assert.equal(PET_ATLAS_SIZE,3*PET_CELL);
 for(const kind of ['cat','rabbit','fox']){assert.ok(supportedSprite(kind));for(let row=0;row<3;row++){const p=spritePose(kind,row);assert.ok(p.x>=0&&p.y>=0&&p.x+PET_CELL<=PET_ATLAS_SIZE&&p.y+PET_CELL<=PET_ATLAS_SIZE);assert.ok(p.offsetY>=0&&p.offsetY<100);assert.equal(p.rects.length,2);assert.ok(p.rects.every(r=>r.x>=0&&r.y>=0&&r.x+r.width<=PET_CELL&&r.y+r.height<=PET_CELL));}}
 assert.equal(spritePose('unknown',0),null);assert.equal(spritePose('cat',3),null);
});
test('digital colors preserve the original DNA and independent LED colors',()=>{
 const p=hatchMysteryPet('1234567890abcdef1234567890abcdef'),a=spriteColorDesign(p.kind,p.seed),b=spriteColorDesign(p.kind,p.seed),t=petTraits(p.kind,p.seed);
 assert.deepEqual(a,b);assert.equal(a.eye,t.eye);assert.equal(a.otherEye,t.otherEye);assert.equal(a.signature,t.signature);assert.equal(a.matrix.split(' ').length,20);assert.equal(ledMatrix(a.eye).split(' ').length,20);
 assert.ok(supportedSprite(p.kind));
});
test('all original animated assets come from public CDN, no per-pet generation',()=>{
 const code=fs.readFileSync('src/components/pet/PetSprite.jsx','utf8'),source=fs.readFileSync('src/lib/petSprite.js','utf8'),css=fs.readFileSync('src/components/pet/pet.css','utf8');
 assert.match(source,/https:\/\/media.base44.com\/images\/public\//);assert.match(code,/PET_ATLAS_URL/);assert.match(css,/public-digital-sleep/);assert.match(css,/data-snow-play=true/);assert.match(css,/prefers-reduced-motion:reduce/);
});
