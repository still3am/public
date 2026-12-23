import {withPresetAvatar} from "./nativeAvatar.js";
import { base44 } from "@/api/base44Client";

// Surfaces like the follower list and the notifications feed need details for
// many users at once. Firing one request per id burst the API and tripped the
// platform rate limit, so ids are resolved in a single batched request, cached
// for the session, and identical batches share one in-flight request.
const cache=new Map(),expires=new Map(),inflight=new Map();
let generation=0;
const invalidate=()=>{generation++;cache.clear();expires.clear();inflight.clear();};
for(const event of ['catalog:invalidate','account:cleared','profiles:changed'])window.addEventListener(event,invalidate);
const TTL=120000;
const CHUNK = 100;

function fetchChunk(ids, fresh = false) {
  const key = ids.join(",") + (fresh ? ":fresh" : "");
  if (inflight.has(key)) return inflight.get(key);
  let req;
  req = (async()=>{
    let profiles=[];
    try{
      const page=await base44.entities.PublicProfile.filter({user_id:{$in:ids},visible:true},{limit:200,sort:"-updated_date"});
      const seen = new Set();
      profiles=(Array.isArray(page)?page:page?.items||[]).filter(row=>{if(seen.has(row.user_id))return false;seen.add(row.user_id);return true;})
        // Deduplicate before excluding private rows so an older public record
        // cannot replace a newer private one. usersByIds checks blocks and
        // returns only the current identity and avatar for private profiles.
        .filter(row=>row.profile_private!==true)
        .map(row=>({...row,id:row.user_id,created_date:row.joined_at||""}));
    }catch{/* Resolve the batch through usersByIds if the mirror is unavailable. */}
    const found=new Set(profiles.map(row=>row.id)),missing=ids.filter(id=>!found.has(id));
    if(!missing.length)return {profiles};
    try{
      const res=await base44.functions.invoke("usersByIds",{ids:missing});
      if(!Array.isArray(res?.data?.users))throw Error("Profile lookup unavailable");
      return {profiles:[...profiles,...res.data.users]};
    }catch(error){if(profiles.length)return {profiles,incomplete:true};throw error;}
  })().finally(()=>{if(inflight.get(key)===req)inflight.delete(key);});
  inflight.set(key, req);
  return req;
}

/**
 * Resolve user details for a list of ids, preserving input order.
 * Unknown/blocked users are simply omitted.
 */
export async function getUsersByIds(ids = [], { fresh = false, onIncomplete = undefined } = {}) {
  const unique = [...new Set((ids || []).filter(Boolean))];
  const started=generation;
  const missing = unique.filter((id) => fresh||!cache.has(id)||(expires.get(id)||0)<=Date.now());
  for (let i = 0; i < missing.length; i += CHUNK) {
    const chunk=missing.slice(i,i+CHUNK);
    const {profiles:users,incomplete} = await fetchChunk(chunk, fresh);
    if(started!==generation)throw Error("Profile lookup changed while loading");
    if(incomplete)onIncomplete?.();
    chunk.forEach(id=>{cache.delete(id);expires.delete(id);});
    users.forEach((u) => {
      if (u?.id){cache.set(u.id,withPresetAvatar(u));expires.set(u.id,Date.now()+TTL);}
    });
  }
  return unique.map((id) => cache.get(id)).filter(Boolean);
}

export function getCachedUser(id) {
  return (expires.get(id)||0)>Date.now()?cache.get(id)||null:null;
}
