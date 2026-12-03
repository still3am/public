export function recapCardLines(mix){return {title:mix.title,artist:mix.recap.artist||"Your next favorite awaits",stats:[mix.recap.plays.toLocaleString()+" plays",mix.recap.unique.toLocaleString()+" songs",Math.floor(mix.recap.seconds/60).toLocaleString()+" minutes"],songs:mix.tracks.slice(0,5).map((track,i)=>({rank:String(i+1).padStart(2,"0"),title:track.title||"Untitled",artist:track.artist||track.uploader_name||""}))};}
export async function renderRecapCard(mix){
 const canvas=document.createElement("canvas");canvas.width=1080;canvas.height=1350;const ctx=canvas.getContext("2d");if(!ctx)throw Error("Image creation is unavailable on this device.");
 const data=recapCardLines(mix),gradient=ctx.createLinearGradient(0,0,1080,1350);mix.palette.forEach((color,i)=>gradient.addColorStop(i/(mix.palette.length-1),color));ctx.fillStyle=gradient;ctx.fillRect(0,0,1080,1350);
 ctx.fillStyle="rgba(0,0,0,.35)";ctx.fillRect(0,0,1080,1350);ctx.textBaseline="top";
 const fit=(text,size,width)=>{ctx.font="700 "+size+"px system-ui, sans-serif";while(ctx.measureText(text).width>width&&size>24){size-=2;ctx.font="700 "+size+"px system-ui, sans-serif";}return size;};
 const text=(value,x,y,size=32,weight=500,color="#fff",width=912)=>{ctx.fillStyle=color;ctx.font=weight+" "+size+"px system-ui, sans-serif";let line=String(value);while(ctx.measureText(line).width>width&&line.length>1)line=line.slice(0,-2);if(line!==String(value))line+="…";ctx.fillText(line,x,y);};
 text("public.",72,64,72,800);text("YOUR MUSIC, REMEMBERED",76,165,24,700);
 const titleSize=fit(data.title,66,920);text(data.title,72,242,titleSize,800);
 text("TOP ARTIST",76,365,22,700,"rgba(255,255,255,.7)");text(data.artist,72,407,48,800);
 ctx.fillStyle="rgba(0,0,0,.23)";ctx.fillRect(72,510,936,110);data.stats.forEach((value,i)=>text(value,96+i*304,550,27,700,"#fff",280));
 text("YOUR TOP SONGS",76,674,23,700,"rgba(255,255,255,.7)");
 if(!data.songs.length)text("Every soundtrack starts with a song.",76,750,32,600);
 data.songs.forEach((song,i)=>{const y=735+i*94;text(song.rank,76,y+5,28,700,"rgba(255,255,255,.6)",64);text(song.title,152,y,35,700,"#fff",850);text(song.artist,152,y+45,23,500,"rgba(255,255,255,.75)",850);});
 text("Listen. Discover. Make it PUBLIC.",76,1265,25,600,"rgba(255,255,255,.85)");
 return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error("Your recap image could not be created.")),"image/png"));
}

export async function renderAnnualRecapCard(palette, {year, label, item, albums, months=[], highlights=[], metric}) {
 const canvas=document.createElement('canvas');
 canvas.width=1080;
 canvas.height=1920;
 const ctx=canvas.getContext('2d');
 if(!ctx)throw Error('Image creation is unavailable on this device.');
 const colors=palette.length>1?palette:[palette[0]||'#202024','#111114'];
 ctx.fillStyle='#100e16';
 ctx.fillRect(0,0,1080,1920);
 const flow=ctx.createLinearGradient(72,1600,1010,240);
 colors.forEach((color,i)=>flow.addColorStop(i/(colors.length-1),color));
 ctx.fillStyle=flow;
 ctx.fillRect(64,250,952,1470);
 const shade=ctx.createLinearGradient(0,0,0,1920);
 shade.addColorStop(0,'#120e24a3');
 shade.addColorStop(.4,'#120e247a');
 shade.addColorStop(1,'#100e16ed');
 ctx.fillStyle=shade;
 ctx.fillRect(64,250,952,1470);
 ctx.strokeStyle='#ffffff46';
 ctx.strokeRect(64,250,952,1470);
 const write=(value,x,y,size,weight=700,max=912)=>{
  ctx.fillStyle='#fff';
  ctx.font=weight+' '+size+'px system-ui, sans-serif';
  ctx.fillText(value,x,y,max);
 };
 async function artwork(url,x,y,size) {
  if(!url)return;
  const image=new Image();
  image.crossOrigin='anonymous';
  image.src=url;
  try{await image.decode();}catch{return;}
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x,y,size,size,24);
  ctx.clip();
  const crop=Math.min(image.naturalWidth,image.naturalHeight);
  ctx.drawImage(image,(image.naturalWidth-crop)/2,(image.naturalHeight-crop)/2,crop,crop,x,y,size,size);
  ctx.restore();
 }
 write('public.',80,172,68,850);
 write('RECAP '+year,708,165,36,760,290);
 if(highlights.length){
  const covers = highlights.filter(highlight=>highlight.image);
  const coverPositions = [[212,415,318],[542,473,318],[383,618,276]];
  write('YOUR YEAR',80,325,51,780);
  if(covers.length){
   for(const [index,cover] of covers.entries()) await artwork(cover.image,...coverPositions[index]);
  }
  highlights.forEach(({label,title},index)=>{
   const y=(covers.length?1000:560)+index*159;
   ctx.fillStyle='#ffffff53';
   ctx.fillRect(80,y-47,920,2);
   write(label.toUpperCase(),80,y,32,720,870);
   write(title,80,y+73,61,820,920);
  });
 }else if(months.length){
  write('ARTIST BY MONTH',80,410,60,830);
  await Promise.all(months.map(async (artist,index)=>{
   const y=535+index*94;
   await artwork(artist.cover_art_url,215,y-50,60);
   write(artist.month,80,y,38,700,115);
   write(artist.title,300,y,48,760,690);
  }));
 }else if(albums.length){
  if(albums[1])await artwork(albums[1].cover_art_url,100,430,320);
  if(albums[2])await artwork(albums[2].cover_art_url,660,430,320);
  await artwork(albums[0].cover_art_url,337,344,405);
  if(albums[3])await artwork(albums[3].cover_art_url,221,593,230);
  if(albums[4])await artwork(albums[4].cover_art_url,622,593,230);
  write('TOP ALBUMS',80,875,38,800);
  albums.forEach((record,index)=>{
   const y=1000+index*139;
   write(String(index+1).padStart(2,'0'),80,y,34,760,65);
   write(record.title,167,y,53,800,810);
   write(record.artist+' · '+(record.seconds<60?'<1':Math.floor(record.seconds/60).toLocaleString())+' min',167,y+50,34,550,810);
  });
 }else{
  const artworkItem=label==='Artist by month'?null:item;
  await artwork(artworkItem?.cover_art_url,240,335,600);
  write(label.toUpperCase(),100,artworkItem?1033:750,39,790,880);
  if(artworkItem){
   write(item.title,100,1160,106,850,880);
   write(item.artist||item.uploader_name||'',100,1250,54,660,880);
   write(metric,100,1374,66,800,880);
  }else{
   const split=/^(.*) minutes$/.exec(metric);
   write(split?split[1]:metric,95,1010,split?218:86,850,890);
   if(split)write('minutes on PUBLIC',100,1107,57,700,880);
  }
 }
 return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Your recap image could not be created.')),'image/png'));
}
