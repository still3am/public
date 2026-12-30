// A component-scoped synchronous gate, unlike a React state update. Never replay an auth write.
export function createAuthActionGate(){
 let active=null;
 return {get busy(){return active!==null;},begin(){if(active!==null)return null;const token=Symbol();active=token;return()=>{if(active===token)active=null;};}};
}
export function authAvailabilityMessage(error,fallback){
 const status=Number(error?.status??error?.response?.status);
 if(status===429)return "Too many attempts. Wait a moment before trying again.";
 if(status===402||status>=500)return "This service is temporarily unavailable. Please try again later.";
 if(typeof navigator!=="undefined"&&navigator.onLine===false)return "You’re offline. Reconnect and try again.";
 return fallback;
}
