// Keep native sharing within the click gesture, and report copying only on success.
export async function copyText(text) {
  if(navigator.clipboard?.writeText){
    try{await navigator.clipboard.writeText(text);return;}catch{}
  }
  const active=document.activeElement,input=document.createElement('textarea');
  input.value=text;input.readOnly=true;input.setAttribute('aria-hidden','true');
  Object.assign(input.style,{position:'fixed',left:'-10000px',top:'0',fontSize:'16px'});
  document.body.appendChild(input);
  let copied=false;
  try{input.select();input.setSelectionRange(0,input.value.length);copied=document.execCommand('copy');}
  finally{input.remove();if(active instanceof HTMLElement && active.isConnected)active.focus({preventScroll:true});}
  if(!copied)throw Error('Clipboard unavailable');
}
export async function shareLink(data) {
  try {
    const url = new URL(data.url, window.location.origin);
    const knownOrigin=url.origin===window.location.origin||url.origin==='https://publicmusic.base44.app';
    const matches=knownOrigin?url.pathname.match(/^\/(track|playlist|moments)\/([a-zA-Z0-9_-]{1,100})\/?$/):null;
    const item=knownOrigin&&data.publicShare?data.publicShare:matches?{kind:matches[1]==='moments'?'moment':matches[1],ref:matches[2]}:null;
    if(item&&['track','album','playlist','moment'].includes(item.kind)&&/^[a-zA-Z0-9_-]{1,100}$/.test(item.ref||'')){
      const event=new CustomEvent('public:share-content',{detail:{item,data},cancelable:true});
      if(!window.dispatchEvent(event))return 'handled';
    }
    const match = url.pathname.match(/^\/moments\/([a-zA-Z0-9_-]{1,100})$/);
    if (url.origin === window.location.origin && match) {
      const event = new CustomEvent('public:share-moment', { detail: { id: match[1], data }, cancelable: true });
      if (!window.dispatchEvent(event)) return 'handled';
    }
  } catch {}
  return shareOutsidePublic(data);
}

export async function shareOutsidePublic(data) {
  if(navigator.share){
    try{await navigator.share(data);return 'shared';}
    catch(error){if(error?.name==='AbortError')return 'cancelled';}
  }
  await copyText(data.url);
  return 'copied';
}
