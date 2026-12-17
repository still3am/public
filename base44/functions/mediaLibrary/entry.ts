import {createClientFromRequest} from 'npm:@base44/sdk@0.8.54';
import {retainCatalogFile} from '../../shared/catalogStorage.ts';
const rows=p=>Array.isArray(p)?p:p?.items||[];
const fields=['title','artist','genre','description','audio_file_uri','cover_file_uri','cover_art_url','music_video_file_uri','duration_seconds','explicit','album_name','album_artist','release_year','track_number','disc_number','media_type','artist_id'];
const pick=t=>Object.fromEntries(fields.filter(k=>t[k]!==undefined).map(k=>[k,t[k]]));
async function ownSource(s,row,fail){const t=await s.entities.Track.get(row.source_track_id);if(!t||t.uploader_id!==row.owner_id||t.is_published)fail('The private source is no longer available.',409);}
export default async function(req){
 try{
  const b=createClientFromRequest(req),u=await b.auth.me().catch(e=>{if((e.status??e.response?.status)===401)return null;throw e;});
  if(!u)return Response.json({error:'Sign in required'},{status:401});
  if(u.disabled||u.is_blocked)return Response.json({error:'Account unavailable'},{status:403});
  const s=b.asServiceRole,{action,id,note='',artist_id='',rights_confirmed=false}=await req.json(),admin=u.role==='admin';
  const fail=(text,status=403)=>{throw Object.assign(Error(text),{status});};
  const own=async()=>{const t=await s.entities.Track.get(id);if(t.uploader_id!==u.id)fail('Only your own private files can be submitted.');if(t.is_published)fail('Create a private working copy before submitting changes.',409);return t;};
  const hydrate=async t=>{const copy={...t};for(const [field,url] of [['audio_file_uri','audio_url'],['cover_file_uri','cover_art_url'],['music_video_file_uri','music_video_url']])if(t[field])copy[url]=(await s.integrations.Core.CreateFileSignedUrl({file_uri:t[field],expires_in:600})).signed_url;return copy;};
  if(action==='submissions'){
   const query=id?{source_track_id:id,owner_id:u.id}:admin?{status:'pending'}:{owner_id:u.id};
   const items=[];let cursor;
   do{const page=await b.entities.CatalogSubmission.filter(query,{sort:'-created_date',limit:200,...(cursor?{cursor}:{})});
    items.push(...rows(page).map(r=>admin?r:{id:r.id,source_track_id:r.source_track_id,status:r.status,review_note:r.review_note,catalog_track_id:r.catalog_track_id}));
    if(!page.has_more||id)break;if(!page.next_cursor||page.next_cursor===cursor)fail('Review list unavailable. Retry.',503);cursor=page.next_cursor;
   }while(cursor);
   return Response.json({items});
  }
  if(action==='submit'){
   const t=await own();if(rights_confirmed!==true)fail('Confirm publication rights.',422);if(!t.audio_file_uri||!t.title?.trim()||!t.artist?.trim()||!t.genre||!(t.cover_file_uri||t.cover_art_url)||!t.rights_confirmed)fail('Title, artist, genre, artwork and confirmed rights are required.',422);
   if(artist_id){const artist=await s.entities.Artist.get(artist_id);if(!artist?.name)fail('Choose an existing artist.',422);}
   const active=rows(await s.entities.CatalogSubmission.filter({owner_id:u.id,source_track_id:id,status:'pending'},'-created_date',1))[0];if(active)return Response.json({submission:active});
   const prior=rows(await s.entities.CatalogSubmission.filter({owner_id:u.id,source_track_id:id,status:'approved'},'-created_date',1))[0];
   const snapshot={...pick(t),...(artist_id?{artist_id}:{}),audio_url:''};
   const row=await s.entities.CatalogSubmission.create({owner_id:u.id,source_track_id:id,status:'pending',review_lock:'',snapshot,catalog_track_id:prior?.catalog_track_id||'',review_note:''});
   return Response.json({submission:row});
  }
  if(action==='withdraw'){
   const row=await s.entities.CatalogSubmission.get(id);if(row.owner_id!==u.id)fail('Submission unavailable.');if(row.status!=='pending')fail('Only a pending submission can be withdrawn.',409);
   await s.entities.CatalogSubmission.updateMany({id,status:'pending',review_lock:''},{$set:{status:'withdrawn'}});if((await s.entities.CatalogSubmission.get(id)).status!=='withdrawn')fail('Review is already in progress.',409);return Response.json({submission:await s.entities.CatalogSubmission.get(id)});
  }
  if(action==='preview'){
   if(!admin)fail('Administrator access required.');const row=await s.entities.CatalogSubmission.get(id);return Response.json({track:await hydrate(row.snapshot)});
  }
  if(action==='reject'||action==='approve'){
   if(!admin)fail('Administrator access required.');let row=await s.entities.CatalogSubmission.get(id);if(row.status===action.replace('approve','approved').replace('reject','rejected'))return Response.json({submission:row});if(row.status!=='pending')fail('This submission is no longer pending.',409);
   const lock=crypto.randomUUID(),table=s.entities.CatalogSubmission;
   await table.updateMany({id,status:'pending',review_lock:''},{$set:{review_lock:lock}});
   if((await table.get(id)).review_lock!==lock)fail('This request is being reviewed. Refresh to check its status.',409);
   try{
   if(action==='reject'){if(!String(note).trim())fail('Add a rejection reason.',422);await s.entities.CatalogSubmission.update(id,{status:'rejected',review_note:String(note).trim().slice(0,1000)});}
   else{
    let snapshot={...row.snapshot},retained={...(row.retained_files||{})};
    for(const field of ['audio_file_uri','cover_file_uri','music_video_file_uri'])if(snapshot[field]){if(field==='music_video_file_uri'&&snapshot[field]===row.snapshot.audio_file_uri)retained[field]=retained.audio_file_uri;if(!retained[field]){retained[field]=await retainCatalogFile(s.integrations.Core,snapshot[field],(snapshot.title||'catalog')+(field==='cover_file_uri'?'.jpg':snapshot.media_type==='video'?'.mp4':'.audio'));await s.entities.CatalogSubmission.update(id,{retained_files:retained});}snapshot[field]=retained[field];}
    if(artist_id)snapshot.artist_id=artist_id;
    if(snapshot.artist_id){const artist=await s.entities.Artist.get(snapshot.artist_id);if(!artist?.name)fail('Choose a valid artist association.',422);snapshot.artist=artist.name;}
    else {const matches=rows(await s.entities.Artist.filter({name:snapshot.artist},'-created_date',2));if(matches.length===1)snapshot.artist_id=matches[0].id;else if(matches.length>1)fail('Select the intended artist before approval.',422);}
    const current=await table.get(id);if(current.status!=='pending'||current.review_lock!==lock)fail('Request withdrawn.',409);
    await ownSource(s,row,fail);
    const patch={artist_id:'',music_video_file_uri:'',cover_file_uri:'',cover_art_url:'',...snapshot,audio_url:'',uploader_id:'public-catalog-v1',uploader_name:'PUBLIC',is_published:true,approval_status:'approved',rights_confirmed:true,platform_preserved:true,catalog_submission_id:row.id,published_at:new Date().toISOString()};
    let track;
    if(row.catalog_track_id){const old=await s.entities.Track.get(row.catalog_track_id);if(old.uploader_id!=='public-catalog-v1')fail('Catalog ownership must be preserved before replacement.',409);track=await s.entities.Track.update(old.id,patch);}
    else{track=rows(await s.entities.Track.filter({catalog_submission_id:row.id},'-created_date',1))[0]||await s.entities.Track.create(patch);}
    await s.entities.CatalogSubmission.update(id,{status:'approved',catalog_track_id:track.id,review_note:String(note).trim().slice(0,1000)});
   }
   return Response.json({submission:await s.entities.CatalogSubmission.get(id)});
   }finally{await table.updateMany({id,review_lock:lock},{$set:{review_lock:''}});}
  }
  if(action==='fork'){
   const t=await s.entities.Track.get(id);if(!t.is_published||t.uploader_id!==u.id)fail('Only your own release can be copied.');const copy=await s.entities.Track.create({...pick(t),uploader_id:u.id,uploader_name:u.display_name||u.full_name||'',audio_url:t.audio_url||'',is_published:false,approval_status:'private',rights_confirmed:!!t.rights_confirmed,library_status:'active'});return Response.json({track:await hydrate(copy)});
  }
  return Response.json({error:'Unknown media action'},{status:400});
 }catch(e){return Response.json({error:e.message||'Media request failed'},{status:e.status??e.response?.status??500});}
}
