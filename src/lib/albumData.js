import {base44} from '@/api/base44Client';
import {readAllPages} from '@/lib/readPages';
import {albumTitlePattern,assertAlbumReadCurrent} from './albumDetailModel.js';
export async function linkedAlbumRecords(tracks,{isCurrent=()=>true}={}){
 assertAlbumReadCurrent(isCurrent);
 const ids=[...new Set(tracks.map(t=>t.album_id).filter(Boolean))],records=[];
 for(let i=0;i<ids.length;i+=100)records.push(...await readAllPages(opts=>{assertAlbumReadCurrent(isCurrent);return base44.entities.Album.filter({id:{$in:ids.slice(i,i+100)}},opts);}));
 assertAlbumReadCurrent(isCurrent);
 return records;
}

// Exact release title lookup instead of reading every Album relation in the catalogue.
export async function albumRecordsByTitle(title,{isCurrent=()=>true}={}){
 return readAllPages(opts=>{assertAlbumReadCurrent(isCurrent);return base44.entities.Album.filter({title:{$regex:albumTitlePattern(title),$options:"i"}},opts);});
}
