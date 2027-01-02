import test from 'node:test';
import assert from 'node:assert/strict';
import {createArtistPageSession} from '../src/lib/artistPageSession.js';
const deferred=()=>{let resolve,reject;const promise=new Promise((r,j)=>{resolve=r;reject=j;});return {promise,resolve,reject};};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const artist={id:'record',name:'Artist'};
const tracks=[{id:'one'},{id:'two'}];
test('catalog invalidation clears old songs immediately and ignores earlier response',async()=>{
 const old=deferred(),fresh=deferred();let calls=0;let view;const s=createArtistPageSession({fetchArtist:async()=>artist,fetchTracks:()=>++calls===1?old.promise:fresh.promise,notify:v=>view=v});
 const first=s.load();await tick();assert.equal(view.artist.name,'Artist');assert.equal(view.tracksReady,false);
 const second=s.invalidate();assert.equal(view.artist,null);assert.deepEqual(view.tracks,[]);
 await tick();old.resolve(tracks);await first;assert.deepEqual(view.tracks,[]);
 fresh.resolve([{id:'three'}]);assert.equal(await second,true);assert.deepEqual(view.tracks,[{id:'three'}]);
});
test('takedown during pending read cannot reappear; confirmed rows can be removed',async()=>{
 const pending=deferred();let view;const s=createArtistPageSession({fetchArtist:()=>artist,fetchTracks:()=>pending.promise,notify:v=>view=v});
 const first=s.load();await tick();s.remove('one');pending.resolve(tracks);await first;
 assert.deepEqual(view.tracks,[{id:'two'}]);s.remove('two');assert.deepEqual(view.tracks,[]);assert.equal(view.tracksReady,true);
});
test('failed first track read preserves artist but does not claim empty catalogue; foreground reconnect coalesces',async()=>{
 let count=0,available=false,view;const s=createArtistPageSession({fetchArtist:()=>artist,fetchTracks:()=>{if(++count===1)throw Error('offline');return tracks;},notify:v=>view=v,isAvailable:()=>available});
 assert.equal(await s.load(),false);assert.equal(view.artist.name,'Artist');assert.equal(view.tracksReady,false);assert.equal(view.error,true);
 assert.equal(await s.reconnect(),false);assert.equal(count,1);
 available=true;const p=s.reconnect();assert.equal(await s.reconnect(),false);assert.equal(await p,true);assert.equal(count,2);assert.equal(view.tracksReady,true);
});
test('same-scope failed refresh preserves last verified list',async()=>{
 let count=0,view;const s=createArtistPageSession({fetchArtist:()=>artist,fetchTracks:()=>{if(++count>1)throw Error('offline');return tracks;},notify:v=>view=v});
 await s.load();assert.equal(await s.load(true),false);assert.deepEqual(view.tracks,tracks);assert.equal(view.tracksReady,true);assert.equal(view.error,true);
});
test('account switch and account clear suppress outstanding updates and future requests',async()=>{
 let current=true,view,calls=0;const pending=deferred();const s=createArtistPageSession({fetchArtist:()=>{calls++;return artist;},fetchTracks:()=>pending.promise,notify:v=>view=v,isCurrent:()=>current});
 const request=s.load();await tick();const before=view;current=false;pending.resolve(tracks);assert.equal(await request,false);assert.equal(view,before);
 assert.equal(await s.load(),false);assert.equal(calls,1);
 let actual;const n=createArtistPageSession({fetchArtist:()=>artist,fetchTracks:()=>tracks,notify:v=>actual=v});await n.load();n.clear();assert.equal(actual.artist,null);assert.deepEqual(actual.tracks,[]);assert.equal(await n.load(),false);
});
test('editor local patches survive until current fetch completes; pagination guard stops on dispose',async()=>{
 let active,view;const pending=deferred();const s=createArtistPageSession({fetchArtist:()=>artist,fetchTracks:(_name,guard)=>{active=guard;return pending.promise;},notify:v=>view=v});
 const request=s.load();await tick();s.patchArtist(a=>({...a,aliases:['alias']}));assert.deepEqual(view.artist.aliases,['alias']);assert.equal(active(),true);
 pending.resolve(tracks);await request;assert.deepEqual(view.artist.aliases,['alias']);s.dispose();assert.equal(active(),false);assert.equal(await s.load(),false);
});
test('a renamed artist never inherits old track list after a failed refresh',async()=>{
 let name='Artist',view;const s=createArtistPageSession({fetchArtist:()=>({...artist,name}),fetchTracks:n=>{if(n==='New')throw Error('offline');return tracks;},notify:v=>view=v});
 await s.load();name='New';await s.load(true);assert.equal(view.artist.name,'New');assert.deepEqual(view.tracks,[]);assert.equal(view.tracksReady,false);
});
test('permission denial clears prior rows and will not retry on reconnect',async()=>{
 let count=0,view;const s=createArtistPageSession({fetchArtist:()=>artist,fetchTracks:()=>{if(++count>1)throw Object.assign(Error('denied'),{status:403});return tracks;},notify:v=>view=v});
 await s.load();await s.load(true);assert.equal(view.artist,null);assert.deepEqual(view.tracks,[]);assert.equal(view.error,true);
 assert.equal(await s.reconnect(),false);assert.equal(count,2);
});
