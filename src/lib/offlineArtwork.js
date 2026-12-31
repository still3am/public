// Keep optional artwork independent of the audio download. Use a standard
// AbortController for installed Safari, and stop stale requests on account change.
const MAX_ART_BYTES = 20 * 1024 * 1024;
function imageType(b) {
  if (b.length >= 8 && b[0]===137 && b[1]===80 && b[2]===78 && b[3]===71) return "image/png";
  if (b.length >= 12 && b[0]===82 && b[1]===73 && b[2]===70 && b[3]===70 && b[8]===87 && b[9]===69 && b[10]===66 && b[11]===80) return "image/webp";
  if (b.length >= 6 && b[0]===71 && b[1]===73 && b[2]===70) return "image/gif";
  if (b.length >= 3 && b[0]===255 && b[1]===216 && b[2]===255) return "image/jpeg";
  return "";
}
export function createOfflineArtworkLoader({ fetcher=(...args)=>fetch(...args), maxBytes=MAX_ART_BYTES, deadlineMs=10000 }={}) {
  const active = new Set();
  function cancelAll() { for(const controller of active) controller.abort(); }
  async function load(url, valid=()=>true) {
    if (!url || !valid()) return null;
    const controller = new AbortController();
    active.add(controller);
    const timer = setTimeout(()=>controller.abort(), deadlineMs);
    const current=()=>!controller.signal.aborted && valid();
    let reader, response, completed=false;
    try {
      response = await fetcher(url,{signal:controller.signal});
      if (!current() || !response.ok) return null;
      const length = Number(response.headers?.get("content-length"));
      if (Number.isFinite(length) && length>maxBytes) return null;
      const type = String(response.headers?.get("content-type")||"").split(";")[0].trim().toLowerCase();
      let raw;
      if (response.body?.getReader) {
        reader=response.body.getReader();
        const chunks=[]; let size=0;
        while(current()) {
          const {done,value}=await reader.read();
          if (!current()) return null;
          if (done) { completed=true; break; }
          size+=value.byteLength;
          if (size>maxBytes) return null;
          chunks.push(value);
        }
        if (!completed || !current()) return null;
        raw=new Blob(chunks,{type});
      } else {
        raw=await response.blob();
        completed=true;
      }
      if (!current() || !raw?.size || raw.size>maxBytes) return null;
      if (raw.type.startsWith("image/")) return raw;
      const bytes=new Uint8Array(await raw.slice(0,12).arrayBuffer());
      const detected=imageType(bytes);
      return current() && detected ? new Blob([raw],{type:detected}) : null;
    } catch { return null; }
    finally {
      if (!completed) {
        controller.abort();
        try { (reader?.cancel() ?? (!reader && response?.body?.cancel?.()))?.catch(()=>{}); } catch {}
      }
      try { reader?.releaseLock(); } catch {}
      clearTimeout(timer); active.delete(controller);
    }
  }
  return {load,cancelAll};
}
