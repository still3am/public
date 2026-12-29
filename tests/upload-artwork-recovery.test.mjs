import assert from 'node:assert/strict';
import fs from 'node:fs';
const source=fs.readFileSync('src/hooks/useUploadQueue.js','utf8').replace(/^import .*$/gm,'').replaceAll('export ','');
function fixture({failCover=true,failSave=false,failAudio=false}={}){
 let items=[],attempts=[],saves=0;
 const api={canUploadMusic:()=>true,hashAudioFile:async()=> 'fixture-hash',
  useState:value=>[value,next=>items=next],useRef:current=>({current}),useEffect:fn=>fn(),
  deriveDefaultTitle:()=> 'Example',extractEmbeddedTitle:async()=>'',extractEmbeddedArtist:async()=>'',extractEmbeddedCover:async()=>new Blob(['synthetic art'],{type:'image/jpeg'}),
  window:{dispatchEvent(){}},document:{createElement:()=>({duration:90,removeAttribute(){},load(){},set src(v){queueMicrotask(()=>this.onloadedmetadata());}})},
  base44:{integrations:{Core:{UploadPrivateFile:async({file})=>{attempts.push(file.name);if(file.name==='artwork.jpg'&&failCover)throw Error('Optional artwork upload refused');if(file.name!=='artwork.jpg'&&failAudio)throw Object.assign(Error('Integration credits limit reached'),{status:402});return {file_uri:'private/fixture-'+file.name};}}},
   entities:{Track:{create:async data=>{saves++;assert.equal(data.is_published,undefined);assert.equal(data.rights_confirmed,true);assert.ok(data.audio_file_uri);if(failSave&&saves===1)throw Object.assign(Error('Temporary save failure'),{status:503});return {...data,id:'synthetic-track'};}}}}
 };
 const hook=Function(...Object.keys(api),source+';return useUploadQueue;')(...Object.values(api));
 return {queue:hook({user:{id:'fixture-owner'}}),state:()=>({items,attempts,saves})};
}
const file=new File(['synthetic bytes'],'song.mp3');
{
 const f=fixture();await f.queue.addFiles([file],{rightsConfirmed:true});
 const s=f.state();assert.equal(s.items[0].status,'done');assert.equal(s.items[0].coverUnavailable,true);assert.match(s.items[0].feedback,/artwork not imported/);assert.equal(s.items[0].track.cover_file_uri,undefined);assert.deepEqual(s.attempts,['song.mp3','artwork.jpg']);assert.equal(s.saves,1);
}
{
 const f=fixture({failSave:true});await f.queue.addFiles([file],{rightsConfirmed:true});const first=f.state().items[0];assert.equal(first.status,'error');assert.equal(first.retryable,true);await f.queue.retry(first.id);const s=f.state();assert.deepEqual(s.attempts,['song.mp3','artwork.jpg']);assert.equal(s.saves,2);assert.equal(s.items[0].status,'done');
}
{
 const f=fixture({failAudio:true});await f.queue.addFiles([file],{rightsConfirmed:true});const item=f.state().items[0];assert.equal(item.retryable,false);await f.queue.retry(item.id);assert.equal(f.state().attempts.length,1);assert.equal(f.state().saves,0);
}
{
 const f=fixture();await f.queue.addFiles([new File(['x'],'bad.exe')],{rightsConfirmed:true});const item=f.state().items[0];assert.equal(item.retryable,false);await f.queue.retry(item.id);assert.equal(f.state().attempts.length,0);
}
console.log('PASS private audio survives optional artwork failure, recovery reuses audio, provider quota and invalid-file errors pause retries');
