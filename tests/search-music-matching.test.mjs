import {fuzzySongs,fuzzyArtists} from '../src/lib/fuzzySongs.js';
globalThis.__fuzzy={fuzzySongs,fuzzyArtists};
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {scoreTrack, searchScore, normalizeSearch, rememberProviderLyrics, hasProviderLyrics, LYRIC_MATCH_SCORE} from '../src/lib/searchMatching.js';

const lagos = {id:'lagos', title:'Lagos Love', artist:'Tems', cover_art_url:'tems.jpg', play_count:2};
const tracks = [
  lagos,
  {id:'unrelated', title:'Tems lagost lovebug', artist:'Someone Else'},
  {id:'other', title:'Lagos Love', artist:'Other Artist'},
  {id:'named-drake', title:'Drake & Josh', artist:'Raq baby'},
  {id:'drake', title:'Best I Ever Had', artist:'Drake'},
  {id:'collab', title:'Fountains (with Tems)', artist:'Drake, Tems'},
];
for (const query of ['Tems Lagos love', 'Lagos love Tems', '  TEMS   Lagos Love ', 'tems lagos-love']) {
  assert.ok(scoreTrack(lagos,query)>0, query);
  assert.equal(scoreTrack(tracks[1],query),0,'all artist and title terms must match');
}
assert.ok(scoreTrack(tracks[3],'Drake')>scoreTrack(tracks[2],'Drake'),'artist search prioritizes credited songs');
assert.ok(scoreTrack(lagos,'tems lagso love')>0,'typo fallback matches across fields');
assert.ok(scoreTrack({title:'Déjà Vu',artist:'Beyoncé'},'beyonce deja vu')>0);

assert.equal(scoreTrack({title:'Another Song', uploader_name:'Lagos Love'},'Lagos Love'),0);
assert.equal(scoreTrack({lyrics_text:'stay here all night'},'stay night'),0);
assert.equal(scoreTrack({lyrics_text:'stay here all night'},'stay'),0);
assert.equal(scoreTrack({lyrics_text:'[00:12.02]Stay here\n[00:14.20]all night'},'stay here all night'),60);

globalThis.window = {addEventListener(){}};
const queries = [];
const matches = (track, query) => {
  if (query.$and && !query.$and.every(part => matches(track,part))) return false;
  if (query.$or && !query.$or.some(part => matches(track,part))) return false;
  return Object.entries(query).every(([field,value]) => field.startsWith('$') ||
    field === 'is_published' || (value?.$regex ? new RegExp(value.$regex,value.$options).test(track[field]||'') : true));
};
globalThis.__searchMusic = {
  matching:{scoreTrack,searchScore,normalizeSearch,hasProviderLyrics,LYRIC_MATCH_SCORE},
  tracks,
  api:{entities:{
    Track:{filter:async query=>{queries.push(query);return tracks.filter(track=>matches(track,query));}},
    Artist:{filter:async()=>[]},
    Playlist:{filter:async()=>[]},
    PublicProfile:{filter:async()=>[]},
  }},
};
let source = fs.readFileSync('src/lib/globalSearch.js','utf8').replace("import {fuzzySongs,fuzzyArtists} from './fuzzySongs.js';",'const {fuzzySongs,fuzzyArtists}=globalThis.__fuzzy;')
  .replace(/import \{readAllPages\}[^;]*;/, 'const readAllPages=async fetch=>{const page=await fetch({});return Array.isArray(page)?page:page.items;};')
  .replace(/import \{scoreTrack,searchScore,normalizeSearch,hasProviderLyrics,LYRIC_MATCH_SCORE\}[^;]*;/,'const {scoreTrack,searchScore,normalizeSearch,hasProviderLyrics,LYRIC_MATCH_SCORE}=globalThis.__searchMusic.matching;')
  .replace(/import \{ base44,playlistDatabase \}[^;]*;/,'const base44=globalThis.__searchMusic.api,playlistDatabase=globalThis.__searchMusic.api;')
  .replace(/import \{ audience,publishedPage,getPublishedTracks,getArtists,peekPublishedTracks \}[^;]*;/,'const audience=async()=>[],publishedPage=async query=>globalThis.__searchMusic.api.entities.Track.filter(query),getPublishedTracks=async()=>globalThis.__searchMusic.tracks,getArtists=async()=>[],peekPublishedTracks=()=>globalThis.__searchMusic.tracks;')
  .replace(/import \{ splitArtistNames \}[^;]*;/,'const splitArtistNames=(value,lower=true)=>value.split(/,\\s*/).map(name=>lower?name.toLowerCase():name);');
const {globalSearch}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const combined=await globalSearch('Tems Lagos love',{fresh:true});
assert.deepEqual(combined.tracks.map(track=>track.id),['lagos']);
assert.ok(queries.some(query=>query.$or?.some(part=>part.$and?.length===3)),'server query matches tokens across metadata fields');
rememberProviderLyrics(lagos, 'A unique phrase from the provider');
const provider = await globalSearch('unique phrase from the provider', {fresh:true});
assert.deepEqual(provider.tracks.map(track=>track.id), ['lagos']);
assert.deepEqual(provider.lyricMatchIds, ['lagos']);
assert.equal(scoreTrack({...lagos,artist:'Someone Else'}, 'unique phrase from the provider'), 0);
const tems=await globalSearch('tems',{fresh:true});
assert.equal(tems.artists.length,1);
assert.equal(tems.artists[0].name,'Tems');
assert.equal(tems.artists[0].cover_art_url,'tems.jpg');
const drake=await globalSearch('Drake',{fresh:true});
assert.equal(drake.artists[0].name,'Drake');
assert.notEqual(drake.tracks[0].id,'named-drake');
assert.equal(tems.failed,false);
console.log('PASS combined artist/title queries, punctuation, typo and accent recovery, credited artist discovery, artwork and ranking');