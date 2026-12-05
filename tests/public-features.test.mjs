import assert from "node:assert/strict";
import fs from "node:fs";
import {buildRecap,recapBounds} from "../src/lib/recapModel.js";
import {recapSelection,recapMix,RECAP_PALETTES,MONTHLY_RECAP_PALETTES} from "../src/lib/recapPresentation.js";
import {searchScore,scoreTrack,editDistance} from "../src/lib/searchMatching.js";
import {releaseNotifications,artistKey,artistReleaseNames} from "../src/lib/artistReleaseModel.js";
import {rms,matchedComparisonGain,createPureGraph} from "../src/lib/pureAudio.js";
import {shouldUseGapless,TRANSITION_MODES} from "../src/lib/transitions.js";
const catalog=[{id:"a",title:"Dior",artist:"Pop Smoke",genre:"Hip-Hop"},{id:"b",title:"Blinding Lights",artist:"The Weeknd",genre:"Pop"}];
const sessions=[{session_key:"s1",track_id:"a",started_at:"2026-10-04T12:00:00",listened_seconds:35},{session_key:"s1",track_id:"a",started_at:"2026-10-04T12:00:00",listened_seconds:35},{session_key:"s2",track_id:"b",started_at:"2026-09-01T12:00:00",listened_seconds:50},{session_key:"short",track_id:"a",started_at:"2026-10-05T12:00:00",listened_seconds:1}];
const events=[{track_id:"a",created_date:"2026-10-04T12:00:30"},{track_id:"a",created_date:"2026-10-06T12:00:00"},{track_id:"b",created_date:"2025-10-06T12:00:00"}];
const october=buildRecap(sessions,events,catalog,"month","2026-10-15T12:00:00");
assert.equal(october.plays,2);assert.equal(october.tracks[0].id,"a");assert.equal(october.artist,"Pop Smoke");
assert.equal(buildRecap(sessions,events,catalog,"year","2026-10-15T12:00:00").plays,3);
assert.equal(recapBounds("month","2026-12-15T12:00:00").end.getFullYear(),2027);
assert.equal(buildRecap(sessions,events,[],"month","2026-10-15T12:00:00").plays,0);
console.log("PASS monthly/yearly recaps respect date boundaries, deduplicate sync events and omit inaccessible songs");
const albumCatalog=[
 {id:"a",title:"Song A",artist:"Artist One",album_name:"Blue"},
 {id:"b",title:"Song B",artist:"Artist One",album_name:"Blue"},
 {id:"c",title:"Song C",artist:"Artist Two",album_id:"album-2"},
 {id:"short",title:"Interlude",artist:"Artist Three",duration_seconds:12},
];
const albumHistory=[
 {session_key:"a",track_id:"a",started_at:"2026-06-10T12:00:00",listened_seconds:35},
 {session_key:"a",track_id:"a",started_at:"2026-06-10T12:00:00",listened_seconds:40},
 {session_key:"b",track_id:"b",started_at:"2026-06-11T12:00:00",listened_seconds:29},
 {session_key:"c",track_id:"c",started_at:"2026-06-12T12:00:00",listened_seconds:60},
 {session_key:"short",track_id:"short",started_at:"2026-06-13T12:00:00",listened_seconds:12},
 {session_key:"hidden",track_id:"hidden",started_at:"2026-06-14T12:00:00",listened_seconds:999},
];
const annual=buildRecap(albumHistory,[{track_id:"c",created_date:"2026-06-15T12:00:00"}],albumCatalog,"year","2026-06-10T12:00:00",[{id:"album-2",title:"Red",artisan:"Artist Two"}]);
assert.equal(annual.seconds,141);
assert.deepEqual(annual.albums.map(({title,seconds})=>[title,seconds]),[["Blue",69],["Red",60]]);
assert.equal(annual.topSong.id,"c");
assert.equal(annual.topSong.recap_plays,2);
assert.equal(annual.topArtist.title,"Artist One");
assert.equal(annual.artistByMonth[5].title,"Artist One");
assert.equal(annual.artistByMonth[5].seconds,69);
assert.equal(annual.artistByMonth[0],null);
assert.equal(annual.artistByMonth.filter(Boolean).length,1);

