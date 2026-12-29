import {sdkFixtureImports} from "./sdk-source-fixture.mjs";
import {BANNER_PRESETS,savePresetBanner} from "../src/lib/bannerPresets.js";
globalThis.BANNER_PRESETS=BANNER_PRESETS;globalThis.savePresetBanner=savePresetBanner;
import assert from "node:assert/strict";
import fs from "node:fs";
import {AVATAR_PRESETS} from "../src/lib/avatarPresets.js";
import {savePresetAvatar,withPresetAvatar} from "../src/lib/nativeAvatar.js";
let user,row,writes,reads,blocked=[],ignored=false,publicIgnored=false,switchDuringRead=false,failBlock=false,gatewayCalls=0;
function reset(){user={id:"owner",top_track_ids:["a","gone","b","also-gone"]};row={id:"public",user_id:"owner",visible:true,top_track_ids:[...user.top_track_ids]};writes=[];reads=[];blocked=[];ignored=false;publicIgnored=false;switchDuringRead=false;failBlock=false;gatewayCalls=0;}
reset();globalThis.window={dispatchEvent(){},addEventListener(){},removeEventListener(){}};
globalThis.__rotationRaw={auth:{me:async()=>structuredClone(user),updateMe:async patch=>{writes.push(patch);if(!ignored)Object.assign(user,structuredClone(patch));return structuredClone(user);}},
entities:{Track:{filter:async(query,sort,limit,skip,fields)=>{
 assert.equal(query.is_published,true);assert.equal(query.approval_status,"approved");
 assert.ok(fields.includes("title"));assert.ok(!fields.includes("audio_file_uri"));
 reads.push(...query.id.$in);
 const tracks=query.id.$in.filter(id=>!["gone","also-gone"].includes(id)).map(id=>({id,title:id,uploader_id:id==="blocked"?"other":"public-catalog-v1",is_published:id!=="private",approval_status:id==="pending"?"pending":"approved",audio_url:id==="protected"?"":"https://audio.test/song",audio_file_uri:"private/never-return"}));
 if(switchDuringRead)user.id="different";
 return {items:tracks,has_more:false};
}},Block:{filter:async(query)=>{if(failBlock)throw Error("block check unavailable");return blocked.includes(query.$or[0].blocked_user_id)?[query.$or[0]]:[];}},PublicProfile:{filter:async()=>[structuredClone(row)],update:async(id,patch)=>{assert.equal(id,"public");if(!publicIgnored)Object.assign(row,structuredClone(patch));}}},
functions:{invoke:async()=>{gatewayCalls++;throw Error("Function unavailable");}}};
globalThis.__rotationAvatars=AVATAR_PRESETS;globalThis.__rotationSave=savePresetAvatar;globalThis.__rotationWith=withPresetAvatar;
const source=fs.readFileSync("src/api/base44Client.js","utf8").replace(/^import[^;]+;/gm,"");
const prelude="const AVATAR_PRESETS=globalThis.__rotationAvatars,savePresetAvatar=globalThis.__rotationSave,withPresetAvatar=globalThis.__rotationWith,createClient=()=>globalThis.__rotationRaw,appParams={},recoveredAlbumMetadata={},recoveredAlbumResult=value=>value,withRecoveredAlbumMetadata=value=>value;";
const {base44,readNativeProfileTracks}=await import("data:text/javascript;base64,"+Buffer.from(sdkFixtureImports()+prelude+source).toString("base64"));
await base44.auth.updateMe({top_track_ids:["a","b","also-gone"]});
assert.deepEqual(user.top_track_ids,["a","b","also-gone"]);assert.deepEqual(row.top_track_ids,user.top_track_ids);assert.equal(reads.length,0,"removal must not re-authorize missing retained IDs");
reset();await base44.auth.updateMe({top_track_ids:["a","new","b","also-gone"]});assert.deepEqual(reads,["new"]);assert.deepEqual(row.top_track_ids,user.top_track_ids);
reset();await base44.auth.updateMe({top_track_ids:[]});assert.deepEqual(row.top_track_ids,[]);
reset();ignored=true;await assert.rejects(base44.auth.updateMe({top_track_ids:["a"]}),/confirmed/);
reset();publicIgnored=true;await assert.rejects(base44.auth.updateMe({top_track_ids:["a"]}),/public songs were not confirmed/);
reset();await assert.rejects(base44.auth.updateMe({top_track_ids:["a","a"]}),/eight different/);assert.equal(writes.length,0);
reset();await assert.rejects(base44.auth.updateMe({top_track_ids:Array.from({length:9},(_,i)=>String(i))}),/eight different/);
reset();user.disabled=true;await assert.rejects(base44.auth.updateMe({top_track_ids:[]}),/unavailable/);assert.equal(writes.length,0);
reset();await assert.rejects(base44.auth.updateMe({top_track_ids:["private"]}),/approved catalog song/);assert.equal(writes.length,0);
reset();await assert.rejects(base44.auth.updateMe({top_track_ids:["a"],bio:"New text"}),/Function unavailable/);assert.equal(writes.length,0);
reset();await base44.auth.updateMe({top_track_ids:["a","protected"],featured_track_id:"new"});
assert.deepEqual(user.top_track_ids,["a","protected"]);assert.equal(row.featured_track_id,"new");assert.equal(gatewayCalls,0,"editing both song slots cannot invoke a metered function");
reset();const details=await readNativeProfileTracks(globalThis.__rotationRaw,["protected","private","pending","a","gone"],"owner");
assert.deepEqual(details.map(t=>t.id),["protected","a"],"only approved requested tracks are returned in profile order");
assert.equal(details[0]._private_audio,true);assert.ok(!Object.hasOwn(details[0],"audio_file_uri"));assert.equal(gatewayCalls,0,"reading profile choices does not sign audio");
reset();blocked=["other"];assert.deepEqual(await readNativeProfileTracks(globalThis.__rotationRaw,["blocked"],"owner"),[]);await assert.rejects(base44.auth.updateMe({top_track_ids:["blocked"]}),/approved catalog song/);assert.equal(writes.length,0);
reset();failBlock=true;await assert.rejects(base44.auth.updateMe({top_track_ids:["new"]}),/block check unavailable/);assert.equal(writes.length,0);
reset();switchDuringRead=true;await assert.rejects(base44.auth.updateMe({top_track_ids:["new"]}),/account changed/);assert.equal(writes.length,0);
reset();await assert.rejects(base44.auth.updateMe({featured_track_id:"pending"}),/approved catalog song/);assert.equal(writes.length,0);
reset();row.user_id="different";await assert.rejects(base44.auth.updateMe({top_track_ids:["a"]}),/public profile/);assert.equal(writes.length,0);
console.log("PASS rotation removal with retained missing songs, ordered replacement, clear-all, confirmed public persistence, ignored writes, limits, suspension, track authorization and text moderation");

