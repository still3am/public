import assert from "node:assert/strict";
import fs from "node:fs";
import * as matching from "../src/lib/searchMatching.js";
import {fuzzySongs,fuzzyArtists} from "../src/lib/fuzzySongs.js";
globalThis.window={addEventListener(){}};
globalThis.__searchBudget={matching,fuzzySongs,fuzzyArtists,hidden:["blocked"],cached:[],server:[],people:[],artists:[],pages:0,catalogReads:0,peopleScans:0,coverScopes:[]};
let source=fs.readFileSync("src/lib/globalSearch.js","utf8")
 .replace("import {fuzzySongs,fuzzyArtists} from './fuzzySongs.js';","const {fuzzySongs,fuzzyArtists}=globalThis.__searchBudget;")
 .replace(/import \{readAllPages\}[^;]*;/,"const readAllPages=async fetch=>{globalThis.__searchBudget.peopleScans++;return fetch({});};")
 .replace(/import \{scoreTrack,searchScore,normalizeSearch,hasProviderLyrics,LYRIC_MATCH_SCORE\}[^;]*;/,"const {scoreTrack,searchScore,normalizeSearch,hasProviderLyrics,LYRIC_MATCH_SCORE}=globalThis.__searchBudget.matching;")
 .replace(/import \{ base44,playlistDatabase \}[^;]*;/,`const base44={entities:{Artist:{filter:async()=>globalThis.__searchBudget.artists},PublicProfile:{filter:async()=>globalThis.__searchBudget.people},Playlist:{filter:async()=>[]}}},playlistDatabase=base44;`)
 .replace(/import \{ audience,publishedPage,getPublishedTracks,getArtists,peekPublishedTracks \}[^;]*;/,`const audience=async()=>globalThis.__searchBudget.hidden,publishedPage=async(query,options,scope)=>{const s=globalThis.__searchBudget;if(query.cover_art_url){s.pages++;s.coverScopes.push(scope);return {items:[],has_more:true,next_cursor:"next"};}return s.server;},getPublishedTracks=async()=>{globalThis.__searchBudget.catalogReads++;return globalThis.__searchBudget.cached;},getArtists=async()=>[],peekPublishedTracks=()=>globalThis.__searchBudget.cached;`)
 .replace(/import \{ splitArtistNames \}[^;]*;/,"const splitArtistNames=value=>value.split(/,\\s*/);");
const {globalSearch,searchPeople}=await import("data:text/javascript;base64,"+Buffer.from(source).toString("base64"));
const s=globalThis.__searchBudget;
s.server=Array.from({length:40},(_,i)=>({id:"popular-"+i,title:"Echoes Deluxe "+i,artist:"Artist",play_count:1000-i,uploader_id:"public"}));
s.cached=[...s.server,{id:"exact",title:"Echoes",artist:"Artist",play_count:1,uploader_id:"public"},{id:"blocked-exact",title:"Echoes",artist:"Another",play_count:5000,uploader_id:"blocked"}];
const found=await globalSearch("Echoes",{fresh:true});
assert.equal(found.tracks[0].id,"exact","exact cached item outranks top 40 popular variants");
assert.ok(!found.tracks.some(t=>t.id==="blocked-exact"),"fresh audience excludes blocked cached track");
assert.equal(s.catalogReads,0,"already available cache does not trigger a full catalog scan");
s.artists=[{id:"a",name:"Echoes",cover_art_url:""}];
await globalSearch("Echoes",{fresh:true});
assert.equal(s.pages,2,"unavailable optional artwork no longer runs up to 40 pages");
assert.deepEqual(s.coverScopes,[["blocked"],["blocked"]],"reuse the authorized audience in artwork queries");
s.people=[{user_id:"alias",display_name:"Other Alias",username:"other",full_name:"Alex Morgan"},{user_id:"prefix",display_name:"Alex Morgan Team",username:"team"},{user_id:"blocked",display_name:"Alex Morgan"}];
const before=s.peopleScans;
const people=await searchPeople("Alex Morgan",s.hidden);
assert.equal(people.data.results[0].id,"alias");
assert.equal(people.data.results[0].display_name,"Other Alias");
assert.equal(people.data.results[0].full_name,undefined,"ranking does not reveal the private projection field");
assert.ok(!people.data.results.some(t=>t.id==="blocked"));
assert.equal(s.peopleScans,before,"exact direct match avoids fuzzy full-directory read");
console.log("PASS exact cached track ranking, scoped artwork request budget, full-name ranking and denied-user exclusion");
