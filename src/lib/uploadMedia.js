import {base44} from '@/api/base44Client';
import {prepareImageUpload} from './prepareImageUpload.js';
let uploads=new WeakMap(),epoch=0;
export function resetMediaUploadCache(){epoch++;uploads=new WeakMap();}
export async function uploadPublicMedia(file) {
  if(!file||typeof file!=='object')throw Error('Choose a file to upload.');
  const started=epoch;
  let task=uploads.get(file);
  if(!task){
    task=(async()=>{
      const prepared=await prepareImageUpload(file);
      if(started!==epoch)throw Error('Account changed. Please retry.');
      const result=await base44.integrations.Core.UploadFile({file:prepared});
      if(started!==epoch)throw Error('Account changed. Please retry.');
      if(!result?.file_url)throw Error('Your upload was not confirmed. Please retry.');
      return result;
    })();
    uploads.set(file,task);
  }
  try{const result=await task;if(started!==epoch)throw Error('Account changed. Please retry.');return result;}catch(error){if(uploads.get(file)===task)uploads.delete(file);throw error;}
}
if(typeof window!=='undefined')window.addEventListener('account:cleared',resetMediaUploadCache);