// Profile lists and totals use the same native data, not paid gateway reads.
// Test both own private rows and a visitor's published-only view.
const summarySource=fs.readFileSync("src/lib/profileSummary.js","utf8").replace(/^import[^;]+;/gm,"");
let summaryViewer={id:"viewer"},summaryHidden=false,summaryPrivate=false;
const summaryDb={
 auth:{me:async()=>({...summaryViewer})},
 entities:{
  PublicProfile:{filter:async()=>[{user_id:"artist",visible:true,profile_private:summaryPrivate}]},
  Block:{filter:async()=>summaryHidden?[{user_id:"artist",blocked_user_id:"viewer"}]:[]},
  Track:{filter:async query=>({items:[
   {id:"approved",uploader_id:query.uploader_id,is_published:true,approval_status:"approved",play_count:4,like_count:2},
   {id:"private",uploader_id:query.uploader_id,is_published:false,approval_status:"draft",play_count:3,like_count:1,audio_file_uri:"private/hidden"},
   {id:"foreign",uploader_id:"different",is_published:true,approval_status:"approved"}
  ]})}
 }};
globalThis.__summaryFixture=summaryDb;
globalThis.window={addEventListener(){},dispatchEvent(){}};
const pre="const playlistDatabase=globalThis.__summaryFixture,base44=playlistDatabase,cache={fetchQuery:({queryFn})=>queryFn()},readAllPages=async fn=>(await fn({limit:100})).items;";
const {readProfileTracks,readProfileTotals}=await import("data:text/javascript;base64,"+Buffer.from(pre+summarySource).toString("base64"));
assert.deepEqual((await readProfileTracks("viewer","artist")).map(t=>t.id),["approved"]);
assert.deepEqual(await readProfileTotals("viewer","artist",()=>readProfileTracks("viewer","artist")),{plays:4,likes:2});
const ownRows=await readProfileTracks("viewer","viewer");
assert.deepEqual(ownRows.map(t=>t.id),["approved","private"]);
assert.ok(!Object.hasOwn(ownRows[1],"audio_file_uri"));
summaryHidden=true;await assert.rejects(readProfileTracks("viewer","artist"),/Profile unavailable/);summaryHidden=false;
summaryPrivate=true;await assert.rejects(readProfileTracks("viewer","artist"),/Profile unavailable/);summaryPrivate=false;
summaryViewer={id:"other"};await assert.rejects(readProfileTracks("viewer","artist"),/Account unavailable or changed/);
