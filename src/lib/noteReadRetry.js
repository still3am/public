// Foreground-only, bounded retries for transient read failures. Credit and
// authorization failures wait for the normal refresh or restored connection.
const RETRY_DELAYS=[3000,8000];
export function noteReadRetryDelay(error,attempt,{visible=true,online=true}={}){
 if(!visible||!online||!Number.isInteger(attempt)||attempt<0||attempt>=RETRY_DELAYS.length)return null;
 const status=Number(error?.response?.status??error?.status);
 const detail=[error?.response?.data?.error,error?.response?.data?.code,error?.response?.data?.message,error?.code,error?.message].filter(Boolean).join(" ");
 if([401,402,403,404,409,422,429].includes(status)||/integration[ _-]credits?|quota|rate.?limit|payment|subscription/i.test(detail))return null;
 const transient=[408,425,500,502,503,504].includes(status)||(!status&&(/network|failed to fetch|load failed|connection|timeout/i.test(detail)||error?.name==="TypeError"));
 return transient?RETRY_DELAYS[attempt]:null;
}
