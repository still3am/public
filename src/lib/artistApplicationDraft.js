const key=uid=>'public:offline:artist-draft:'+encodeURIComponent(uid);
export function blankArtistDraft(){return {artist_name:'',genre:'',bio:'',music_url:'',confirm:false,music_details_skipped:false,submission_key:Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('')};}
export function readArtistDraft(uid){try{const v=JSON.parse(localStorage.getItem(key(uid))||'null');if(v&&typeof v.submission_key==='string'&&v.submission_key.length>=16)return {...blankArtistDraft(),...Object.fromEntries(['artist_name','genre','bio','music_url'].map(k=>[k,typeof v[k]==='string'?v[k]:''])),confirm:v.confirm===true,music_details_skipped:v.music_details_skipped===true,submission_key:v.submission_key};}catch{}return blankArtistDraft();}
export function saveArtistDraft(uid,draft){try{localStorage.setItem(key(uid),JSON.stringify(draft));return true;}catch{return false;}}
export function clearArtistDraft(uid){try{localStorage.removeItem(key(uid));}catch{}}
