export async function prepareImageUpload(file) {
  // Preserve animated GIF/WebP and video; compress only static JPEG/PNG.
  if (!file || !['image/jpeg','image/png'].includes(file.type) || file.size < 768*1024 || typeof createImageBitmap!=='function' || typeof document==='undefined') return file;
  let bitmap;
  try {
    bitmap=await createImageBitmap(file);
    const scale=Math.min(1,4096/Math.max(bitmap.width,bitmap.height));
    const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    const ctx=canvas.getContext('2d');if(!ctx)return file;
    ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.94));
    if(!blob?.size||blob.size>=file.size*.9)return file;
    return new File([blob],file.name.replace(/\.[^.]+$/,'')+(blob.type==='image/webp'?'.webp':'.png'),{type:blob.type,lastModified:file.lastModified});
  }catch{return file;}finally{bitmap?.close?.();}
}
