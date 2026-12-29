import test from 'node:test';
import assert from 'node:assert/strict';
import {albumKey,albumReferenceForTrack,groupAlbums,hasVerifiedAlbumOrder} from "../src/lib/albumModel.js";
import {albumTitlePattern,resolveCatalogAlbum,artistAlbumCandidates,playableReleaseTrack} from "../src/lib/albumDetailModel.js";
const track=(id,extra={})=>({id,title:id,artist:"Artist A",album_name:"A (Special) + B",is_published:true,approval_status:"approved",audio_url:"synthetic",...extra});
test("album order is truthful when positions are known, absent or repeated across discs",()=>{
 assert.equal(hasVerifiedAlbumOrder([track("a",{track_number:2}),track("b",{track_number:4})]),true);
 assert.equal(hasVerifiedAlbumOrder([track("a",{track_number:0})]),false);
 assert.equal(hasVerifiedAlbumOrder([track("a",{track_number:1}),track("b",{track_number:1})]),false);
 assert.equal(hasVerifiedAlbumOrder([track("a",{track_number:1,disc_number:1}),track("b",{track_number:1,disc_number:2})]),true);
 assert.deepEqual(groupAlbums([track("b",{track_number:4}),track("a",{track_number:2})])[0].tracks.map(t=>t.id),["a","b"]);
});
test("exact album reference falls back to a linked named record, never an unknown album placeholder",()=>{
 const x=track("x",{album_name:"Unknown Album",album_id:"one"});
 assert.equal(albumReferenceForTrack(x),null);
 assert.equal(albumReferenceForTrack(x,{title:"Known Album",artisan:"Artist A"}).key,albumKey("Artist A","Known Album"));
});
test("direct album open reads only linked records for that album, including missing metadata on same linked ID",async()=>{
 const rows=[track("a",{album_id:"a"}),track("b",{album_id:"a",album_name:"Unknown Album"}),track("c",{artist:"Artist B",album_id:"other"}),track("unrelated",{album_name:"Unrelated",album_id:"u"})];
 let linkedIds,requestedTitle;
 const album=await resolveCatalogAlbum(rows,albumKey("Artist A","A (Special) + B"),{
  recordsByTitle:async title=>{requestedTitle=title;return [{id:"a",title:"A (Special) + B",artisan:"Artist A"},{id:"other",title:"A (Special) + B",artisan:"Artist B"}];},
  linkedRecords:async tracks=>{linkedIds=tracks.map(t=>t.id);return [{id:"a",title:"A (Special) + B",artisan:"Artist A"}];}
 });
 assert.equal(requestedTitle,"a (special) + b");assert.deepEqual(linkedIds,["a","b"]);assert.deepEqual(album.tracks.map(t=>t.id),["a","b"]);
 assert.ok(new RegExp(albumTitlePattern("a (special) + b"),"i").test("  A (SPECIAL)   + B  "));
 assert.ok(!new RegExp(albumTitlePattern("a (special) + b"),"i").test("aaaaaaaaa"));
});
test("metadata-only direct album lookup remains available and malformed route does not call services",async()=>{
 const t=track("x",{album_name:"Unknown Album",album_id:"rel"});
 const a=await resolveCatalogAlbum([t],albumKey("Artist A","Known Album"),{recordsByTitle:async()=>[{id:"rel",title:"Known Album",artisan:"Artist A"}],linkedRecords:async()=>[]});
 assert.equal(a.tracks[0].id,"x");
 assert.equal(await resolveCatalogAlbum([t],"not-json",{recordsByTitle:()=>{throw Error("should not")},linkedRecords:()=>{throw Error("should not")}}),null);
});
test("artist album reads are scoped and playback requires an approved playable recording",()=>{
 const a=track("a",{album_id:"a"}),b=track("b",{artist:"Guest",album_id:"a",album_name:"Unknown Album"}),c=track("c",{artist:"Guest",album_artist:"Artist A",album_id:"other"}),d=track("d",{artist:"Artist B",album_id:"u"});
 assert.deepEqual(artistAlbumCandidates([a,b,c,d],[a],"Artist A").map(t=>t.id),["a","b","c"]);
 assert.ok(playableReleaseTrack(a));assert.ok(!playableReleaseTrack({...a,is_published:false}));assert.ok(!playableReleaseTrack({...a,audio_url:""}));assert.ok(playableReleaseTrack({...a,audio_url:"",_private_audio:true}));
});
test("shared editorial styling clears the fade and artist/track song shelves use Home card classes",async()=>{
 const fs=await import("node:fs/promises");
 const read=p=>fs.readFile(new URL("../"+p,import.meta.url),"utf8");
 const [css,artist,track,album,details]=await Promise.all(["src/pages/release-polish.css","src/pages/PublicRecords.jsx","src/pages/TrackDetail.jsx","src/pages/AlbumDetail.jsx","src/components/SongCatalogInfo.jsx"].map(read));
 assert.ok(css.includes("--public-release-clearance")&&css.includes("padding-block-end:var(--public-release-clearance)")&&css.includes("calc(100% - var(--public-release-fade))"));
 for(const source of [artist,track])assert.ok(source.includes("home-shelf-card snap-start shrink-0")&&source.includes("loadedScope!==scope"));
 assert.ok(album.includes("hasVerifiedAlbumOrder")&&album.includes("resolveCatalogAlbum(visible,key"));
 assert.ok(details.includes("albumReferenceForTrack")&&details.includes("to={albumUrl(reference)}"));
});
