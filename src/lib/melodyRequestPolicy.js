export function melodyStatus(error){return Number(error?.response?.status??error?.status)||0;}
export function melodyCreditsExhausted(error){
 const data=error?.response?.data;
 const detail=[error?.code,error?.message,error?.error,data?.error,data?.message,data?.code].filter(Boolean).join(" ");
 return melodyStatus(error)===402||/integration[_ -]?credits|credits.{0,16}(?:exhausted|limit|depleted)/i.test(detail);
}
export function canUseMelodyServerFallback(error){
 // A timed-out request may still be executing. Never duplicate it, retry
 // throttled requests elsewhere, or route around authorization/credit limits.
 return error?.code!=="melody_timeout"&&![401,402,403,429].includes(melodyStatus(error))&&!melodyCreditsExhausted(error);
}
