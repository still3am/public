import assert from 'node:assert/strict';
const stored=new Map([['public:lrclib:v1:synthetic-private-query','{}'],['unrelated:keep','preferences']]);
const handlers=new Map();
globalThis.window={addEventListener:(k,fn)=>{const list=handlers.get(k)||[];list.push(fn);handlers.set(k,list);},dispatchEvent(){}};
globalThis.localStorage={get length(){return stored.size},key:i=>[...stored.keys()][i],getItem:k=>stored.get(k)||null,setItem:(k,v)=>stored.set(k,v),removeItem:k=>stored.delete(k)};
const {resolvePublicLyricTrack,savedPrivateLyrics}=await import('../src/lib/lyricsLookupScope.js');
const {findLyricsCatalog,searchLyricsCatalog,searchLyricsOptions,chooseLyricsCatalogMatch}=await import('../src/lib/lyricsCatalog.js');
const {loadMelodyLyrics,melodyLyricsContext}=await import('../src/lib/melodyLyrics.js');
const publicSong={id:'test-song',title:'Synthetic Song',artist:'Synthetic artist',duration_seconds:20,is_published:true,approval_status:'approved'};
const saved={...publicSong,is_published:false,lyrics_text:'My synthetic private words'};
let reads=0,fetches=0;
globalThis.fetch=async()=>{fetches++;return {ok:true,status:200,json:async()=>[{id:1,trackName:publicSong.title,artistName:publicSong.artist,duration:20,plainLyrics:'Synthetic line one\nSynthetic line two',syncedLyrics:'[00:01]Synthetic line one\n[00:04]Synthetic line two'}]};};
const read=async id=>{reads++;return {items:[{...publicSong,id}]};};
assert.equal(await resolvePublicLyricTrack(publicSong,read),publicSong);assert.equal(reads,0);
const compact={id:publicSong.id,title:publicSong.title,artist:publicSong.artist,duration_seconds:20};
assert.deepEqual(await resolvePublicLyricTrack(compact,read),{...compact,is_published:true,approval_status:'approved'});assert.equal(reads,1);
for(const row of [{...publicSong,id:'other'},{...publicSong,title:'Different title'},{...publicSong,artist:'Other artist'},{...publicSong,is_published:false},{...publicSong,approval_status:'pending'}]){
 assert.equal(await resolvePublicLyricTrack(compact,async()=>[row]),null);
}
for(const track of [saved,{...saved,is_published:true,approval_status:'pending'},{...saved,is_published:true,approval_status:'rejected'},{...saved,id:''},{...saved,title:''}]){
 const before=reads;assert.equal(await resolvePublicLyricTrack(track,read),null);
 assert.equal(reads,before);assert.deepEqual(await searchLyricsCatalog(track),[]);
 assert.deepEqual(await searchLyricsOptions(track),[]);
 assert.equal((await findLyricsCatalog(track)).text,'My synthetic private words');
 assert.throws(()=>chooseLyricsCatalogMatch(track,{id:2,plainLyrics:'Example'}),/public song/);
}
assert.equal(await findLyricsCatalog({...saved,lyrics_text:''}),null);
assert.equal(savedPrivateLyrics({...saved,lyrics_text:'x'.repeat(100001)}),null);
assert.equal((await loadMelodyLyrics(saved,1,20)).status,'unavailable');
assert.equal(melodyLyricsContext(saved,savedPrivateLyrics(saved),1).text,undefined);
assert.equal(fetches,0);assert.equal(stored.has('public:lrclib:v1:synthetic-private-query'),false);assert.equal(stored.get('unrelated:keep'),'preferences');
const result=await findLyricsCatalog(publicSong);assert.equal(result.source,'LRCLIB');assert.equal(result.record.lines.length,2);assert.equal(fetches,1);
// A previously cached public title cannot give an unpublished DTO provider text.
assert.equal((await findLyricsCatalog(saved)).source,'PUBLIC saved lyrics');
assert.equal(fetches,1);
const pending=findLyricsCatalog(publicSong);for(const fn of handlers.get('account:cleared'))fn();await assert.rejects(pending,{name:'AbortError'});
assert.equal(stored.get('unrelated:keep'),'preferences');
console.log('PASS private/unknown scope, compact public confirmation, local-only text, provider cache isolation, MELODY redaction, cancellation, public synced lookup');
