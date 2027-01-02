import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {petDragPosition,petPatrolDelay} from '../src/lib/publicPet.js';
test('drag stays along dock and release resumes at the same distance',()=>{
 assert.equal(petDragPosition(30,-100,200),0);assert.equal(petDragPosition(30,1000,200),200);assert.equal(petDragPosition(30,15,200),45);
 assert.equal(petPatrolDelay(0,0,1),0);
 for(const dir of [1,-1])for(const t of [0,.25,.5,.75,1]){
  const phase=-petPatrolDelay(t*200,200,dir)/27,position=dir>0?(phase-.08)/.32:1-(phase-.58)/.32;
  assert.ok(Math.abs(position-t)<1e-8);
 }
});
test('pet drag is pointer-captured and is excluded from navigation collapse',()=>{
 const ui=fs.readFileSync('src/components/pet/PetCompanion.jsx','utf8'),dock=fs.readFileSync('src/hooks/useMobileDockCollapse.js','utf8'),css=fs.readFileSync('src/components/pet/pet.css','utf8');
 assert.match(ui,/setPointerCapture/);assert.match(ui,/onPointerCancel/);assert.match(ui,/onLostPointerCapture/);assert.match(ui,/setGesture\("petting"\)/);assert.match(dock,/\.public-pet-runway/);assert.match(css,/touch-action:none/);assert.match(css,/data-species=frog/);
});
