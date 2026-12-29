import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeRailPosition,readRailPosition,setRailPosition,subscribeRailPosition} from '../src/lib/railPosition.js';
test('valid positions persist and update live, invalid values cannot alter the dock',()=>{
 assert.equal(normalizeRailPosition('invalid'),'left');assert.equal(normalizeRailPosition('bottom'),'bottom');
 let stored='left',updates=0,will=0;
 globalThis.window=new EventTarget();
 window.localStorage={getItem:()=>stored,setItem:(_,value)=>{stored=value}};
 window.addEventListener('public:rail-position-will-change',()=>will++);
 const unsubscribe=subscribeRailPosition(()=>updates++);
 assert.equal(readRailPosition(),'left');
 assert.equal(setRailPosition('bottom'),true);assert.equal(readRailPosition(),'bottom');assert.equal(will,1);assert.equal(updates,1);
 assert.equal(setRailPosition('right',{animate:false}),true);assert.equal(will,1);assert.equal(updates,2);
 assert.equal(setRailPosition('invalid'),false);assert.equal(readRailPosition(),'right');assert.equal(updates,2);
 window.localStorage.setItem=()=>{throw Error('disabled')};
 assert.equal(setRailPosition('top'),false);assert.equal(readRailPosition(),'top');assert.equal(updates,3);
 unsubscribe();delete globalThis.window;
});