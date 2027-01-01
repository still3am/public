import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../src/components/ScrollShelf.jsx',import.meta.url),'utf8');
const helpers=source.slice(source.indexOf('function clampShelfOffset('));
const next=new Function(helpers+'\nreturn nextShelfOffset;')();
test('rapid wide-shelf movement advances from each pending destination',()=>{
 let pos=0;const stops=[0,800];
 for(const expected of [340,680,800,800]){pos=next(stops,pos,400,1,800);assert.equal(pos,expected);}
 for(const expected of [460,120,0,0]){pos=next(stops,pos,400,-1,800);assert.equal(pos,expected);}
});
test('regular shelves snap to actual child geometry and clamp edges',()=>{
 const stops=[0,160,320,480,640,800];
 assert.equal(next(stops,0,400,1,800),320);
 assert.equal(next(stops,320,400,1,800),640);
 assert.equal(next(stops,640,400,1,800),800);
 assert.equal(next(stops,800,400,-1,800),480);
 assert.equal(next([0],-30,400,-1,0),0);
 assert.equal(next([0,800],999,400,1,800),800);
});
test('user scrolling and resize reset the pending intent; outdated scrollend does not',()=>{
 assert.match(source,/requested\.current\?\.left\?\?element\.scrollLeft/);
 assert.match(source,/Math\.abs\(element\.scrollLeft-requested\.current\.left\)<=2/);
 assert.match(source,/addEventListener\("scrollend",settled\)/);
 assert.match(source,/addEventListener\("wheel",reset/);
 assert.match(source,/addEventListener\("pointerdown",reset/);
 assert.match(source,/needsMeasure=true;reset\(\);schedule\(\)/);
 assert.match(source,/prefers-reduced-motion:reduce/);
});
