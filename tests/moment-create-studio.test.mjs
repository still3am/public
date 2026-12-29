import assert from 'node:assert/strict';
import fs from 'node:fs';
import {collageCells,makeMomentCollage,prepareMomentPhoto,portraitCollageCells,isMomentSoundtrack,nudgeMomentPhoto,MOMENT_PREVIEW_SECONDS} from '../src/lib/momentCreateStudio.js';
const approved={id:'approved',is_published:true,approval_status:'approved',duration_seconds:30};
assert.equal(isMomentSoundtrack(approved),true);
for(const patch of [{is_published:false},{approval_status:'pending'},{_private_audio:true},{duration_seconds:2},{id:''}])assert.equal(isMomentSoundtrack({...approved,...patch}),false);
assert.equal(MOMENT_PREVIEW_SECONDS,15);
for(let n=2;n<=6;n++){
 const cells=collageCells(n);
 assert.equal(cells.length,n);
 for(const {x,y,w,h} of cells)assert.ok(x>=0&&y>=0&&w>0&&h>0&&x+w<=1080&&y+h<=1350);
 for(let i=0;i<cells.length;i++)for(let j=i+1;j<cells.length;j++){
  const a=cells[i],b=cells[j];assert.ok(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y);
 }
 assert.equal(cells.at(-1).y+cells.at(-1).h,1350);
}
for(const layout of ['grid','hero','stack'])for(let n=2;n<=6;n++){
 const cells=portraitCollageCells(n,layout);
 assert.equal(cells.length,n);
 assert.equal(cells[0].y,0);
 assert.equal(cells.at(-1).y+cells.at(-1).h,1920);
 for(let i=0;i<n;i++){
  const a=cells[i];assert.ok(a.w>0&&a.h>0&&a.x+a.w<=1080&&a.y+a.h<=1920);
  for(let j=i+1;j<n;j++){
   const b=cells[j];assert.ok(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y);
  }
 }
 if(layout==='hero')assert.equal(cells[0].w,1080);
 if(layout==='stack')assert.ok(cells.every(cell=>cell.w===1080));
}
assert.throws(()=>collageCells(1));
assert.throws(()=>collageCells(7));
const composer=fs.readFileSync('src/components/moments/MomentComposer.jsx','utf8');
const picker=fs.readFileSync('src/components/profile/TrackPickerSheet.jsx','utf8');
assert.match(composer,/onClick=\{\(\)\s*=>\s*collageInput\.current\?\.click\(\)\}/);
assert.match(composer,/capture="environment"/);
assert.match(composer,/temporary\s*\?\s*'UploadPrivateFile'\s*:\s*'UploadFile'/);
assert.match(picker,/mode:"clip",clip_start:0,clip_length:MOMENT_PREVIEW_SECONDS/);
assert.match(picker,/onClick=\{\(\)=>select\(audition\)\}/);
// Run the collage compositor with synthetic inputs; no device media is read.
const calls=[];
globalThis.document={createElement:()=>({
 getContext:()=>({fillRect(){},drawImage:(_image,...coords)=>calls.push(coords)}),
 toBlob: callback=>callback(new Blob(['synthetic collage'],{type:'image/jpeg'}))
})};
globalThis.Image=class {naturalWidth=400;naturalHeight=800;decode(){return Promise.resolve();}};
const photos=Array.from({length:3},(_,i)=>new File(['fixture'],'photo-'+i+'.jpg',{type:'image/jpeg'}));
const mosaic=await makeMomentCollage(photos);
assert.equal(mosaic.type,'image/jpeg');assert.equal(mosaic.name,'moment-collage.jpg');assert.equal(calls.length,3);
assert.deepEqual(calls.at(-1).slice(-4),[0,683,1080,667]);
calls.length=0;
const portrait=await makeMomentCollage(photos,'hero');
assert.equal(portrait.type,'image/jpeg');
assert.equal(calls[0].at(-2),1080,'spotlight places the first photo across the full width');
assert.equal(calls.at(-1).at(-3)+calls.at(-1).at(-1),1920,'portrait composition fills its vertical canvas');
const heic=new File(['synthetic HEIC fixture'],'phone-photo.heic',{type:'image/heic'});
const converted=await prepareMomentPhoto(heic);
assert.equal(converted.name,'phone-photo.jpg');
assert.equal(converted.type,'image/jpeg');
assert.deepEqual(calls.at(-1),[0,0,400,800]);
globalThis.Image=class { decode(){return Promise.reject(Error('No decoder'));} };
await assert.rejects(()=>prepareMomentPhoto(heic),/Choose a JPEG or PNG copy/);
delete globalThis.document;delete globalThis.Image;
console.log('PASS collage layout, eligible music, camera and collage entry points, preview limit, and 24-hour upload routing');

const first={type:'image',url:'first',track:{id:'first-song'}},second={type:'image',url:'second'};
const photosInOrder=[first,second];
assert.deepEqual(nudgeMomentPhoto(photosInOrder,0,1),[second,first]);
assert.equal(nudgeMomentPhoto(photosInOrder,1,-1)[1],first);
assert.equal(nudgeMomentPhoto(photosInOrder,0,-1),photosInOrder);
assert.equal(nudgeMomentPhoto(photosInOrder,5,1),photosInOrder);
assert.equal(nudgeMomentPhoto(photosInOrder,0,2),photosInOrder);
const projectCss=fs.readFileSync('src/components/moments/moment-format.css','utf8');
assert.ok(projectCss.includes('.moment-media[data-feed-frame]>:is(img,video)'));
assert.ok(projectCss.includes('.moment-media[data-feed-frame].is-wide-photo>img { position:relative; object-fit:contain }')||projectCss.includes('.moment-media[data-feed-frame].is-wide-photo>img{position:relative;object-fit:contain}'));
console.log('PASS photo reorder bounds and shared posted framing');
