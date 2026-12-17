export const MOMENT_PHOTOS=['image/jpeg','image/png','image/webp','image/gif'];
export const MOMENT_MEDIA=[...MOMENT_PHOTOS,'video/mp4','video/quicktime','video/webm'].join(',');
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
async function decodePhoto(file){
 const url=URL.createObjectURL(file);
 try{
  const img=new Image();img.src=url;await img.decode();
  if(!img.naturalWidth||!img.naturalHeight)throw Error('A photo could not be read.');
  return img;
 }finally{URL.revokeObjectURL(url);}
}
export async function makeMomentCollage(files){
 const cells=collageCells(files.length),canvas=document.createElement('canvas');
 canvas.width=1080;canvas.height=1350;
 const ctx=canvas.getContext('2d',{alpha:false});
 if(!ctx)throw Error('Could not create this collage on your device.');
 ctx.fillStyle='#101010';ctx.fillRect(0,0,1080,1350);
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
