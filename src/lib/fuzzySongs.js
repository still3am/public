import Fuse from 'fuse.js';
const indexes = new WeakMap();
export function fuzzySongs(catalog, query, limit = 40) {
  const text = String(query || '').trim();
  if (!Array.isArray(catalog) || text.length < 3 || text.length > 200) return [];
  let index = indexes.get(catalog);
  if (!index) {
    index = new Fuse(catalog, { keys: [{name:'title',weight:.6},{name:'artist',weight:.4}], threshold:.24, ignoreLocation:true, minMatchCharLength:3, includeScore:true });
    indexes.set(catalog,index);
  }
  return index.search(text,{limit}).filter(hit=>(hit.score??1)<=.24).map(hit=>hit.item);
}
