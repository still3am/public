import {normalizeSound,EQ_BANDS,soundActive} from "./playerSound.js";
export function soundControlState(player){
 if(player?.nativeAudioMode)return {allowed:false,reason:"Standard audio is active for playback reliability. Your sound settings are paused."};
 if(player?.pureSuspended)return {allowed:false,reason:"Sound settings are paused while playing on a connected device."};
 if(typeof player?.setSound!=="function")return {allowed:false,reason:"Sound controls are unavailable on this device."};
 return {allowed:true,reason:""};
}
export function pureControlState(player){
 if(player?.nativeAudioMode)return {allowed:false,description:"Paused in Standard audio mode"};
 if(player?.pureSuspended)return {allowed:false,description:"Paused while casting"};
 if(typeof player?.setPureEnabled!=="function")return {allowed:false,description:"Unavailable on this device"};
 return {allowed:true,description:"Automatically adjusts your sound."};
}
export function stageSoundBand(base,index,value){
 const next=normalizeSound(base),numeric=Number(value);
 if(!Number.isInteger(index)||index<0||index>=EQ_BANDS.length||!Number.isFinite(numeric))return next;
 next.bands[index]=Math.max(-6,Math.min(6,Math.round(numeric*2)/2));
 return next;
}
export function sameSound(a,b){
 const x=normalizeSound(a),y=normalizeSound(b);
 return x.louder===y.louder&&x.reduceVocals===y.reduceVocals&&x.bands.every((n,i)=>n===y.bands[i]);
}
export function canResetSound(player){return soundControlState(player).allowed&&soundActive(normalizeSound(player?.sound));}
