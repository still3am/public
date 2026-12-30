import assert from 'node:assert/strict';import {test} from 'node:test';
import {publicDiscoverCandidates,discoverPosition,visibleDiscoverSongs,discoverSwipeIntent} from '../src/lib/discoverPeople.js';
const profile=(user_id,extra={})=>({user_id,visible:true,...extra});
test('only public eligible profiles remain, even with mixed duplicate privacy',()=>{
 const input=[profile('self'),profile('target'),profile('blocked'),profile('followed'),profile('private',{profile_private:true}),profile('mixed',{profile_private:true}),profile('mixed'),profile('hidden',{visible:false}),profile('a'),profile('a'),profile('b')];
 const result=publicDiscoverCandidates(input,{uid:'self',profileId:'target',blocked:new Set(['blocked']),followed:new Set(['followed'])});
 assert.deepEqual(result.map(row=>row.id),['a','b']);
});
test('preserve selected profile or neighbor, reset when account changes',()=>{
 const people=['a','b','c'].map(id=>({id}));
 assert.equal(discoverPosition(people,{scope:'old',id:'c',index:2},'new'),0);
 assert.equal(discoverPosition([people[2],people[0],people[1]],{scope:'u',id:'a',index:0},'u'),1);
 assert.equal(discoverPosition([people[0],people[2]],{scope:'u',id:'b',index:1},'u'),1);
});
test('song suggestions never show unapproved, blocked, unpublished or unrelated tracks',()=>{
 const tracks=[{id:'a',uploader_id:'u'},{id:'b',uploader_id:'blocked'},{id:'c',is_published:false},{id:'d',approval_status:'pending'},{id:'e'},{id:'unrelated'}];
 assert.deepEqual(visibleDiscoverSongs(['e','b','a','a','c','d'],tracks,new Set(['blocked'])).map(row=>row.id),['e','a']);
});
test('vertical and diagonal scroll motion cannot start a horizontal card gesture',()=>{
 assert.equal(discoverSwipeIntent(8,30),'vertical');assert.equal(discoverSwipeIntent(14,13),'pending');assert.equal(discoverSwipeIntent(25,8),'horizontal');
});
