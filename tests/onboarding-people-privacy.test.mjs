import test from 'node:test';
import assert from 'node:assert/strict';
import {recommendPeople} from '../src/lib/onboardingModel.js';
import {readFileSync} from 'node:fs';
const track=(id,uploader_id,genre='Pop',extra={})=>({id,uploader_id,genre,artist:'Favorite',is_published:true,approval_status:'approved',...extra});
const person=(user_id,extra={})=>({user_id,display_name:user_id,visible:true,...extra});
test('private, blocked, duplicate and hidden profiles are never recommended',()=>{
 const entries=[person('self'),person('blocked'),person('private'),person('private',{profile_private:true}),person('hidden',{visible:false}),person('fan',{top_track_ids:['song','song','rejected']}),person('fan'),person('creator')];
 const catalog=[track('song','creator'),track('song','creator'),track('rejected','bad','Pop',{approval_status:'rejected'}),track('private-track','blocked')];
 const result=recommendPeople(entries,catalog,{uid:'self',blocked:new Set(['blocked']),artists:['Favorite'],genres:['Pop']});
 assert.deepEqual(result.map(p=>[p.user_id,p.score]),[['fan',5],['creator',2]]);
});
test('no genre or shared-favorite credit from blocked or unpublished tracks',()=>{
 const result=recommendPeople([person('fan',{top_track_ids:['secret','unpublished','rejected']}),person('blocked-creator')],[track('secret','blocked-creator'),track('unpublished','fan','Pop',{is_published:false}),track('rejected','fan','Pop',{approval_status:'rejected'})],{blocked:new Set(['blocked-creator']),genres:['Pop'],artists:['Favorite']});
 assert.equal(result.length,1);assert.equal(result[0].score,0);
});
test('rank uses the viewer priority across multiple approved genres, not catalog iteration order',()=>{
 const [p]=recommendPeople([person('creator')],[track('a','creator','Rock'),track('b','creator','Pop')],{genres:['Pop','Rock']});
 assert.equal(p.reason,'Uploads Pop');
});
test('onboarding requests only public profiles and does not load visitor palette properties',()=>{
 const source=readFileSync('src/components/NewMemberOnboarding.jsx','utf8');
 const query=source.split('\n').find(line=>line.includes('PublicProfile.filter('));
 assert.ok(query.includes('profile_private:{$ne:true}'));assert.ok(query.includes('"profile_private"'));assert.doesNotMatch(query,/profile_background_/);
});