assert.equal(buildRecap([albumHistory[2]],[],albumCatalog,"year","2026-06-10T12:00:00").topSong,null);
assert.equal(buildRecap([albumHistory[4]],[],albumCatalog,"year","2026-06-10T12:00:00").topSong.id,"short");

const all=buildRecap(sessions,events,catalog,"all");
assert.equal(all.plays,4);assert.equal(all.unique,2);
assert.equal(buildRecap([...sessions,{...sessions[0],listened_seconds:90}],events,catalog,"month","2026-10-15T12:00:00").seconds,90);
assert.ok(recapSelection("month","2026-10",new Date("2026-10-01T12:00:00")));
assert.equal(recapSelection("month","2026-13"),null);
assert.equal(recapSelection("month","2027-01",new Date("2026-10-01")),null);
assert.equal(recapSelection("year","2027",new Date("2026-10-01")),null);
assert.equal(recapSelection("all","unexpected"),null);
assert.equal(recapSelection("unknown","2026"),null);
const monthlyMix=recapMix(recapSelection("month","2026-10",new Date("2026-10-19")),october);
assert.equal(monthlyMix.kind,"recap");assert.equal(monthlyMix.tracks[0].id,"a");
assert.equal(monthlyMix.title,"Your October Recap");
assert.deepEqual(monthlyMix.palette,MONTHLY_RECAP_PALETTES[9]);
assert.equal(monthlyMix.artTitle,"October\nRecap");
assert.equal(MONTHLY_RECAP_PALETTES.length,12);
assert.equal(new Set(MONTHLY_RECAP_PALETTES.map(p=>p.join(","))).size,12);
for(let m=0;m<12;m++){
 const selected=recapSelection("month","2025-"+String(m+1).padStart(2,"0"),new Date("2026-10-19"));
 assert.deepEqual(recapMix(selected,october).palette,MONTHLY_RECAP_PALETTES[m]);
 assert.ok(MONTHLY_RECAP_PALETTES[m].every(color=>/^#[0-9a-f]{6}$/i.test(color)));
}
assert.deepEqual(recapMix(recapSelection("year","2026"),october).palette,RECAP_PALETTES.year);
assert.notDeepEqual(RECAP_PALETTES.month,RECAP_PALETTES.year);
assert.equal(recapMix(recapSelection("all"),all).title,"Your All Time Recap");
console.log("PASS all-time ranking, longest synced sessions, route validation and recap playlist metadata");
assert.equal(editDistance("drkae","drake"),1);assert.ok(searchScore("Beyoncé","beyonce")>0);assert.ok(searchScore("The Weeknd","weekend")>0);assert.ok(scoreTrack({title:"Dior",artist:"Pop Smoke"},"pop smkoe")>0);assert.ok(scoreTrack({lyrics_text:"Maybe you are better without me"},"better without")>0);assert.equal(searchScore("Dior","radioactive"),0);assert.ok(searchScore("Dior","dior")>searchScore("Dior","diorr"));
console.log("PASS accent, punctuation, featured-artist, lyric and typo searches rank exact matches first");
assert.deepEqual(artistReleaseNames("Drake (feat. The Weeknd)"),["Drake","The Weeknd"]);
assert.deepEqual(artistReleaseNames("Drake & DRAKE; Future / Tems"),["DRAKE","Future","Tems"]);
assert.deepEqual(artistReleaseNames(""),[]);
const follows=[{id:"sub",artist_key:artistKey("The Weeknd"),artist_name:"The Weeknd",created_date:"2026-10-01T00:00:00Z",read_track_ids:["old"]}];
const releases=releaseNotifications(follows,[{id:"new",artist:"Drake & The Weeknd",is_published:true,approval_status:"approved",published_at:"2026-10-04T00:00:00Z",created_date:"2026-01-01T00:00:00Z"},{id:"old",artist:"The Weeknd",is_published:true,approval_status:"approved",created_date:"2026-09-01T00:00:00Z"},{id:"pending",artist:"The Weeknd",is_published:false,approval_status:"pending",created_date:"2026-10-04T00:00:00Z"}]);
assert.equal(releases.length,1);assert.equal(releases[0].track_id,"new");assert.equal(releases[0].read,false);
assert.equal(releaseNotifications([{...follows[0],read_track_ids:["new"]}],releases.map(n=>n.track))[0].read,true);
assert.equal(releaseNotifications(follows,[{id:"feat",artist:"Drake (feat. The Weeknd)",is_published:true,approval_status:"approved",created_date:"2026-10-04T00:00:00Z"}]).length,1);
console.log("PASS song-menu artist names and release alerts share feature parsing, exclude old/pending songs and retain read state");
assert.equal(rms([1,-1]),1);assert.equal(matchedComparisonGain(.5,.25),.5);assert.equal(matchedComparisonGain(0,0,.7),.7);assert.equal(matchedComparisonGain(.01,1),1);
const album={album_id:"album",track_number:1},next={album_id:"album",track_number:2},fade={mode:TRANSITION_MODES.CROSSFADE,preserveAlbums:true};
assert.equal(shouldUseGapless(fade,album,next),false);assert.equal(shouldUseGapless({...fade,preserveAlbums:false},album,next),false);assert.equal(shouldUseGapless(fade,album,{...next,track_number:4}),false);assert.equal(shouldUseGapless({mode:"off"},album,next),false);assert.equal(shouldUseGapless({mode:"gapless"},null,null),true);
console.log("PASS legacy album preferences cannot override crossfade; gapless remains explicit");
let nodes=[],meters=0;const param=()=>({value:0,cancelScheduledValues(){},setTargetAtTime(v){this.value=v;}}),node=()=>{const n={gain:param(),frequency:param(),Q:param(),threshold:param(),ratio:param(),knee:param(),attack:param(),release:param(),connections:[],connect(to){this.connections.push(to);}};nodes.push(n);return n;};
const ctx={currentTime:0,createBiquadFilter:node,createGain:node,createDynamicsCompressor:node,createAnalyser(){const n=node(),level=++meters===1?.5:.25;n.getFloatTimeDomainData=a=>a.fill(level);return n;}};
const graph=createPureGraph(ctx);graph.apply({enabled:true,clarity:50,bass:40,balance:40});for(let i=0;i<30;i++)graph.measure();graph.apply({enabled:false},false,true);assert.ok(Math.abs(nodes[4].gain.value-.5)<.001);assert.equal(nodes[5].ratio.value,1);assert.equal(graph.input,nodes[6]);assert.ok(nodes[6].connections.includes(nodes[0]));
console.log("PASS PURE meters compare pre-processing and output levels and apply matched dry gain");
const schema=JSON.parse(fs.readFileSync("base44/entities/Playlist.jsonc","utf8"));assert.notEqual(schema.properties.collaborator_ids.rls.read,true);assert.deepEqual(schema.properties.collaborator_ids.rls.read.$or,[{"data.creator_id":"{{user.id}}"},{"data.collaborator_ids":{$in:["{{user.id}}"]}},{user_condition:{role:"admin"}}]);
for(const name of ["ListeningSession","PurePreset","ArtistSubscription"]){const s=JSON.parse(fs.readFileSync("base44/entities/"+name+".jsonc","utf8"));assert.deepEqual(s.rls.read,{created_by_id:"{{user.id}}"});}
console.log("PASS personal features are account-private and public playlists expose no collaboration membership");