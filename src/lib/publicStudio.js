export const sounds = {
  'After hours': [86, 45, [0, -4, 3, -2], .22],
  'Solar': [114, 48, [0, 5, 7, 5], .45],
  'Pulse': [128, 41, [0, 3, 7, 5], .7],
};
export function suggest(prompt) {
  const style = /dance|club|fast|house|techno/i.test(prompt) ? 'Pulse' :
    /sun|pop|bright|happy|summer/i.test(prompt) ? 'Solar' : 'After hours';
  return {style,bpm:sounds[style][0]};
}
export function creditsAt(start, spent, now) {
  const interval=12*3600000;
  let credits=0, tick=0, free=true;
  for(let i=0;i<=spent.length;i++){
    const time=spent[i]??now;
    const next=Math.max(tick, Math.floor((time-start)/interval));
    credits=Math.min(20,credits+10*(next-tick));
    tick=next;
    if(i===spent.length)break;
    if(free)free=false;
    else credits-=10;
  }
  return {free,credits,next:start+(tick+1)*interval};
}

// Render offline, one eighth-note at a time. Keep only the score in draft storage.
export function renderTake({prompt,style,bpm,variation=0,bars=8}){
  if(!Object.hasOwn(sounds,style)||!Number.isInteger(bpm)||bpm<60||bpm>160||![8,16].includes(bars))throw Error('Check tempo and length.');
  const [,root,progression,drive]=sounds[style];
  let seed=variation+17;
  for(const c of prompt)seed=Math.imul(seed^c.charCodeAt(0),16777619);
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const rate=24000,step=Math.round(rate*30/bpm),length=step*8*bars;
  const pcm=new Float32Array(length);
  const tau=Math.PI*2, hz=n=>440*2**((n-69)/12);
  function voice(start,note,duration,level,soft=false){
    const w=tau*hz(note)/rate;
    for(let i=0;i<duration&&start+i<length;i++){
      const envelope=Math.min(1,i/(soft?900:90),(duration-i)/500)*Math.exp(-(soft?1:4)*i/duration);
      pcm[start+i]+=level*envelope*(Math.sin(i*w)+drive*.3*Math.sin(2*i*w));
    }
  }
  const motif=Array.from({length:16},()=>[0,7,12,14,19,7][Math.floor(random()*6)]);
  for(let k=0;k<bars*8;k++){
    const at=k*step, bar=Math.floor(k/8), pos=k%8;
    const base=root+progression[bar%4], third=style==='Solar'?4:3;
    if(!pos)for(const n of [0,third,7])voice(at,base+12+n,step*8,.085,true);
    if(pos===0||pos===4||pos===7)voice(at,base-12,step*(pos===7?1:3),.32);
    if(pos%2===0||random()>.58)voice(at,base+12+motif[k%16],step*2,.17);
    if(bar===0||bar===bars-1)continue;
    for(let i=0;i<step;i++){
      const t=i/rate, noise=random()*2-1;
      if(pos%(style==='Pulse'?2:4)===0)pcm[at+i]+=.46*Math.sin(tau*(49*t+3*(1-Math.exp(-42*t))))*Math.exp(-19*t);
      if(pos%4===2)pcm[at+i]+=.18*noise*Math.exp(-31*t);
      if(pos%2)pcm[at+i]+=.12*noise*Math.exp(-95*t);
    }
  }
  const buffer=new ArrayBuffer(44+length*2),view=new DataView(buffer);
  const label=(offset,s)=>[...s].forEach((c,i)=>view.setUint8(offset+i,c.charCodeAt(0)));
  label(0,'RIFF');label(8,'WAVEfmt ');label(36,'data');
  for(const [offset,value] of [[4,36+length*2],[16,16],[24,rate],[28,rate*2],[40,length*2]])view.setUint32(offset,value,true);
  for(const [offset,value] of [[20,1],[22,1],[32,2],[34,16]])view.setUint16(offset,value,true);
  for(let i=0;i<length;i++)view.setInt16(44+i*2,Math.tanh(pcm[i])*32000*Math.min(1,(length-i)/step),true);
  return buffer;
}
