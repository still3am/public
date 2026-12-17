// Private uploads are copied under the service identity before publication.
// The original is never removed here. Retry callers persist each copied URI.
export async function retainCatalogFile(core,uri,name='catalog-media'){
 if(!uri)return '';
 if(typeof uri!=='string'||!uri.startsWith('private/'))throw Error('A protected file reference is required.');
 const signed=await core.CreateFileSignedUrl({file_uri:uri,expires_in:120});
 const response=await fetch(signed.signed_url,{signal:AbortSignal.timeout(60000)});
 if(!response.ok)throw Error('The source file could not be read.');
 const blob=await response.blob();if(!blob.size)throw Error('The source file is empty.');
 const digest=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await value.arrayBuffer())),n=>n.toString(16).padStart(2,'0')).join('');
 const extension=uri.split('.').pop().toLowerCase();
 const safeExtension=/^(mp3|m4a|aac|wav|flac|ogg|opus|mp4|webm|png|jpeg|jpg|webp|gif|avif)$/.test(extension)?extension:({'audio/mpeg':'mp3','audio/mp4':'m4a','audio/wav':'wav','video/mp4':'mp4','video/webm':'webm','image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[blob.type]||'bin');
 const before=await digest(blob),file=new File([blob],'catalog-'+crypto.randomUUID()+'.'+safeExtension,{type:blob.type});
 const result=await core.UploadPrivateFile({file});if(!result?.file_uri||result.file_uri===uri)throw Error('An independent catalog copy was not created.');
 const check=await core.CreateFileSignedUrl({file_uri:result.file_uri,expires_in:120});
 const copied=await fetch(check.signed_url,{signal:AbortSignal.timeout(60000)});if(!copied.ok)throw Error('Catalog copy could not be verified.');
 const after=await copied.blob();if(after.size!==blob.size||await digest(after)!==before)throw Error('Catalog copy did not match the source.');
 return result.file_uri;
}
