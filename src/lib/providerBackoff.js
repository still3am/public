export function retryAfterMs(header,now=Date.now(),fallback=60000){
  const seconds=Number(header);
  if(header!=null&&String(header).trim()&&Number.isFinite(seconds)&&seconds>=0)return Math.max(1000,seconds*1000);
  const date=Date.parse(header||'');
  return Number.isFinite(date)?Math.max(1000,date-now):fallback;
}
