import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {portraitCollageCells,nudgeMomentPhoto} from '../src/lib/momentCreateStudio.js';
import {momentDraftReady} from '../src/lib/momentFormats.js';
const base={style:'lyrics',track:{id:'song'},rights:true,synced:true};
assert.equal(momentDraftReady({...base,excerpt:''}),true,'timed lyric clip is valid without a custom excerpt');
assert.equal(momentDraftReady({...base,excerpt:'a\nb\nc\nd\ne'}),false,'invalid custom excerpt cannot bypass the limit using timed lyrics');
assert.equal(momentDraftReady({...base,excerpt:'a\nb'}),true);
assert.equal(momentDraftReady({...base,style:'media',files:0}),false);
assert.equal(momentDraftReady({...base,style:'media',files:1}),true);
for(const layout of ['grid','hero','stack'])for(let n=2;n<=6;n++){
 const cells=portraitCollageCells(n,layout);
 assert.equal(cells.length,n);
 for(const box of cells)assert.ok(box.w>0&&box.h>0&&box.x>=0&&box.y>=0&&box.x+box.w<=1080&&box.y+box.h<=1920);
}
const photos=[{type:'image',id:'first',track:{id:'a'}},{type:'image',id:'second',track:{id:'b'}}];
assert.deepEqual(nudgeMomentPhoto(photos,0,1).map(x=>x.track.id),['b','a'],'reordering carries per-photo soundtrack');
assert.equal(nudgeMomentPhoto(photos,0,-1),photos);
const composer=readFileSync(new URL('../src/components/moments/MomentComposer.jsx',import.meta.url),'utf8');
for(const phrase of ['Add photos or a video','Create a collage','Move photo','Quick captions','active={preview && panel !==','setManualLyricOpen(true)','moment-review-edit-sound'])assert.ok(composer.includes(phrase),phrase);
console.log('Moments all-format editor regression checks passed');
