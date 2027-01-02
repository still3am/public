import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {PET_CELL,PET_ATLAS_WIDTH,PET_ATLAS_HEIGHT,PET_ATLAS_URLS,supportedSprite,spritePose,spriteColorDesign,ledMatrix} from '../src/lib/petSprite.js';
import {hatchMysteryPet,petTraits,selectablePetKinds} from '../src/lib/publicPet.js';
test('thirty-two pixel species each have three distinct tightly cropped, baseline-aligned sprite poses',()=>{
 assert.equal(PET_ATLAS_WIDTH,4*PET_CELL);assert.equal(PET_ATLAS_HEIGHT,3*PET_CELL);assert.equal(PET_ATLAS_URLS.length,8);assert.equal(selectablePetKinds.length,32);
 const tiles=new Set();
 for(const kind of selectablePetKinds){assert.ok(supportedSprite(kind));for(let row=0;row<3;row++){const p=spritePose(kind,row);assert.ok(p.x>=0&&p.y>=0&&p.x+p.width<=PET_ATLAS_WIDTH&&p.y+p.height<=PET_ATLAS_HEIGHT);assert.ok(p.width>0&&p.height>0);if(row===2||(row===1&&['capybara','koala'].includes(kind)))assert.equal(p.rects.length,0);else assert.ok(p.rects.length>=1&&p.rects.length<=2);assert.ok(p.rects.every(r=>r.x>=0&&r.y>=0&&r.x+r.width<=PET_ATLAS_WIDTH&&r.y+r.height<=PET_ATLAS_HEIGHT));tiles.add([p.sheet,p.x,p.y].join(':'));}}
 assert.equal(tiles.size,96);assert.equal(spritePose('unknown',0),null);assert.equal(spritePose('cat',3),null);
});
test('pixel colors preserve the original DNA and independent eye colors',()=>{
 const p=hatchMysteryPet('1234567890abcdef1234567890abcdef'),a=spriteColorDesign(p.kind,p.seed),b=spriteColorDesign(p.kind,p.seed),t=petTraits(p.kind,p.seed);
 assert.deepEqual(a,b);assert.equal(a.eye,t.eye);assert.equal(a.otherEye,t.otherEye);assert.equal(a.signature,t.signature);assert.equal(a.matrix.split(' ').length,20);assert.equal(ledMatrix(a.eye).split(' ').length,20);assert.ok(supportedSprite(p.kind));
});
test('all original pixel assets come from public CDN and retain interaction states',()=>{
 const code=fs.readFileSync('src/components/pet/PetSprite.jsx','utf8'),source=fs.readFileSync('src/lib/petSprite.js','utf8'),css=fs.readFileSync('src/components/pet/pet.css','utf8');
 assert.match(source,/https:\/\/media.base44.com\/images\/public\//);assert.match(code,/public-pixel-pet/);assert.match(css,/public-digital-sleep/);assert.match(css,/data-snow-play=true/);assert.match(css,/prefers-reduced-motion:reduce/);
});

test('every filtered atlas pose is clipped to its own viewport and the dialog cannot paint it onto controls',()=>{const jsx=fs.readFileSync('src/components/pet/PetSprite.jsx','utf8'),css=fs.readFileSync('src/components/pet/pet-minimal.css','utf8');assert.match(jsx,/<svg x=\{pose.x\} y=\{pose.y\} width=\{pose.width\} height=\{pose.height\}/);assert.match(jsx,/overflow="hidden" style=\{\{overflow:"hidden",clipPath:"inset\(0\)"\}\}/);assert.match(css,/public-pet-stage\{overflow:hidden;contain:paint/);assert.match(css,/body:has\(\.public-pet-world\[data-state=open\]\) \.public-pet-runway\{display:none!important/);});
