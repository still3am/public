import assert from 'node:assert/strict';
import fs from 'node:fs';
import {canUploadMusic} from '../src/lib/creatorAccess.js';
import {hashAudioFile} from '../src/lib/duplicateCheck.js';
let items=[],transfers=0,saves=0,retryKey;
const environment={canUploadMusic,hashAudioFile,useState:value=>[value,next=>items=next],useRef:current=>({current}),useEffect:fn=>fn(),deriveDefaultTitle:name=>name.split('.')[0],extractEmbeddedTitle:async()=>'',extractEmbeddedArtist:async()=>'',extractEmbeddedCover:async()=>null,window:{dispatchEvent(){}},document:{createElement:()=>({duration:90,removeAttribute(){},load(){},set src(v){queueMicrotask(()=>this.onloadedmetadata());}})},base44:{integrations:{Core:{UploadPrivateFile:async()=>({file_uri:'private/'+(++transfers)})}},entities:{Track:{create:async data=>{saves++;assert.ok(!data.is_published);if(saves===1){retryKey=data.upload_request_id;throw Error('Save interrupted');}return {...data,id:String(saves)};}}}}};
const source=fs.readFileSync('src/hooks/useUploadQueue.js','utf8').replace(/^import .*$/gm,'').replaceAll('export ','');
const hook=Function(...Object.keys(environment),source+';return useUploadQueue;')(...Object.values(environment));
const queue=hook({user:{id:'listener',role:'user'}});
const files=['demo.mp3','clip.mp4','bad.exe'].map(name=>new File([name],name));
await assert.rejects(queue.addFiles(files));
await queue.addFiles(files,{rightsConfirmed:true});
assert.equal(transfers,2);assert.equal(saves,2);assert.equal(items.filter(t=>t.status==='error').length,2);
const failed=items.find(t=>t.requestId===retryKey);
await Promise.all([queue.uploadOne(failed),queue.uploadOne(failed)]);
assert.equal(transfers,2);assert.equal(saves,3);assert.equal(items.find(t=>t.id===failed.id).track.upload_request_id,retryKey);
assert.equal(items[1].track.media_type,'video');assert.equal(items[1].track.music_video_file_uri,items[1].track.audio_file_uri);
assert.equal(items[0].track.media_type,'audio');
console.log('PASS batch audio/video, unsupported file, permission, recovery after save failure, stable request ID and repeated taps');

