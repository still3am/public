// One parser result per File, reused for title/artist, artwork and album fields.
const parsed = new WeakMap();
export function normalizeEmbeddedMetadata(common={},format={}) {
 const text=(value,max)=>typeof value==='string'?value.trim().slice(0,max):'';
 const number=value=>Number.isInteger(value)&&value>0&&value<10000?value:0;
 const pictures=(Array.isArray(common.picture)?common.picture:[]).filter(p=>p?.data?.byteLength>0&&p.data.byteLength<=15*1024*1024).sort((a,b)=>Number(/front/i.test(b.type||''))-Number(/front/i.test(a.type||''))||b.data.byteLength-a.data.byteLength);
 let cover_tag=null;const picture=pictures[0];
 if(picture&&['image/jpeg','image/png','image/webp','image/gif'].includes(picture.format))cover_tag=new File([picture.data],'embedded-cover.'+picture.format.split('/')[1],{type:picture.format});
 return {
  title_tag:text(common.title,200),artist_tag:text(common.artist,200)||text((Array.isArray(common.artists)?common.artists:[]).filter(v=>typeof v==='string').join(', '),200),cover_tag,
  duration_tag:Number.isFinite(format.duration)&&format.duration>0&&format.duration<=86400?format.duration:0,
  genre_tags:[...new Set((Array.isArray(common.genre)?common.genre:[]).map(v=>text(v,80)).filter(Boolean))].slice(0,20),
  isrc_tags:[...new Set((Array.isArray(common.isrc)?common.isrc:[]).filter(v=>typeof v==='string').map(v=>v.toUpperCase().replace(/[- ]/g,'')).filter(v=>/^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(v)))].slice(0,8),
  bpm_tag:Number.isFinite(Number(common.bpm))&&Number(common.bpm)>=20&&Number(common.bpm)<=400?Number(common.bpm):0,
  album_name:text(common.album,300),album_artist:text(common.albumartist,300),track_number:number(common.track?.no),disc_number:number(common.disk?.no),release_year:common.year>=1900&&common.year<=2200?Number(common.year):0,
 };
}
export function extractAlbumMetadata(file){
 if(!file||typeof file!=='object')return Promise.resolve(normalizeEmbeddedMetadata());
 if(parsed.has(file))return parsed.get(file);
 const job=(async()=>{try{const {parseBlob}=await import('music-metadata');const {common,format}=await parseBlob(file,{skipCovers:false,duration:false});return {...normalizeEmbeddedMetadata(common,format),metadata_read:true};}catch{parsed.delete(file);return {...normalizeEmbeddedMetadata(),metadata_read:false};}})();
 parsed.set(file,job);return job;
}
