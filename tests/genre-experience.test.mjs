import {test} from "node:test";
import assert from "node:assert/strict";
import {genreInventory,genreTracksFor,genreRanking,isGenrePlayable,summarizeGenre,genreShelfTarget,genreVideoPage,GENRE_VIDEO_PAGE_SIZE} from "../src/lib/genreCatalogue.js";
import {buildGenreMixes} from "../src/lib/genreMixes.js";
const track=(id,extra={})=>({id,genre:"R&B",title:"Song "+id,artist:"Artist "+id,is_published:true,approval_status:"approved",audio_url:"synthetic",cover_art_url:"cover-"+id,play_count:0,published_at:"2026-12-01T00:00:00Z",...extra});
test("normalized genre inventory deduplicates and filters nonpublic songs, preserves original ordering and first artwork",()=>{
 const rows=[track("a",{genre:"R&B",play_count:1}),track("b",{genre:" r&b ",play_count:22}),track("b",{genre:" r&b "}),track("x",{genre:"R&B",is_published:false}),track("y",{approval_status:"pending"}),track("o",{genre:"Other"}),track("u",{genre:"Other"}),track("p",{genre:"Pop"})];
 assert.deepEqual(genreTracksFor(rows,"r&b").map(t=>t.id),["a","b"]);
 assert.deepEqual(genreInventory(rows),[{genre:"Other",count:2,cover:"cover-o"},{genre:"R&B",count:2,cover:"cover-a"},{genre:"Pop",count:1,cover:"cover-p"}]);
});
test("hero artwork and play queue use verified genre rows, avoid duplicate images and unavailable songs",()=>{
 const rows=[track("a",{play_count:9}),track("b",{play_count:8,cover_art_url:"cover-a",audio_url:""}),track("c",{play_count:5,_private_audio:true,audio_url:""}),track("d",{play_count:99,approval_status:"rejected"})];
 assert.equal(isGenrePlayable(rows[1]),false);
 const summary=summarizeGenre(rows);
 assert.equal(summary.count,3);assert.deepEqual(summary.covers,["cover-a","cover-c"]);assert.deepEqual(summary.playable.map(t=>t.id),["a","c"]);assert.deepEqual(genreRanking(rows).map(t=>t.id),["a","b","c"]);
});
test("genre mixes contain only playable tracks of selected genre, vary distinct recordings and exclude hidden release feeds",()=>{
 const rows=Array.from({length:14},(_,i)=>track("s"+i,{play_count:i,published_at:new Date(Date.UTC(2026,11,1+i)).toISOString()}));
 rows.push(track("private",{is_published:false}),track("wrong",{genre:"Pop",play_count:1000}),track("pending",{approval_status:"pending"}),track("silent",{audio_url:""}),track("catalog-only",{hide_from_release_feeds:true,play_count:100,published_at:"2026-12-30T00:00:00Z"}),track("duplicate",{title:"Song s13",artist:"Artist s13",play_count:77}));
 const mixes=buildGenreMixes("R&B",rows,{day:12});
 const sets=mixes.map(m=>m.tracks.map(t=>t.id).sort().join("|"));
 assert.equal(new Set(sets).size,sets.length);assert.ok(mixes.length>3);
 for(const mix of mixes){assert.ok(mix.tracks.length);for(const t of mix.tracks){assert.equal(t.genre,"R&B");assert.ok(isGenrePlayable(t));assert.ok(!["private","wrong","pending","silent"].includes(t.id));}}
 const fresh=mixes.find(m=>m.id==="fresh");if(fresh)assert.ok(!fresh.tracks.some(t=>t.id==="catalog-only"));
});
test("small catalog does not invent empty or identical playlists",()=>{
 const single=buildGenreMixes("R&B",[track("a")]);assert.equal(single.length,1);assert.equal(single[0].id,"essentials");
 assert.equal(buildGenreMixes("R&B",[track("x",{audio_url:""})]).length,0);
 const duplicate=buildGenreMixes("R&B",[track("a",{title:"Same",artist:"Same"}),track("b",{title:"Same",artist:"Same"})]);assert.equal(duplicate.length,1);
});

test("shelf advances past padded first card and reverses to previous snap offset",()=>{
 const positions=[3,339,675,1011,1347],max=1010;
 assert.equal(genreShelfTarget(positions,0,max,1,3),336);
 assert.equal(genreShelfTarget(positions,336,max,1,3),672);
 assert.equal(genreShelfTarget(positions,672,max,-1,3),336);
 assert.equal(genreShelfTarget(positions,336,max,-1,3),0);
 assert.equal(genreShelfTarget(positions,1008,max,1,3),1010);
});
test("video shelf starts with a bounded page and reveals every original item in order",()=>{
 const rows=Array.from({length:287},(_,i)=>({id:i}));
 assert.equal(genreVideoPage(rows).length,GENRE_VIDEO_PAGE_SIZE);
 assert.deepEqual(genreVideoPage(rows,24),rows.slice(0,24));
 assert.deepEqual(genreVideoPage(rows,300),rows);
});

test("approved genre visual design stays count-free and uses original masthead and gradient mix cards",async()=>{
 const fs=await import("node:fs/promises");
 const crate=await fs.readFile(new URL("../src/components/search/VinylCrate.jsx",import.meta.url),"utf8");
 const browse=await fs.readFile(new URL("../src/components/search/GenreBrowse.jsx",import.meta.url),"utf8");
 assert.ok(!crate.includes("g.count")&&!crate.includes("genres.length} genres"));
 assert.ok(browse.includes("<h1>{genre}</h1>")&&browse.includes("<MixArt mix={mix} />")&&!browse.includes("genre-masthead-copy"));
 assert.ok(browse.includes("genreVideoPage(videos,videoLimit)")&&browse.includes("genreShelfTarget(positions,left,max,direction,padding)"));
});

test("genre song shelves use Home's shared TrackCard, width and shelf, never a forced play overlay",async()=>{
 const fs=await import("node:fs/promises");
 const genre=await fs.readFile(new URL("../src/components/search/GenreBrowse.jsx",import.meta.url),"utf8");
 const css=await fs.readFile(new URL("../src/components/search/genreBrowse.css",import.meta.url),"utf8");
 assert.ok(genre.includes('import TrackCard from "@/components/TrackCard"')&&genre.includes('import ScrollShelf from "@/components/ScrollShelf"'));
 assert.ok(genre.includes('className="home-shelf-card snap-start shrink-0"')&&genre.includes('<TrackCard track={t} queue={queue}/>'));
 assert.ok(genre.includes('<SongShelf title="Recently added"')&&genre.includes('<SongShelf title="Emerging songs"'));
 assert.ok(!genre.includes('genre-play-reveal')&&!css.includes('.genre-detail .genre-play-reveal{opacity:1'));
});
