import {useEffect,useRef,useState} from 'react';
import {Dialog,DialogContent,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {melodyReplyMode,setMelodyReplyMode,prepareLocalMelody,stopLocalMelody} from '@/lib/localMelody';
export default function LocalRepliesDialog({userId,onClose}) {
 const [mode,setMode]=useState(()=>melodyReplyMode(userId)),[busy,setBusy]=useState(false),[progress,setProgress]=useState(0),[error,setError]=useState('');
 const alive=useRef(true),pending=useRef(false),attempt=useRef(0);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;attempt.current++;if(pending.current)stopLocalMelody();};},[]);
 async function enable(){if(pending.current)return;const ticket=++attempt.current;pending.current=true;setBusy(true);setError('');try{await prepareLocalMelody(userId,value=>{if(alive.current&&ticket===attempt.current)setProgress(value.progress);});if(alive.current&&ticket===attempt.current){setMelodyReplyMode(userId,'local');setMode('local');}}catch(e){if(alive.current&&ticket===attempt.current)setError(e.message);}finally{if(ticket===attempt.current){pending.current=false;if(alive.current)setBusy(false);}}}
 function choose(value){attempt.current++;stopLocalMelody();pending.current=false;setBusy(false);setMelodyReplyMode(userId,value);setMode(value);setError('');}
 return <Dialog open onOpenChange={open=>{if(!open)onClose();}}><DialogContent><DialogTitle>MELODY replies</DialogTitle><DialogDescription>Music controls and app guidance work immediately. Choose how longer conversations work on this device.</DialogDescription>
 <p className="text-sm text-muted-foreground">On-device replies download a language model of several hundred MB and use your device’s memory. Your conversation stays on this device during generation. Reply quality and speed depend on the device.</p>
 <button type="button" className="playlist-action" disabled={busy||mode==='local'} onClick={enable}>{mode==='local'?'On-device replies enabled':busy?'Preparing replies…':'Enable on-device replies'}</button>
 {busy&&<><progress className="w-full" aria-label="Preparing on-device replies" max={1} value={progress}/><button type="button" onClick={()=>choose('actions')}>Cancel setup</button></>}
 <button type="button" className="playlist-action" disabled={busy} aria-pressed={mode==='actions'} onClick={()=>choose('actions')}>Music controls and app guidance</button>
 <button type="button" className="playlist-action" disabled={busy} aria-pressed={mode==='cloud'} onClick={()=>choose('cloud')}>Use online replies</button>
 <p className="text-xs text-muted-foreground">Online replies send the relevant question and Public context to the app’s AI service.</p>
 {error&&<p role="alert" className="text-sm">{error}</p>}
 </DialogContent></Dialog>;
}
