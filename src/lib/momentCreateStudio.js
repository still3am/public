export const MOMENT_PHOTOS=['image/jpeg','image/png','image/webp','image/gif'];
export const MOMENT_MEDIA='image/*,video/mp4,video/quicktime,video/webm';
export const MOMENT_PREVIEW_SECONDS=15;
export const isMomentSoundtrack=track=>Boolean(track?.id&&!track._private_audio&&track.is_published===true&&track.approval_status==='approved'&&(!Number(track.duration_seconds)||Number(track.duration_seconds)>=3));
export function collageCells(count,size=1080,height=1350,gap=8){
 if(!Number.isInteger(count)||count<2||count>6)throw Error('Choose 2–6 photos for your collage.');
 const rows=Math.ceil(count/2);
 return Array.from({length:count},(_,i)=>{
  const y0=Math.round(Math.floor(i/2)*height/rows),y1=Math.round((Math.floor(i/2)+1)*height/rows);
  const single=i===count-1&&count%2===1,w=single?size:(size-gap)/2;
  return {x:single||i%2===0?0:w+gap,y:y0+(i<2?0:gap),w,h:y1-y0-(i<2?0:gap)};
 });
}
export const MOMENT_COLLAGE_LAYOUTS=[
 {id:'grid',label:'Grid'},
 {id:'hero',label:'Spotlight'},
 {id:'stack',label:'Stack'}
];
export function portraitCollageCells(count,layout='grid',width=1080,height=1920,gap=12){
 if(!Number.isInteger(count)||count<2||count>6)throw Error('Choose 2–6 photos for your collage.');
 if(layout==='stack')return Array.from({length:count},(_,i)=>{
  const top=Math.round(i*height/count)+(i?gap:0),bottom=Math.round((i+1)*height/count);
  return {x:0,y:top,w:width,h:bottom-top};
 });
 if(layout==='hero'){
  const split=Math.round(height*.54),offset=split+gap;
  const tail=count===2?[{x:0,y:0,w:width,h:height-offset}]:collageCells(count-1,width,height-offset,gap);
  return [{x:0,y:0,w:width,h:split},...tail.map(cell=>({...cell,y:cell.y+offset}))];
 }
 return collageCells(count,width,height,gap);
}
async function decodePhoto(file){
 const url=URL.createObjectURL(file);
 try{
  const img=new Image();img.src=url;await img.decode();
  if(!img.naturalWidth||!img.naturalHeight)throw Error('A photo could not be read.');
  return img;
 }finally{URL.revokeObjectURL(url);}
}
// Safari can decode many iPhone HEIC photos; convert before uploading so other devices can view them.
export async function prepareMomentPhoto(file){
 try{
  const image=await decodePhoto(file),canvas=document.createElement('canvas');
  const scale=Math.min(1,2048/Math.max(image.naturalWidth,image.naturalHeight));
  canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
  canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
  const context=canvas.getContext('2d',{alpha:false});
  if(!context)throw Error('Conversion unavailable');
  context.drawImage(image,0,0,canvas.width,canvas.height);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.9));
  if(!blob||!blob.size||blob.size>10*1024*1024)throw Error('Conversion unavailable');
  return new File([blob],file.name.replace(/\.[^.]+$/,'')+'.jpg',{type:'image/jpeg'});
 }catch{
  throw Error('This browser couldn’t open that HEIC photo. Choose a JPEG or PNG copy.');
 }
}
export async function makeMomentCollage(files,layout){
 const cells=layout?portraitCollageCells(files.length,layout):collageCells(files.length),canvas=document.createElement('canvas');
 canvas.width=1080;canvas.height=layout?1920:1350;
 const ctx=canvas.getContext('2d',{alpha:false});
 if(!ctx)throw Error('Could not create this collage on your device.');
 ctx.fillStyle='#101010';ctx.fillRect(0,0,canvas.width,canvas.height);
 for(let i=0;i<files.length;i++){
  const img=await decodePhoto(files[i]),cell=cells[i];
  const width=img.naturalWidth,height=img.naturalHeight,
    scale=Math.max(cell.w/width,cell.h/height),sw=cell.w/scale,sh=cell.h/scale;
  ctx.drawImage(img,(width-sw)/2,(height-sh)/2,sw,sh,cell.x,cell.y,cell.w,cell.h);
 }
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.9));
 if(!blob)throw Error('Could not finish your collage. Try different photos.');
 return new File([blob],'moment-collage.jpg',{type:'image/jpeg'});
}

// Move the photo object, not just its URL, so its per-photo soundtrack stays attached.
export function nudgeMomentPhoto(items,index,step){
 const next=index+step;
 if(!Number.isInteger(index)||![1,-1].includes(step)||index<0||index>=items.length||next<0||next>=items.length||items.some(item=>item.type!=='image'))return items;
 const ordered=[...items];
 [ordered[index],ordered[next]]=[ordered[next],ordered[index]];
 return ordered;
}
