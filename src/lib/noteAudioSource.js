// A feed Note already passed the public catalog and block checks. Only play its
// existing public stream directly; protected audio still needs an authorized lookup.
export function momentNoteStream(song,{reelSource=false,forceFresh=false}={}){
 if(!reelSource||forceFresh||!song?.id||song._private_audio||song.audio_file_uri||typeof song.audio_url!=='string')return '';
 try{
  const url=new URL(song.audio_url);
  if(url.protocol==='https:'&&!url.username&&!url.password)return url.href;
 }catch{}
 return '';
}
