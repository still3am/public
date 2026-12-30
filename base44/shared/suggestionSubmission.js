// Normal authenticated server-side creation; the shared entity's admin-only
// create/update/delete rules remain in force. No external service or model.
import {activeMember,MemberServiceError} from './memberServices.js';
const allowed=new Set(["feature","music","improvement","other"]);
const fail=(status,message)=>{throw new MemberServiceError(status,message);};
const rows=page=>{const items=Array.isArray(page)?page:page?.items;if(!Array.isArray(items))fail(503,"Could not confirm saved ideas.");return items;};
const result=row=>({id:row.id,user_id:row.user_id,user_name:row.user_name,title:row.title,details:row.details,category:row.category,status:row.status,voter_ids:row.voter_ids,created_date:row.created_date,submission_key:row.submission_key});
export async function createMemberSuggestion(scoped,service,uid,input){
 if(!input||typeof input!=="object"||Array.isArray(input)||Object.keys(input).some(k=>!["category","title","details","submission_key","expected_uid"].includes(k)))fail(422,"Invalid idea.");
 if(!uid||input.expected_uid!==uid)fail(403,"Account changed.");
 const user=await activeMember(scoped,service,uid);
 const {category,submission_key}=input;
 if(!allowed.has(category)||typeof input.title!=="string"||input.title.length>120||!input.title.trim()||typeof input.details!=="string"||input.details.length>800||typeof submission_key!=="string"||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(submission_key))fail(422,"Enter a valid idea.");
 const title=input.title.trim(),details=input.details.trim();
 const previous=rows(await service.Suggestion.filter({user_id:uid,submission_key},{sort:"created_date",limit:10}));
 if(previous.length){
  if(previous.some(row=>row.user_id!==uid||row.submission_key!==submission_key||row.title!==title||String(row.details||"")!==details||row.category!==category))fail(409,"The previous submission differs.");
  await activeMember(scoped,service,uid);return result(previous[0]);
 }
 const recent=rows(await service.Suggestion.filter({user_id:uid,created_date:{$gte:new Date(Date.now()-600000).toISOString()}},{limit:5,fields:["id","user_id"]}));
 if(recent.filter(row=>row.user_id===uid).length>=5)fail(429,"Please wait before sending another idea.");
 await activeMember(scoped,service,uid);
 const created=await service.Suggestion.create({user_id:uid,user_name:String(user.display_name||user.full_name||"PUBLIC member").slice(0,120),title,details,category,status:"open",voter_ids:[uid],submission_key});
 if(!created?.id||created.user_id!==uid||created.submission_key!==submission_key)fail(503,"Could not confirm your idea.");
 await activeMember(scoped,service,uid);return result(created);
}
