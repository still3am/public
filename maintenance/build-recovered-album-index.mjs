// The historical JSON remains the canonical recovered-tag dataset. Build a
// smaller equivalent lookup for the initial listener bundle; don't invent tags.
import fs from 'node:fs';
const source=JSON.parse(fs.readFileSync(new URL('../src/data/recoveredAlbumMetadata.json',import.meta.url),'utf8'));
const albums=[],artists=[],albumIds=new Map(),artistIds=new Map(),tracks={};
function indexOf(value,list,ids){
 if(value===null||value===undefined)return -1;
 if(!ids.has(value)){ids.set(value,list.length);list.push(value);}
 return ids.get(value);
}
for(const [id,row] of Object.entries(source)){
 tracks[id]=[indexOf(row.album_name,albums,albumIds),indexOf(row.album_artist,artists,artistIds),row.track_number??null,row.disc_number??null,row.release_year??null];
}
fs.writeFileSync(new URL('../src/data/recoveredAlbumIndex.json',import.meta.url),JSON.stringify({version:1,albums,artists,tracks}));
