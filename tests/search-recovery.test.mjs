import {fuzzySongs,fuzzyArtists} from '../src/lib/fuzzySongs.js';
globalThis.__fuzzy={fuzzySongs,fuzzyArtists};
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(p,'utf8');
const importSource=source=>import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
let shape='array',peopleFail=false;
const tracks=[{id:'t1',title:'Denzel song',artist:'Artist',play_count:1}];
const person={user_id:'u1',display_name:'3AM',full_name:'Denzel Valdez',visible:true};
// The directory is a visibility-gated entity read, so the mock answers its query.
const matchesProfile=(row,query)=>{
 if(!query)return true;
 if(query.visible===true&&row.visible!==true)return false;
 if(query.$or&&!query.$or.some(part=>Object.entries(part).every(([field,value])=>value?.$regex?new RegExp(value.$regex,value.$options).test(row[field]||''):row[field]===value)))return false;
 return true;
};
globalThis.window={addEventListener(){}};
globalThis.__hidden=[];
globalThis.__searchMock={
 entities:{
  Track:{filter:async()=>shape==='array'?tracks:{items:tracks}},
  Artist:{filter:async()=>shape==='array'?[]:{items:[]}},
  PublicProfile:{filter:async query=>{
   if(peopleFail)throw Error('directory unavailable');
   const found=[person].filter(row=>matchesProfile(row,query));
   return shape==='array'?found:{items:found,has_more:false};
  }},
  Playlist:{filter:async()=>shape==='array'?[{id:'p1',name:'Denzel mix'}]:{items:[{id:'p1',name:'Denzel mix'}]}}
 },
 functions:{invoke:async()=>({data:{results:[]}})}
};
globalThis.__matching=await import('../src/lib/searchMatching.js');
let source=read('src/lib/globalSearch.js').replace("import {fuzzySongs,fuzzyArtists} from './fuzzySongs.js';",'const {fuzzySongs,fuzzyArtists}=globalThis.__fuzzy;').replace(/import \{readAllPages\}[^;]*;/,'const readAllPages=async fetch=>{const page=await fetch({});return Array.isArray(page)?page:page.items;};').replace(/import \{scoreTrack,searchScore,normalizeSearch,hasProviderLyrics,LYRIC_MATCH_SCORE\}[^;]*;/,'const {scoreTrack,searchScore,normalizeSearch,hasProviderLyrics,LYRIC_MATCH_SCORE}=globalThis.__matching;').replace(/import \{ base44,playlistDatabase \}[^;]*;/,'const base44=globalThis.__searchMock,playlistDatabase=globalThis.__searchMock;').replace(/import \{ splitArtistNames \}[^;]*;/,'const splitArtistNames=name=>[name];');
source=source.replace(/import \{ audience,publishedPage,getPublishedTracks,getArtists,peekPublishedTracks \}[^;]*;/,'const audience=async()=>globalThis.__hidden,publishedPage=async query=>globalThis.__searchMock.entities.Track.filter(query),peekPublishedTracks=()=>[],getPublishedTracks=async()=>[],getArtists=async()=>[];');
const {globalSearch}=await importSource(source);
for(const mode of ['array','page']){
 shape=mode;const res=await globalSearch('Denzel',{fresh:true});
 assert.equal(res.tracks[0].id,'t1');assert.equal(res.playlists[0].id,'p1');assert.equal(res.people[0].id,'u1');
}
const originalTrackFilter=globalThis.__searchMock.entities.Track.filter;
globalThis.__searchMock.entities.Track.filter=async()=>{throw Error('music unavailable');};
const onlyPeople=await globalSearch('Denzel',{scope:'people',fresh:true});
assert.equal(onlyPeople.people[0].id,'u1');assert.equal(onlyPeople.tracks.length,0);assert.equal(onlyPeople.failed,false);
globalThis.__searchMock.entities.Track.filter=originalTrackFilter;
peopleFail=true;const partial=await globalSearch('Denzel song');assert.equal(partial.tracks.length,1);assert.equal(partial.peopleFailed,true);
peopleFail=false;const retried=await globalSearch('Denzel');assert.equal(retried.people.length,1,'failed directory results must not be cached');
globalThis.__hidden=['u1'];const blocked=await globalSearch('Denzel',{fresh:true});
assert.equal(blocked.people.length,0,'a blocked or hidden listener never appears in search results');
assert.equal(blocked.peopleFailed,false,'a hidden result is not reported as a failure');globalThis.__hidden=[];
globalThis.__usersMock={
 auth:{me:async()=>({id:'caller'})},
 asServiceRole:{entities:{User:{filter:async(query,sort,limit,skip,fields)=>{assert.equal(limit,30);assert.deepEqual(fields,['id','display_name','full_name','avatar_url','is_blocked']);return [{id:'u1',display_name:'3AM',full_name:'Denzel Valdez',email:'private@example.com',bio:'private detail'}];}}}}
};
source=read('base44/functions/searchUsers/entry.ts').replace(/import \{ createClientFromRequest \}[^;]*;/,'const createClientFromRequest=()=>globalThis.__usersMock;');
const {default:handler}=await importSource(source);
const response=await handler(new Request('https://example.test',{method:'POST',body:JSON.stringify({q:'denzel'})}));
assert.equal(response.status,200);const data=await response.json();assert.equal(data.results.length,1);assert.equal(data.results[0].id,'u1');assert.equal(data.results[0].email,undefined);assert.equal(data.results[0].full_name,undefined);assert.equal(data.results[0].bio,undefined);
const originalDirectoryFilter=globalThis.__usersMock.asServiceRole.entities.User.filter;
globalThis.__usersMock.asServiceRole.entities.User.filter=async()=>[];
globalThis.__usersMock.asServiceRole.entities.User.list=async(sort,limit,skip,fields)=>{assert.equal(limit,200);assert.ok(!fields.includes('email'));return [{id:'u1',display_name:'3AM',full_name:'Denzel Valdez'}];};
const legacy=await handler(new Request('https://example.test',{method:'POST',body:JSON.stringify({q:'denzel'})}));
assert.equal((await legacy.json()).results[0].display_name,'3AM');
globalThis.__usersMock.asServiceRole.entities.User.filter=originalDirectoryFilter;

const resolveSocialImports=code=>code.replace(/from '(?:\.\.\/){2}shared\/(freeSocialCaption|noteScope)\.js'/g,(_,module)=>'from '+JSON.stringify(new URL('../base44/shared/'+module+'.js',import.meta.url).href));
source=resolveSocialImports(read('base44/functions/securityGateway/entry.ts')).replace(/import \{ createClientFromRequest \}[^;]*;/,'const createClientFromRequest=()=>globalThis.__usersMock;');
const gateway=(await importSource(source)).default;
const gatewayResponse=await gateway(new Request('https://example.test',{method:'POST',body:JSON.stringify({entity:'User',action:'searchPublic',args:['Denzel']})}));
assert.equal(gatewayResponse.status,200);assert.equal((await gatewayResponse.json()).result[0].display_name,'3AM');
console.log('PASS search array/page results, independent people failure, retry without stale error cache, full-name match behind alias, suspended filtering and private-field exclusion');