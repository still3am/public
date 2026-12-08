import assert from 'node:assert/strict';
import { melodyLyricsContext, wantsMelodyLyrics, loadMelodyLyrics } from '../src/lib/melodyLyrics.js';
import { chooseLyricsCatalogMatch, clearLyricsCatalogMatch } from '../src/lib/lyricsCatalog.js';
const track = {id:'melody-test',title:'Example',artist:'Example Artist',duration_seconds:20};
assert.equal(wantsMelodyLyrics('What does this line mean?'),true);
assert.equal(wantsMelodyLyrics('What is this song about?'),true);
assert.equal(wantsMelodyLyrics('Explain the chorus'),true);
assert.equal(wantsMelodyLyrics('Where do I find lyrics?'),false);
assert.equal(wantsMelodyLyrics('How do I open lyrics?'),false);
assert.equal(wantsMelodyLyrics('Play something I like'),false);
assert.equal(wantsMelodyLyrics('Tell me more', [{user:'Explain the chorus'}]),true);
const result = {available:true,text:'First line\nSecond line',source:'LRCLIB',record:{lines:[
 {text:'First line',start_time_ms:1000,end_time_ms:5000},
 {text:'Second line',start_time_ms:5000,end_time_ms:10000}]}};
assert.equal(melodyLyricsContext(track,result,6).currentLine,'Second line');
assert.equal(melodyLyricsContext(track,result,null).currentLine,null);
assert.equal(melodyLyricsContext(track,result,0).currentLine,null);
assert.equal(melodyLyricsContext(track,{...result,record:null},6).currentLine,null);
assert.equal(melodyLyricsContext(track,null,6).status,'unavailable');
assert.equal(melodyLyricsContext(track,{instrumental:true},6).status,'instrumental');
assert.equal(melodyLyricsContext(track,{...result,text:'a'.repeat(9000)},6).text.length,8000);
chooseLyricsCatalogMatch(track,{id:987,plainLyrics:result.text,syncedLyrics:'[00:01.00]First line\n[00:05.00]Second line',duration:20});
const context=await loadMelodyLyrics(track,6,20);
assert.equal(context.trackId,track.id);
assert.equal(context.currentLine,'Second line');
assert.equal(context.status,'available');
clearLyricsCatalogMatch(track);
console.log('MELODY lyrics routing, playback context, and shared lookup passed');
