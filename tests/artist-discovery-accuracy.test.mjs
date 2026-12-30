import {test} from 'node:test';import assert from 'node:assert/strict';
import {rankSimilarArtists} from '../src/lib/similarArtists.js';
import {applyAlbumInfo,rememberAlbumInfo,canInferAlbum} from '../src/lib/albumEnrichment.js';
const track=(id,artist,genre='R&B',extra={})=>({id,artist,title:id,genre,is_published:true,approval_status:'approved',play_count:10,...extra});
const artists=['Target','A','B','C','Duo & Group','Duo','Group','Hidden','Wrong'].map(name=>({id:name,name}));
test('recognized collaboration and title guest credits count once, but known group stays whole',()=>{
 const result=rankSimilarArtists({target:'Target',tracks:[track('target','Target')],artists,catalog:[track('one','A, B feat. C'),track('one','A, B feat. C'),track('two','A','R&B',{title:'Two (feat. B)'}),track('three','Duo & Group'),track('four','Target'),track('blocked','Hidden','R&B',{uploader_id:'blocked'}),track('unpublished','Wrong','R&B',{is_published:false})],blocked:new Set(['blocked'])});
 assert.deepEqual(new Set(result.map(x=>x.name)),new Set(['A','B','C','Duo & Group']));
 assert.equal(result.find(x=>x.name==='A').songs,2);assert.equal(result.find(x=>x.name==='B').songs,2);
 assert.equal(result.find(x=>x.name==='C').songs,1);assert.equal(result.find(x=>x.name==='Duo & Group').songs,1);
});
test('avoid unknown genre, blocked uploads, unapproved tracks and current artist',()=>{
 const result=rankSimilarArtists({target:'Target',tracks:[track('target','Target')],artists,catalog:[track('other','A','Other'),track('pending','B','R&B',{approval_status:'pending'}),track('self','Target')]});
 assert.deepEqual(result,[]);
});
test('inferred albums never survive corrected metadata or replace explicit album',()=>{
 const original=track('album','A','R&B',{duration_seconds:180,album_name:'Unknown Album'}),info={album:'Verified',albumArtist:'A',releaseDate:'2020-01-01'};
 assert.equal(rememberAlbumInfo(original,info),true);
 assert.equal(applyAlbumInfo(original).album_name,'Verified');
 assert.equal(rememberAlbumInfo(original,info),false);
 assert.equal(applyAlbumInfo({...original,title:'Different'}).album_name,'Unknown Album');
 assert.equal(applyAlbumInfo({...original,duration_seconds:190}).album_name,'Unknown Album');
 assert.equal(applyAlbumInfo({...original,album_name:'Explicit'}).album_name,'Explicit');
 assert.equal(canInferAlbum({...original,duration_seconds:0}),false);
 assert.equal(rememberAlbumInfo({...original,duration_seconds:0},info),false);
});
