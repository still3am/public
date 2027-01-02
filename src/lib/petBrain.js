// Small on-device behavior engine. No AI service, account data, telemetry,
// audio sampling, persistent attention log, or integration-credit requests.
import {legacyPetSeed,petAttentionDelay} from "./publicPet.js";
const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
const safeSeed=(kind,seed)=>typeof seed==="string"&&/^[a-f0-9]{32}$/.test(seed)?seed:legacyPetSeed(kind);
const random=(seed,n,salt=0)=>{let h=(2166136261^Math.imul(n+1,0x9e3779b9)^Math.imul(salt+1,0x85ebca6b))>>>0;for(let i=0;i<seed.length;i++){h=Math.imul(h^seed.charCodeAt(i),16777619)>>>0;h^=h>>>13;}return (h>>>0)/0x100000000;};
const bias={
 cat:[.12,-.09,.07,.04],dog:[.05,.22,.20,.13],rabbit:[.13,.08,.18,-.06],fox:[.23,-.02,.14,.10],penguin:[.02,.16,.04,.08],frog:[.10,.02,.23,.08],turtle:[-.04,.08,-.22,-.04],otter:[.06,.16,.16,.08],redpanda:[.16,.13,.11,.02],owl:[.22,-.02,-.02,.06],hedgehog:[.17,.07,-.10,-.03],axolotl:[.05,.12,.06,.02],dragon:[.14,.02,.23,.16],songbird:[.12,.10,.21,.03],bat:[.24,-.01,.14,.05],butterfly:[.20,.06,.16,-.06],phoenix:[.11,.07,.24,.19],griffin:[.11,.03,.20,.14],unicorn:[.08,.20,.12,.02],triceratops:[.05,.10,.05,.11],wolf:[.15,.07,.18,.14],raccoon:[.28,.04,.12,.12],capybara:[-.05,.20,-.21,-.02],koala:[-.02,.21,-.20,-.02],seal:[.08,.20,.09,.05],octopus:[.27,.03,.10,.09],dolphin:[.16,.21,.22,.10],seahorse:[.13,.07,-.10,-.01],kitsune:[.28,.01,.16,.19],pegasus:[.12,.10,.22,.16],spiritdeer:[.19,.13,.02,.03],celestialserpent:[.24,.02,.17,.14]};
export function createPetMind(kind,seed){
 const dna=safeSeed(kind,seed),offset=bias[kind]||[0,0,0,0];
 const trait=i=>clamp(.25+random(dna,0,i)*.50+offset[i],.12,.96);
 const personality=Object.freeze({curiosity:trait(0),affection:trait(1),energy:trait(2),boldness:trait(3)});
 return {kind,seed:dna,personality,energy:.45+personality.energy*.45,curiosity:.35+personality.curiosity*.5,affection:.25+personality.affection*.45,turn:0,lastAction:"none",repeat:0,recent:"none",recentTicks:0};
}
export function noticePetMind(mind,event){
 const changes={tap:[-.015,.12,.07],double:[-.06,.14,.09],hold:[.07,.01,.25],drag:[-.04,.19,.04],music:[.16,.07,.05],snow:[.08,.25,.04],wake:[.12,.04,.02]};
 const d=changes[event];if(!d)return mind;
 return {...mind,energy:clamp(mind.energy+d[0]),curiosity:clamp(mind.curiosity+d[1]),affection:clamp(mind.affection+d[2]),recent:event,recentTicks:2};
}
const reactions={explore:"play",inspect:"curious",play:"play",affection:"love",celebrate:"celebrate",dance:"dance",settle:null,wiggle:"wiggle"};
export function decidePetMind(mind,{listening=false,surface="dock",snow=false}={}){
 const {personality:p}=mind,energy=clamp(mind.energy+.06),curiosity=clamp(mind.curiosity+.055),affection=clamp(mind.affection+.035),recent=mind.recentTicks>0?mind.recent:"none";
 const weights={
  explore:(surface==="habitat"?1.5:.55)+curiosity*1.6+(recent==="drag"?.7:0),
  inspect:.55+curiosity*p.curiosity*2+(snow||recent==="snow"?1.8:0),
  play:.28+energy*p.energy*2+(recent==="tap"?.6:0),
  affection:.32+affection*p.affection*2.5+(recent==="hold"?1.2:0),
  celebrate:.18+energy*p.boldness*1.1+(recent==="double"?.9:0),
  dance:listening?1.1+p.energy*1.4+(recent==="music"?1.6:0):0,
  wiggle:.3+energy*(1-p.boldness)*1.2,
  settle:.18+(1-energy)*.8+(recent==="drag"?.15:0)
 };
 // Avoid mechanical repetition: one previous action can repeat at a low
 // chance, but the same autonomous decision never occurs three times in a row.
 if(weights[mind.lastAction]!=null)weights[mind.lastAction]*=mind.repeat>=2?0:.18;
 const entries=Object.entries(weights).filter(([,w])=>w>0),total=entries.reduce((n,[,w])=>n+w,0);
 let roll=random(mind.seed,mind.turn,7)*total,action=entries.at(-1)[0];for(const [k,w] of entries){roll-=w;if(roll<0){action=k;break;}}
 const cost={explore:.085,inspect:.025,play:.14,affection:-.025,celebrate:.14,dance:.11,wiggle:.04,settle:-.16}[action];
 const next={...mind,energy:clamp(energy-cost),curiosity:clamp(curiosity-(action==="inspect"?.18:action==="explore"?.12:.025)),affection:clamp(affection-(action==="affection"?.16:0)),turn:mind.turn+1,lastAction:action,repeat:action===mind.lastAction?mind.repeat+1:1,recentTicks:Math.max(0,mind.recentTicks-1)};
 const target={u:.12+random(mind.seed,mind.turn,9)*.76,v:.14+random(mind.seed,mind.turn,10)*.72};
 return {mind:next,action,reaction:action==="explore"&&surface==="habitat"?null:reactions[action],target};
}
export function petMindDelay(mind,{listening=false,surface="dock"}={}){
 const base=petAttentionDelay(mind.seed,mind.turn,listening);
 const adjustment=(.5-mind.personality.energy)*5500+(1-mind.energy)*1800;
 if(surface==="habitat")return Math.round(clamp(base*.62+adjustment,10000,20000));
 return Math.round(clamp(base+adjustment,listening?46000:16000,listening?64000:30000));
}
// Session-local shared temperament/mood by random pet identity, so opening its
// habitat doesn't reset its behavior. Bounded cache, never stored or sent.
const minds=new Map();
const keyFor=(kind,seed)=>kind+":"+safeSeed(kind,seed);
function saveMind(key,value){minds.delete(key);minds.set(key,value);while(minds.size>8)minds.delete(minds.keys().next().value);return value;}
export function getPetMind(kind,seed){const key=keyFor(kind,seed);return minds.has(key)?minds.get(key):saveMind(key,createPetMind(kind,seed));}
export function reactPetMind(kind,seed,event){return saveMind(keyFor(kind,seed),noticePetMind(getPetMind(kind,seed),event));}
export function choosePetMind(kind,seed,context){const result=decidePetMind(getPetMind(kind,seed),context);saveMind(keyFor(kind,seed),result.mind);return result;}
