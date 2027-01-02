import {normalizePet,legacyPetSeed,petKey} from "./publicPet.js";
export const PET_FIELD="public_pet_state";
export const PET_NONE="none";
const validSeed=s=>typeof s==="string"&&/^[a-f0-9]{32}$/.test(s);
export function readPetValue(value){
 if(value===undefined||value===null||value==="")return {raw:"",pet:null,uninitialized:true};
 if(value===PET_NONE)return {raw:PET_NONE,pet:null,uninitialized:false};
 if(typeof value!=="string"||value.length>512)throw Error("Invalid companion data");
 let data;try{data=JSON.parse(value);}catch{throw Error("Invalid companion data");}
 const pet=normalizePet(data);if(!pet||!validSeed(data.seed)||!Object.keys(data).every(k=>["kind","hatched","seed","name","visible"].includes(k)))throw Error("Invalid companion data");
 return {raw:value,pet,uninitialized:false};
}
export function petValue(pet){if(pet===null)return PET_NONE;if(!validSeed(pet?.seed))throw Error("Companion identity missing");const safe=normalizePet(pet);if(!safe)throw Error("Invalid companion");return JSON.stringify(safe);}
export function assertPetOwner(account,uid){
 if(!petKey(uid)||account?.id!==uid||account.disabled||account.is_blocked)throw Error("Your account changed. Reopen your profile.");
}
export class PetConflict extends Error{constructor(latest){super("Your companion changed on another device. Please try again.");this.latest=latest;}}
/** Native auth.me/updateMe; only this one private preference, no service role. */
export async function writeAccountPet(client,uid,expected,value,isActive=()=>true){
 if(readPetValue(value).uninitialized)throw Error("Invalid companion state");
 const guard=()=>{if(!isActive())throw Error("Your account changed.");};
 guard();const current=await client.auth.me();guard();assertPetOwner(current,uid);
 const before=readPetValue(current[PET_FIELD]);if(before.raw!==expected)throw new PetConflict(before);
 let failure;try{await client.auth.updateMe({[PET_FIELD]:value});}catch(error){failure=error;}
 guard();const confirmed=await client.auth.me();guard();assertPetOwner(confirmed,uid);
 const after=readPetValue(confirmed[PET_FIELD]);if(after.raw!==value){if(after.raw!==expected)throw new PetConflict(after);throw failure||Error("Companion sync could not be confirmed.");}
 return after;
}
const retryAt=(error,now)=>now()+([401,402,403,429].includes(Number(error?.status??error?.response?.status))?300000:30000);
const blank=Object.freeze({pet:null,phase:"checking",ready:false,busy:false,remote:null,localEgg:false});
export function createPetAccountStore({readCloud,writeCloud,readLocal,writeLocal,readLocalEgg=()=>false,writeLocalEgg=()=>{},backupLocal=()=>{},isActive,isOnline=()=>true,now=Date.now}){
 const states=new Map(),jobs=new Map(),listeners=new Set();let epoch=0;
 const notify=()=>listeners.forEach(fn=>fn());
 function snapshot(uid){if(!petKey(uid)||!isActive(uid))return blank;if(!states.has(uid)){let local=null;try{local=normalizePet(readLocal(uid),legacyPetSeed(uid));}catch{}let localEgg=false;try{localEgg=!local&&readLocalEgg(uid)===true;}catch{}states.set(uid,{...blank,pet:local,localEgg});}return states.get(uid);}
 function publish(uid,next,version){if(version!==epoch||!isActive(uid))return false;states.set(uid,next);notify();return true;}
 function apply(uid,remote,version){if(version!==epoch||!isActive(uid))return false;
  const prior=snapshot(uid).pet;if(prior&&remote.pet&&(prior.seed!==remote.pet.seed||(snapshot(uid).localDirty&&(prior.name!==remote.pet.name||prior.visible!==remote.pet.visible)))){try{backupLocal(uid,prior);}catch{}}
  try{writeLocal(uid,remote.pet);writeLocalEgg(uid,false);}catch{}return publish(uid,{pet:remote.pet,phase:"synced",ready:true,busy:false,remote:remote.raw,localEgg:false,checkedAt:now()},version);
 }
 function refresh(uid,{force=false}={}){
  if(!petKey(uid)||!isActive(uid))return Promise.resolve(false);
  if(jobs.has(uid))return jobs.get(uid);
  const state=snapshot(uid);if(!isOnline()){publish(uid,{...state,phase:"offline",busy:false},epoch);return Promise.resolve(false);}
  if(!force&&state.retryAt>now())return Promise.resolve(false);
  if(!force&&state.phase==="synced"&&now()-(state.checkedAt||0)<20000)return Promise.resolve(true);
  const version=epoch;publish(uid,{...state,phase:"checking",busy:true},version);
  const task=Promise.resolve().then(async()=>{try{
    let remote=await readCloud(uid);if(!isActive(uid)||version!==epoch)return false;
    // Only an uninitialized account may adopt a local legacy companion.
    // A deliberate cloud reset never resurrects a stale local pet.
    if(remote.uninitialized&&state.pet){remote=await writeCloud(uid,remote.raw,petValue(state.pet),()=>version===epoch&&isActive(uid));}
    return apply(uid,remote,version);
   }catch(error){if(error instanceof PetConflict)return apply(uid,error.latest,version);
    publish(uid,{...snapshot(uid),phase:"unavailable",busy:false,retryAt:retryAt(error,now)},version);return false;
   }finally{if(jobs.get(uid)===task)jobs.delete(uid);}});
  jobs.set(uid,task);return task;
 }
 async function save(uid,pet){
  if(!petKey(uid)||!isActive(uid)||!isOnline())return false;
  if(jobs.has(uid))return false;const prior=snapshot(uid);if(!prior.ready||prior.remote===null||prior.phase!=="synced")return false;
  let value;try{value=petValue(pet);}catch{return false;}if(value===prior.remote)return true;
  const version=epoch;publish(uid,{...prior,busy:true,phase:"saving"},version);
  const task=Promise.resolve().then(async()=>{try{const next=await writeCloud(uid,prior.remote,value,()=>version===epoch&&isActive(uid));return apply(uid,next,version);}
   catch(error){if(error instanceof PetConflict){apply(uid,error.latest,version);return false;}
    publish(uid,{...prior,phase:"unavailable",busy:false,retryAt:retryAt(error,now)},version);return false;
   }finally{if(jobs.get(uid)===task)jobs.delete(uid);}});
  jobs.set(uid,task);return task;
 }
 function localOnly(prior,uid){return isActive(uid)&&!prior.busy&&["offline","unavailable"].includes(prior.phase)&&(prior.remote===null||prior.remote==="");}
 function resetLocal(uid){const prior=snapshot(uid);if(!localOnly(prior,uid)||!prior.pet)return false;try{backupLocal(uid,prior.pet);writeLocalEgg(uid,true);writeLocal(uid,null);}catch{return false;}return publish(uid,{...prior,pet:null,localEgg:true,localDirty:true},epoch);}
 function hatchLocal(uid,pet){const prior=snapshot(uid);if(!localOnly(prior,uid)||prior.pet||!prior.localEgg)return false;const next=normalizePet(pet);if(!next||!validSeed(pet?.seed))return false;try{writeLocal(uid,next);writeLocalEgg(uid,false);}catch{return false;}return publish(uid,{...prior,pet:next,localEgg:false,localDirty:true},epoch);}
 function saveLocal(uid,pet){const prior=snapshot(uid);if(!isActive(uid)||prior.busy||!prior.pet||!["offline","unavailable"].includes(prior.phase)||(prior.remote!==null&&prior.remote!==""))return false;const next=normalizePet(pet);if(!next||next.kind!==prior.pet.kind||next.seed!==prior.pet.seed)return false;try{writeLocal(uid,next);}catch{return false;}return publish(uid,{...prior,pet:next,localDirty:true},epoch);}
 return {snapshot,refresh,save,saveLocal,resetLocal,hatchLocal,subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},clear(){epoch++;jobs.clear();states.clear();notify();}};
}
