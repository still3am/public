import test from 'node:test';import assert from 'node:assert/strict';
import {buildArtistDirectory,groupArtistDirectory,pickDirectoryLetter,directoryTrackQuery} from '../src/lib/artistDirectory.js';
const pub=(id,artist,uploader_id="u2",extra={})=>({id,artist,uploader_id,is_published:true,approval_status:"approved",...extra});
const records=[{id:"r1",name:"Beyoncé",aliases:["Beyonce","Bey"]},{id:"r2",name:"Bob Marley & The Wailers"},{id:"r3",name:"Future"}];
test("library counts once per recording and canonical aliases, preserves named group",()=>{
 const rows=buildArtistDirectory({view:"library",uid:"u1",records,tracks:[pub("t1","Beyonce, Bey","u2",{cover_art_url:"a",play_count:1}),pub("t1","Beyoncé"),pub("t2","Bob Marley & The Wailers"),pub("t3","Beyonce feat. Future","u2",{cover_art_url:"b",play_count:8})]});
 assert.deepEqual(rows.map(({display,count})=>[display,count]),[["Beyoncé",2],["Bob Marley & The Wailers",1],["Future",1]]);assert.equal(rows[0].cover,"b");
 assert.equal(groupArtistDirectory(rows,"beyonce")[0].key,"B");assert.equal(groupArtistDirectory(rows,"Bey")[0].items.length,1);
});
test("never includes blocked or another account’s private metadata even if supplied",()=>{
 const rows=buildArtistDirectory({view:"library",uid:"u1",blocked:new Set(["blocked"]),tracks:[pub("t1","Hidden","blocked"),pub("t2","Private","other",{is_published:false,approval_status:"private"}),pub("t3","Own","u1",{is_published:false,approval_status:"private"}),pub("t4","Public")]});
 assert.deepEqual(rows.map(r=>r.display),["Own","Public"]);assert.deepEqual(buildArtistDirectory({view:"library",uid:null,tracks:[pub("t","Public")]}),[]);
 assert.deepEqual(directoryTrackQuery("u1",["t3"]),{id:{$in:["t3"]},$or:[{is_published:true,approval_status:"approved"},{uploader_id:"u1"}]});
});
test("followed identities remain distinct until known counts, ignore other accounts and dedupe aliases",()=>{
 const followed=[{created_by_id:"u1",artist_name:"Beyoncé"},{created_by_id:"u1",artist_name:"Bey"},{created_by_id:"u1",artist_name:"Future"},{created_by_id:"u2",artist_name:"Not mine"}];
 const unknown=buildArtistDirectory({view:"followed",uid:"u1",records,followed,tracks:null});assert.deepEqual(unknown.map(r=>[r.display,r.count]),[["Beyoncé",null],["Future",null]]);
 const loaded=buildArtistDirectory({view:"followed",uid:"u1",records,followed,tracks:[pub("a","Beyonce, Bey"),pub("b","Future"),pub("c","Future","u1",{is_published:false,approval_status:"private"})]});assert.deepEqual(loaded.map(r=>[r.display,r.count]),[["Beyoncé",1],["Future",1]]);
});
test("alphabet uses accent folded names and rejects bad geometry",()=>{assert.deepEqual(groupArtistDirectory([{display:"Élan"},{display:"3AM"}],"").map(g=>g.key),["E","#"]);assert.equal(pickDirectoryLetter(["A","M","Z"],-2,0,30),"A");assert.equal(pickDirectoryLetter(["A","M","Z"],18,0,30),"M");assert.equal(pickDirectoryLetter(["A","M","Z"],31,0,30),"Z");assert.equal(pickDirectoryLetter(["A"],1,0,0),null);});