// Dec 25: private-upload limits, account-switch safety, and continuous glass scroll.
{
 const policy=Function(source+';return validateMediaFile')();
 const MB=1024*1024;
 for(const [name,size,type] of [['track.MP3',50*MB,'audio'],['track.wav',50*MB,'audio'],['clip.mp4',100*MB,'video'],['clip.webm',100*MB,'video']])assert.equal(policy({name,size}),type);
 assert.throws(()=>policy({name:'track.mp3',size:50*MB+1}),/50 MB/);
 assert.throws(()=>policy({name:'clip.mp4',size:100*MB+1}),/100 MB/);
 assert.throws(()=>policy({name:'track.mp3',size:0}),/non-empty/);
 assert.throws(()=>policy({name:'track.exe',size:1024}),/Choose/);
 assert.match(source,/await hashAudioFile\(item.file\);if\(!valid\(\)\)return/);
 assert.match(source,/extractEmbeddedArtist\(item.file\).*?\]\);if\(!valid\(\)\)return/);
 assert.match(source,/extractEmbeddedCover\(item.file\).*?;if\(!valid\(\)\)return/);
 assert.match(source,/if\(!result\?\.file_uri\)throw Error/);
 for(const path of ['src/pages/Upload.jsx','src/components/EditTrackModal.jsx']){
  const ui=fs.readFileSync(path,'utf8');assert.match(ui,/50 MB/);assert.match(ui,/100 MB/);
 }
 const glass=fs.readFileSync('src/components/NavigationGlass.jsx','utf8');
 const onscroll=glass.slice(glass.indexOf('const scroll=event=>'),glass.indexOf('const surfaces=new MutationObserver'));
 assert.match(onscroll,/clearTimeout\(rest\);rest=setTimeout\(\(\)=>\{queueScan\(\);wakeRims\(\);\},130\)/);
 assert.doesNotMatch(onscroll,/requestAnimationFrame|setProperty|scrollTop|scrollLeft|Math\.sin/);
 assert.match(glass,/pointerdown:point,pointermove:point,pointerup:lift/);
 const css=fs.readFileSync('src/components/navigation-glass.css','utf8');
 assert.match(css,/backdrop-filter:var\(--pm-lens,blur\(1.1px\) saturate\(104%\)\)/);
 assert.match(css,/prefers-reduced-transparency:reduce/);
 assert.match(css,/--pm-density\) \* var\(--pm-density\) \* var\(--pm-density\) \* var\(--pm-density\)/);
 const lens=fs.readFileSync('src/components/glassLens.js','utf8');
 assert.match(lens,/MAX_MAPS=8/);assert.match(lens,/curve\[high\]-curve\[low\]/);
 assert.match(glass,/scrollSource\?\.scrollTop/);
 // A real map fixture proves the flat center, curved edge, and bounded reuse.
 let generated=0,lastImage;
 const canvasDocument={createElement:()=>({width:0,height:0,getContext(){return {
  createImageData:(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)}),
  putImageData:image=>{lastImage=image;}
 }},toDataURL(){return "fixture-map-"+(++generated)}})};
 const map=Function("document",lens.replace(/^import .*$/gm,"").replaceAll("export ","")+";return lensMap;")(canvasDocument);
 const initial=map(80,40,20),image=lastImage,center=(20*80+40)*4,edge=(20*80)*4;
 assert.deepEqual(Array.from(image.data.slice(center,center+3)),[128,128,128],"clear center is neutral");
 assert.notEqual(image.data[edge],128,"edge bends the background");
 assert.equal(map(80,40,20),initial);assert.equal(generated,1,"repeated dimensions reuse a map");
 for(let i=0;i<8;i++)map(90+i,40,20);
 assert.notEqual(map(80,40,20),initial,"older cached sizes are evicted");
 let refs=[],refCursor=0,previousUser,transfers=0,saves=0,latest=[],resolveHash,hashStarted;
 const enteredHash=new Promise(resolve=>{hashStarted=resolve});
 const hashPromise=new Promise(resolve=>{resolveHash=resolve});
 const api={
  useState:value=>[value,next=>latest=next],
  useRef:current=>refs[refCursor++]??(refs[refCursor-1]={current}),
  useEffect:(fn,[id])=>{if(id!==previousUser){previousUser=id;fn()}},
  canUploadMusic:()=>true,
  hashAudioFile:()=>{hashStarted();return hashPromise},
  deriveDefaultTitle:()=>'Sample',extractEmbeddedTitle:async()=>'',extractEmbeddedArtist:async()=>'',extractEmbeddedCover:async()=>null,
  document:{createElement:()=>({duration:10,removeAttribute(){},load(){},set src(v){queueMicrotask(()=>this.onloadedmetadata?.())}})},
  base44:{integrations:{Core:{UploadPrivateFile:async()=>{transfers++;return {}}}},entities:{Track:{create:async()=>{saves++;return {id:'never'}}}}},
  window:{dispatchEvent(){}}
 };
 const fixtureHook=Function(...Object.keys(api),source+';return useUploadQueue;')(...Object.values(api));
 function render(id){refCursor=0;return fixtureHook({user:{id,role:'user'}})}
 const one=render('owner-A');const stale=one.addFiles([new File(['x'],'old.mp3')],{rightsConfirmed:true});await enteredHash;
 const two=render('owner-B');resolveHash('fixture-hash');await stale;
 assert.equal(transfers,0,'switching accounts during hashing must not upload');assert.equal(saves,0,'switching accounts during hashing must not save');
 await two.addFiles([new File(['x'],'new.mp3')],{rightsConfirmed:true});assert.equal(transfers,1);assert.equal(saves,0,'a missing private file URI must not create a Track');assert.match(latest[0].error,/did not upload/);
 console.log('PASS audio/video boundaries, asynchronous account isolation, missing file URI and continuous Glass scroll');
}
