import test from 'node:test';import assert from 'node:assert/strict';import {shelfStops,nearestShelfStop,nextShelfOffset} from '../src/lib/shelfMotion.js';
test('wide viewport collapses duplicate trailing page positions',()=>assert.deepEqual(shelfStops([0,180,360,540,720],440),[0,180,360,440]));
test('subpixel end offsets do not create phantom page dots',()=>assert.deepEqual(shelfStops([.3,180,179.8,279.6,300],280),[0,179.8,280]));
test('one reachable page on non-overflowing shelf',()=>assert.deepEqual(shelfStops([0,120,240],0),[0]));
test('end page resolves to its single reachable index',()=>assert.equal(nearestShelfStop([0,120,240,300],300),3));
test('continuous shelf moves from pending destination, with wide nested child fallback',()=>{assert.equal(nextShelfOffset([0,180,360,540],0,400,1,540),360);assert.equal(nextShelfOffset([0,1000],0,400,1,1000),340);assert.equal(nextShelfOffset([0,1000],1000,400,-1,1000),660);});
test('offsets clamp at both edges',()=>{assert.equal(nextShelfOffset([0,100],100,400,1,100),100);assert.equal(nextShelfOffset([0,100],0,400,-1,100),0);});
