import assert from 'node:assert/strict';
import fs from 'node:fs';
import {lyricLinesInClip} from '../src/lib/momentLyricClip.js';
import {MOMENT_SYNCED_LYRIC_MARK,momentDraftPost,momentDraftReady} from '../src/lib/momentFormats.js';
import {momentDraftClipPosition} from '../src/lib/momentClipTiming.js';

// Every approved timed line inside one selected clip is kept: no four line cap.
const timed=Array.from({length:9},(_,i)=>({text:'Line '+(i+1),start_time_ms:60000+i*3000}));
assert.equal(lyricLinesInClip(timed,60,30).length,9,'all timed lines in the clip are kept');
assert.equal(lyricLinesInClip(timed,60,10).length,4,'only lines inside a shorter clip are kept');
// A nonzero trim offset is respected; lines before it and at the clip end never appear.
assert.deepEqual(lyricLinesInClip(timed,69,15).map(line=>line.text),['Line 4','Line 5','Line 6','Line 7','Line 8']);
// Plain lyrics without source timestamps are never treated as timed.
assert.deepEqual(lyricLinesInClip([{text:'No timing'}],0,30),[]);
assert.deepEqual(lyricLinesInClip(null,0,30),[]);

// Seeking inside a nonzero trim keeps the playhead; outside it returns to the trim.
assert.equal(momentDraftClipPosition({start:42,length:15,position:47,startChanged:false}),47,'a seek inside the trimmed window is preserved');
assert.equal(momentDraftClipPosition({start:42,length:15,position:9,startChanged:false}),42,'a seek outside the trim returns to the start');
assert.equal(momentDraftClipPosition({start:42,length:15,position:42,startChanged:true}),42,'changing the trim moves to the new start');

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
assert.equal(card.lyric_excerpt,'','a card Moment stores no lyric text');
assert.equal(card.clip_start,12);
const lyrics=momentDraftPost({id:'draft',style:'lyrics',track,excerpt:'',start:28,duration:7});
assert.equal(lyrics.lyric_excerpt,'','the draft preview never carries provider lyric text');
assert.equal(lyrics.clip_duration,7);

// Legacy posts keep their stored excerpt and are never treated as synced.
const legacy=momentDraftPost({id:'legacy',style:'lyrics',track,excerpt:'line one\nline two',start:40,duration:20});
assert.equal(legacy.moment_style,'lyrics');
assert.equal(legacy.lyric_excerpt,'line one\nline two');
assert.notEqual(legacy.lyric_excerpt,MOMENT_SYNCED_LYRIC_MARK,'legacy excerpts stay static');
const legacyMedia=momentDraftPost({id:'legacy-media',style:'media',media:[{url:'photo'}],track});
assert.equal(legacyMedia.moment_style,'media');
assert.equal(legacyMedia.media.length,1);

// Publishing stores the marker instead of provider text.
const read=path=>fs.readFileSync(path,'utf8');
const composer=read('src/components/moments/MomentComposer.jsx');
assert.match(composer,/lyric_excerpt:\s*style\s*===\s*'lyrics'\s*\?\s*\(?excerpt\.trim\(\)\s*\?\s*excerpt\s*:\s*MOMENT_SYNCED_LYRIC_MARK\)?\s*:\s*''/,'synced lyrics publish the marker only');

// One presentation chain: Share and Preview render the shared draft canvas,
// which renders the same media and format art the feed uses.
assert.equal((composer.match(/<MomentDraftCanvas/g)||[]).length,1,'Share and Preview share one canvas component');
assert.match(composer,/fullscreen=\{stage\s*===\s*'preview'\}/,'Preview is the same canvas in fullscreen');
const canvas=read('src/components/moments/MomentDraftCanvas.jsx');
assert.match(canvas,/<MomentMedia[^>]*post=\{draft\}[^>]*draftPreview/,'the canvas renders the feed media component');
const media=read('src/components/moments/MomentMedia.jsx');
assert.match(media,/<MomentFormatArt post=\{post\}/,'the feed renders the shared format art');
const art=read('src/components/moments/MomentFormatArt.jsx');
assert.match(art,/<MomentLyrics/,'the shared format art renders synced lyrics');
assert.match(art,/const synced=lyrics&&\(!raw\|\|raw===MOMENT_SYNCED_LYRIC_MARK\)/,'only the marker (or a new empty draft) switches a post to synced lyrics');
const picker=read('src/components/LyricSharePicker.jsx');
assert.match(picker,/const lineCap=timed\?\.length\?maxLines:Math\.min\(maxLines,4\)/,'plain lyric excerpts stay capped at four lines');
console.log('PASS timed lyric windows, nonzero trim seeking, legacy posts and the shared renderer');