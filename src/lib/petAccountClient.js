import {createClient} from "@base44/sdk";
import {appParams} from "@/lib/app-params";
import {petKey} from "@/lib/publicPet";
import {createPetAccountStore,assertPetOwner,readPetValue,writeAccountPet,PET_FIELD} from "@/lib/petAccountSync";
// Same authenticated app SDK, scoped only to the current user's private pet
// preference. No access to other User records or service-role operations.
const {appId,token,functionsVersion,appBaseUrl}=appParams;
const client=createClient({appId,token,functionsVersion,serverUrl:"",requiresAuth:false,appBaseUrl});
const active=uid=>{if(!petKey(uid))return false;try{return localStorage.getItem("public:active-account")===uid;}catch{return false;}};
const store=createPetAccountStore({
 isActive:active,isOnline:()=>typeof window!=="undefined"&&!document.hidden&&navigator.onLine!==false,
 readLocal:uid=>localStorage.getItem(petKey(uid)),
 readLocalEgg:uid=>localStorage.getItem("public:pet:egg:"+uid)==="1",
 readPending:uid=>localStorage.getItem("public:pet:pending:"+uid),
 writePending:(uid,value)=>{if(!active(uid))throw Error("Account changed");const key="public:pet:pending:"+uid;if(value)localStorage.setItem(key,JSON.stringify(value));else localStorage.removeItem(key);},
 writeLocalEgg:(uid,value)=>{if(!active(uid))throw Error("Account changed");if(value)localStorage.setItem("public:pet:egg:"+uid,"1");else localStorage.removeItem("public:pet:egg:"+uid);},
 writeLocal:(uid,pet)=>{if(!active(uid))return;if(pet)localStorage.setItem(petKey(uid),JSON.stringify(pet));else localStorage.removeItem(petKey(uid));},
 backupLocal:(uid,pet)=>{if(active(uid))localStorage.setItem("public:pet:legacy:"+uid,JSON.stringify(pet));},
 readCloud:async uid=>{if(!active(uid))throw Error("Account unavailable");const me=await client.auth.me();assertPetOwner(me,uid);if(!active(uid))throw Error("Account changed");return readPetValue(me[PET_FIELD]);},
 writeCloud:(uid,expected,value,guard)=>writeAccountPet(client,uid,expected,value,()=>active(uid)&&guard())
});
const mounts=new Map();let timer=null;
const refresh=()=>{if(document.hidden||navigator.onLine===false)return;for(const uid of mounts.keys())if(active(uid))void store.refresh(uid);};
function retain(uid){
 if(!uid)return()=>{};mounts.set(uid,(mounts.get(uid)||0)+1);
 if(mounts.get(uid)===1)void store.refresh(uid);
 if(!timer)timer=setInterval(refresh,60000);
 let released=false;return()=>{if(released)return;released=true;const next=(mounts.get(uid)||1)-1;if(next<=0)mounts.delete(uid);else mounts.set(uid,next);if(!mounts.size&&timer){clearInterval(timer);timer=null;}};
}
if(typeof window!=="undefined"){
 window.addEventListener("online",refresh);window.addEventListener("offline",()=>{for(const uid of mounts.keys())if(active(uid))void store.refresh(uid);});window.addEventListener("focus",refresh);document.addEventListener("visibilitychange",refresh);
 window.addEventListener("account:cleared",()=>{mounts.clear();clearInterval(timer);timer=null;store.clear();});
 window.addEventListener("storage",event=>{if(event.key==="public:active-account"){store.clear();refresh();}else if(event.key?.startsWith("public:pet:v1:")||event.key?.startsWith("public:pet:pending:"))refresh();});
}
export const petAccountStore=store;
export const retainPetAccount=retain;
