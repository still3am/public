import assert from 'node:assert/strict';
import {lyricLinesInClip} from '../src/lib/momentLyricClip.js';
import {MOMENT_SYNCED_LYRIC_MARK,momentDraftPost,momentDraftReady} from '../src/lib/momentFormats.js';

const timed=Array.from({length:9},(_,i)=>({text:'Line '+(i+1),start_time_ms:60000+i*3000}));
// A 30 second clip from 1:00 holds every timed line inside it, not four.
assert.equal(lyricLinesInClip(timed,60,30).length,9,'all timed lines in the clip are kept');
assert.equal(lyricLinesInClip(timed,60,10).length,4,'only lines inside a shorter clip are kept');
// A nonzero start offset is respected; lines before it never appear.
assert.deepEqual(lyricLinesInClip(timed,69,15).map(line=>line.text),['Line 4','Line 5','Line 6','Line 7','Line 8']);
// Plain lyrics without source timestamps are never treated as timed.
assert.deepEqual(lyricLinesInClip([{text:'No timing'}],0,30),[]);
assert.deepEqual(lyricLinesInClip(null,0,30),[]);

const track={id:'song'};
assert.equal(momentDraftReady({style:'card',track,rights:true,files:0,excerpt:''}),true);
assert.equal(momentDraftReady({style:'card',track:null,rights:true,files:0,excerpt:''}),false);
assert.equal(momentDraftReady({style:'lyrics',track,rights:true,files:0,excerpt:'',synced:true}),true,'synced lyrics need no stored excerpt');
assert.equal(momentDraftReady({style:'lyrics',track,rights:true,files:0,excerpt:'',synced:false}),false);
assert.equal(momentDraftReady({style:'lyrics',track,rights:true,files:0,excerpt:'a\nb\nc\nd\ne',synced:false}),false,'manual excerpts keep the four line safeguard');
assert.equal(MOMENT_SYNCED_LYRIC_MARK,'♪');

const card=momentDraftPost({id:'draft',style:'card',media:[{url:'photo'}],track,start:12,duration:15});
assert.equal(card.moment_style,'card');
assert.deepEqual(card.media,[],'a card Moment never carries photo uploads');
assert.equal(card.clip_start,12);
const lyrics=momentDraftPost({id:'draft',style:'lyrics',track,excerpt:'',start:28,duration:7});
assert.equal(lyrics.lyric_excerpt,'','no provider lyric text is persisted for synced lyrics');
assert.equal(lyrics.clip_duration,7);
console.log('PASS timed lyric clip windows, synced readiness and the normalized draft model');