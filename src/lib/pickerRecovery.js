import {noteReadRetryDelay} from './noteReadRetry.js';
export function pickerReadFailure(error,fallback='Music could not finish loading.'){
 const status=Number(error?.response?.status??error?.status);
 const detail=[error?.response?.data?.error,error?.response?.data?.code,error?.response?.data?.message,error?.code,error?.message].filter(Boolean).join(' ');
 const denied=status===401||status===403;
 const retryable=noteReadRetryDelay(error,0)!==null;
 const message=status===401?'Your session expired. Sign in to find music.':status===403?'Music is unavailable for this account.':status===402||/integration[ _-]credits?|quota|payment|subscription/i.test(detail)?'Music is temporarily unavailable. Try again later.':status===429?'Music is catching up. Try again later.':fallback;
 return {message,denied,retryable};
}
export function pickerFailureState(old,key,error,fallback){
 const failure=pickerReadFailure(error,fallback),denied=failure.denied||(old.key===key&&old.denied===true);
 return {...old,key,loading:false,error:failure.message,denied,retryable:failure.retryable&&!denied,...(denied||old.key!==key?{rows:[],next:null}:{})};
}
export function auditionAllowed(track,blocked,hideExplicit){
 return !!track?.id&&!blocked.has(track.uploader_id)&&!(hideExplicit&&track.explicit===true)&&track.is_published===true&&track.approval_status==='approved';
}
