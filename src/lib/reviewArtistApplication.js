import {setCreatorAccess} from './creatorAccess.js';
export async function reviewArtistApplication(client,row,approved,note=''){
 const admin=await client.auth.me();if(admin?.role!=='admin'||admin.disabled||admin.is_blocked)throw Error('Administrator access required.');
 const actual=await client.entities.ArtistApplication.get(row.id);
 if(actual.user_id!==row.user_id)throw Error('This application changed. Refresh the list.');
 if(actual.status===(approved?'approved':'rejected'))return actual;
 if(actual.status!=='pending')throw Error('This application has already been reviewed. Refresh the list.');
 const member=await client.entities.User.get(row.user_id);
 if(!approved&&member.creator_role==='artist')throw Error('Artist access was already granted. Finish approval or manage their access before declining.');
 if(approved)await setCreatorAccess(client,member,'artist');
 const status=approved?'approved':'rejected';let failure;
 try{await client.entities.ArtistApplication.update(row.id,{status,review_note:note.trim().slice(0,1000)});}catch(e){failure=e;}
 const saved=await client.entities.ArtistApplication.get(row.id);
 if(saved.status!==status)throw failure||Error(approved?'Artist access may already be saved. Retry approval to finish the application review.':'Review was not confirmed. Retry without removing the application.');
 return saved;
}
