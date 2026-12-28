// Base44 record timestamps may be ISO UTC without an explicit timezone and
// contain microseconds. Normalize them before displaying or merging histories.
export function messageDate(value){
 if(typeof value!=='string')return new Date(NaN);
 let iso=value.trim().replace(' ','T');
 iso=iso.replace(/(\.\d{3})\d+(?=Z|[+-]\d{2}:?\d{2}$|$)/,'$1');
 if(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?$/.test(iso))iso+='Z';
 return new Date(iso);
}
export const messageTimestamp=value=>{const n=messageDate(value).getTime();return Number.isFinite(n)?n:0;};
