// Return only the focus target needed to wrap a modal's Tab sequence.
// Null leaves the browser's natural focus order untouched.
export function wrappedTabTarget(length,current,reverse=false){
 if(!Number.isSafeInteger(length)||length<=0)return null;
 if(current<0||current>=length)return reverse?length-1:0;
 if(reverse&&current===0)return length-1;
 if(!reverse&&current===length-1)return 0;
 return null;
}
