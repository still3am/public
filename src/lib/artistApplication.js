const jobs=new Map();
export function applicationRows(page){const rows=Array.isArray(page)?page:page?.items;if(!Array.isArray(rows))throw Error('Application status could not be checked.');return rows;}
export function normalizeMusicLink(value){
 const text=String(value||'').trim();
 try{const url=new URL(/^[\w.-]+\.[a-z]{2,}(?:[/:?#]|$)/i.test(text)?'https://'+text:text);return url.protocol==='https:'&&url.hostname.includes('.')&&!url.username&&!url.password?url.href:'';}catch{return '';}
}
export function validateArtistApplication(value){
 const errors={};
 if(!value.artist_name?.trim()||value.artist_name.trim().length<2)errors.artist_name='Enter an artist name with at least 2 characters.';
 else if(value.artist_name.trim().length>100)errors.artist_name='Keep your artist name under 101 characters.';
 if((value.genre||'').trim().length>100)errors.genre='Keep the genre under 101 characters.';
 if(value.music_details_skipped!==true&&(value.bio||'').trim().length<30)errors.bio='Tell us about your music in at least 30 characters.';
 else if((value.bio||'').trim().length>2000)errors.bio='Keep your introduction under 2,001 characters.';
 if(value.music_details_skipped!==true&&(!normalizeMusicLink(value.music_url)||value.music_url.trim().length>1000))errors.music_url='Enter a valid HTTPS link to your music or official artist page.';
 if(value.confirm!==true)errors.confirm='Confirm that you represent this artist before submitting.';
 return errors;
}
export function applicationError(error){
 const status=error?.status??error?.response?.status;
 if(status===401)return 'Your session expired. Sign in again, then retry. Your draft is saved on this device.';
 if(status===403)return 'Your account could not submit this application. Reopen your session or contact support. Your draft is saved.';
 if(status===429)return 'Too many requests. Wait a moment, then retry. Your draft is saved.';
 return error?.message||'Couldn’t confirm submission. Your draft is saved; retry to check before sending again.';
}
export async function readArtistApplication(client,uid){return applicationRows(await client.entities.ArtistApplication.filter({user_id:uid},'-created_date',1))[0]||null;}
export function submitArtistApplication(client,uid,draft,key){
 if(jobs.has(uid))return jobs.get(uid);
 const send=async()=>{
  const errors=validateArtistApplication(draft);if(Object.keys(errors).length)throw Object.assign(Error('Check the highlighted fields.'),{fields:errors});
  if(!uid||typeof key!=='string'||key.length<16)throw Error('Application identity is missing. Reopen the form.');
  const owner=async()=>{const user=await client.auth.me();if(user?.id!==uid)throw Object.assign(Error('Your account changed. Reopen the application.'),{status:401});if(user.disabled||user.is_blocked)throw Object.assign(Error('This account cannot submit applications.'),{status:403});};
  await owner();
  const previous=applicationRows(await client.entities.ArtistApplication.filter({user_id:uid,status:'pending'},'-created_date',1))[0];
  if(previous)return previous;
  const attempts=applicationRows(await client.entities.ArtistApplication.filter({user_id:uid,submission_key:key},'-created_date',1));
  if(attempts[0])return attempts[0];
  const data={user_id:uid,artist_name:draft.artist_name.trim(),genre:(draft.genre||'').trim(),bio:(draft.bio||'').trim(),music_url:normalizeMusicLink(draft.music_url),status:'pending',rights_confirmed:true,music_details_skipped:draft.music_details_skipped===true,submission_key:key};
  await owner();let created,failure;
  try{created=await client.entities.ArtistApplication.create(data);}catch(error){failure=error;}
  await owner();
  let saved;
  try{saved=created?.id?await client.entities.ArtistApplication.get(created.id):applicationRows(await client.entities.ArtistApplication.filter({user_id:uid,submission_key:key},'-created_date',1))[0];}catch(error){throw failure||error;}
  if(!saved?.id||saved.user_id!==uid||saved.submission_key!==key||saved.rights_confirmed!==true||!['artist_name','bio','music_url','genre'].every(field=>(saved[field]||'')===data[field])||!['pending','approved','rejected'].includes(saved.status))throw failure||Error('Submission was not confirmed. Retry to check its status before sending again.');
  await owner();return saved;
 };
 const job=(globalThis.navigator?.locks?.request?globalThis.navigator.locks.request('public-artist-application:'+uid,send):send());
 jobs.set(uid,job);job.finally(()=>{if(jobs.get(uid)===job)jobs.delete(uid);}).catch(()=>{});return job;
}
