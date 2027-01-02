// A lightweight, account-specific companion. No integration or media calls.
export const PET_EVENT="public:pet:change";
export const PET_DEFAULT="Midnight";
export const PET_KINDS=Object.freeze({cat:{name:"Midnight",label:"Cat",accent:"#bfdc91"},rabbit:{name:"Mochi",label:"Rabbit",accent:"#eab4ba"},fox:{name:"Ember",label:"Fox",accent:"#e8a77d"},dog:{name:"Biscuit",label:"Dog",accent:"#e5c599"},penguin:{name:"Pebble",label:"Penguin",accent:"#b6d6ee"},frog:{name:"Sprout",label:"Frog",accent:"#a6dfa0"},turtle:{name:"Shelly",label:"Turtle",accent:"#c0d090"},otter:{name:"River",label:"Otter",accent:"#b7a8e8"},redpanda:{name:"Maple",label:"Red panda",accent:"#e3a177"},owl:{name:"Luna",label:"Owl",accent:"#c5c9ed"},hedgehog:{name:"Hazel",label:"Hedgehog",accent:"#d5ae89"},axolotl:{name:"Bubble",label:"Axolotl",accent:"#f0a7c9"},dragon:{name:"Emberwing",label:"Dragon",accent:"#a0df94"},songbird:{name:"Echo",label:"Songbird",accent:"#91b8ea"},bat:{name:"Nyx",label:"Bat",accent:"#b7a3de"},butterfly:{name:"Bloom",label:"Butterfly",accent:"#edb14f"},phoenix:{name:"Sol",label:"Phoenix",accent:"#ffbb6a"},griffin:{name:"Gryff",label:"Griffin",accent:"#e8cc9a"},unicorn:{name:"Stardust",label:"Unicorn",accent:"#d3b4fc"},triceratops:{name:"Taro",label:"Triceratops",accent:"#97d4cb"},wolf:{"name":"Ash","label":"Wolf","accent":"#a8b8ce"},raccoon:{"name":"Bandit","label":"Raccoon","accent":"#adbed1"},capybara:{"name":"Coco","label":"Capybara","accent":"#d5aa83"},koala:{"name":"Gumdrop","label":"Koala","accent":"#9ebbc5"},seal:{"name":"Pearl","label":"Seal","accent":"#b2dbe5"},octopus:{"name":"Inky","label":"Octopus","accent":"#ee99b3"},dolphin:{"name":"Splash","label":"Dolphin","accent":"#93c7e9"},seahorse:{"name":"Coral","label":"Seahorse","accent":"#eac082"},kitsune:{"name":"Yuki","label":"Kitsune","accent":"#e7a9bf"},pegasus:{"name":"Nimbus","label":"Pegasus","accent":"#b3d7f5"},spiritdeer:{"name":"Willow","label":"Spirit deer","accent":"#a9e8ba"},celestialserpent:{"name":"Cosmo","label":"Celestial serpent","accent":"#b7b3ff"},orbit:{name:"Orbit",label:"Spirit",accent:"#9fcdfc"}});
export const petKey=uid=>typeof uid==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(uid)?"public:pet:v1:"+uid:null;
export const selectablePetKinds=Object.freeze(["cat","rabbit","fox","dog","penguin","frog","turtle","otter","redpanda","owl","hedgehog","axolotl","dragon","songbird","bat","butterfly","phoenix","griffin","unicorn","triceratops","wolf","raccoon","capybara","koala","seal","octopus","dolphin","seahorse","kitsune","pegasus","spiritdeer","celestialserpent"]);
// Rarity is derived from the hatched species, never an extra mutable account field.
// No purchasable rolls, no preview before hatching. Every egg is the same.
export const PET_RARITY_TIERS=Object.freeze([{"id":"basic","label":"Basic","color":"#a4adb9","weight":45,"kinds":["cat","rabbit","dog","frog","turtle","penguin","capybara","seal"]},{"id":"uncommon","label":"Uncommon","color":"#7cc897","weight":28,"kinds":["fox","otter","raccoon","koala","hedgehog","songbird","octopus","seahorse"]},{"id":"rare","label":"Rare","color":"#7eb6ff","weight":17,"kinds":["redpanda","owl","axolotl","bat","butterfly","wolf","dolphin"]},{"id":"epic","label":"Epic","color":"#c6a0fb","weight":8,"kinds":["griffin","unicorn","triceratops","pegasus","spiritdeer"]},{"id":"legendary","label":"Legendary","color":"#f6c86b","weight":2,"kinds":["dragon","phoenix","kitsune","celestialserpent"]}].map(t=>Object.freeze({...t,kinds:Object.freeze(t.kinds)})));
const tierByKind=Object.freeze(Object.fromEntries(PET_RARITY_TIERS.flatMap(t=>t.kinds.map(k=>[k,t]))));
export const petRarity=kind=>tierByKind[kind]||Object.freeze({id:"legacy",label:"Legacy",color:"#9fcdfc",weight:0,kinds:[]});
const validSeed=value=>typeof value==="string"&&/^[a-f0-9]{32}$/.test(value);
export function newPetSeed(){
 const bytes=new Uint8Array(16);
 if(globalThis.crypto?.getRandomValues)globalThis.crypto.getRandomValues(bytes);
 else for(let i=0;i<bytes.length;i++)bytes[i]=Math.floor(Math.random()*256);
 return Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
}
// Old pre-DNA pets retain their species/name and receive a stable local
// appearance. The account ID is never printed, transmitted or stored here.
export function legacyPetSeed(uid){
 const s=String(uid||"local");return [0,1,2,3].map(salt=>{
  let x=(2166136261^(salt*0x9e3779b9))>>>0;
  for(let i=0;i<s.length;i++){x=Math.imul(x^s.charCodeAt(i),16777619)>>>0;x=(x^(x>>>13))>>>0;}
  return x.toString(16).padStart(8,"0");
 }).join("");
}
export function normalizePet(raw,fallbackSeed=legacyPetSeed("local")){
 try{
  const data=typeof raw==="string"?JSON.parse(raw):raw;
  if(!data||!Object.hasOwn(PET_KINDS,data.kind)||data.hatched!==true)return null;
  return {kind:data.kind,hatched:true,seed:validSeed(data.seed)?data.seed:fallbackSeed,name:(typeof data.name==="string"?data.name.trim().slice(0,24):"")||PET_KINDS[data.kind].name,visible:data.visible!==false};
 }catch{return null;}
}
export function hatchPet(name,kind="cat",seed=newPetSeed()){return normalizePet({kind,hatched:true,name,seed,visible:true});}
// All eggs look identical. Species, color and traits are chosen only at hatch.
export function hatchMysteryPet(seed=newPetSeed()){
 const safe=validSeed(seed)?seed:newPetSeed();
 const roll=parseInt(safe.slice(0,8),16)/0x100000000*100;
 const choice=parseInt(safe.slice(8,16),16)/0x100000000;
 let threshold=0;const tier=PET_RARITY_TIERS.find(t=>roll<(threshold+=t.weight))||PET_RARITY_TIERS.at(-1);
 const kind=tier.kinds[Math.floor(choice*tier.kinds.length)];
 return hatchPet(undefined,kind,safe);
}
const coats=[
 ["#252a39","#404b62","#151b2a","#68768c"],
 ["#74889b","#aabcc9","#445668","#d7e5ea"],
 ["#b28162","#dba985","#75513d","#f3d6b7"],
 ["#826f9c","#b6a6d2","#4b4269","#dfd2f0"],
 ["#6b9b90","#9bd1b9","#375b5b","#def0d8"],
 ["#d2c5b1","#f8e6d1","#827e8a","#fff3e3"],
 ["#3e5893","#6e92cb","#283663","#c2def2"],
 ["#aa526e","#db92ad","#69394f","#f5cad8"],
 ["#b56a36","#e8a25d","#78462d","#ffddad"],
 ["#715e59","#ad9385","#3b3034","#e7cbb4"],
 ["#65748d","#9aa8d6","#374460","#dce7f8"],
 ["#7b8251","#b2bd76","#4b5531","#e4ebaf"]
];
const eyes=["#bcf47a","#ffd77d","#84eff9","#e6a2ff","#ff9ba9","#91b8ff","#f2f4e9","#71ebbd"];
export function petTraits(kind,seed){
 const bytes=Array.from({length:16},(_,i)=>parseInt((validSeed(seed)?seed:legacyPetSeed(kind)).slice(i*2,i*2+2),16));
 const offset=({cat:0,rabbit:3,fox:7,dog:9,penguin:1,frog:4,turtle:11,otter:2,redpanda:8,owl:1,hedgehog:9,axolotl:7,dragon:4,songbird:6,bat:3,butterfly:8,phoenix:8,griffin:2,unicorn:3,triceratops:4,wolf:1,raccoon:10,capybara:2,koala:5,seal:1,octopus:7,dolphin:6,seahorse:8,kitsune:5,pegasus:6,spiritdeer:4,celestialserpent:3,orbit:6})[kind]??0;
 const [fur,light,shade,cream]=coats[(bytes[0]+offset)%coats.length];
 const signature=bytes.slice(6).map(b=>b.toString(16).padStart(2,"0")).join("");
 const marks=[];for(let i=0;i<64;i++)if(bytes[6+(i>>3)]&(1<<(i&7)))marks.push({x:i%8,y:i>>3,bright:((bytes[14]>>(i%8))&1)===1});
 return {fur,light,shade,cream,eye:eyes[bytes[1]%eyes.length],otherEye:eyes[(bytes[1]+(bytes[2]%4===0?bytes[3]%7+1:0))%eyes.length],ear:bytes[2]%3,face:bytes[3]%4,accessory:bytes[4]%5,tail:bytes[5]%3,signature,marks};
}
export const PET_SIZE=44;
const validRect=r=>r&&[r.left,r.right,r.top,r.bottom].every(Number.isFinite)&&r.right>r.left&&r.bottom>r.top;
const intersects=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
// A single runway along the exposed dock rim. Obstacles split it into safe
// intervals; use the longest one. No space -> no pet, never block playback.
export function petRunway(dock,edge,viewport,obstacles=[]){
 if(!validRect(dock)||!viewport||![viewport.width,viewport.height].every(Number.isFinite))return null;
 if(!["top","bottom","left","right"].includes(edge))return null;
 const S=PET_SIZE,vertical=edge==="left"||edge==="right",limit=vertical?viewport.height:viewport.width;
 const cross=edge==="bottom"?dock.top-S:edge==="top"?dock.bottom:edge==="left"?dock.right:dock.left-S;
 const crossLimit=vertical?viewport.width:viewport.height;
 if(cross<0||cross+S>crossLimit)return null;
 const start=Math.max(2,vertical?dock.top:dock.left),end=Math.min(limit-2,vertical?dock.bottom:dock.right);
 if(end-start<S)return null;
 let intervals=[[start,end]];
 for(const b of obstacles){
  if(!validRect(b))continue;
  const strip=vertical?{left:cross,right:cross+S,top:start,bottom:end}:{left:start,right:end,top:cross,bottom:cross+S};
  if(!intersects(strip,b))continue;
  const lower=vertical?b.top:b.left,upper=vertical?b.bottom:b.right;
  intervals=intervals.flatMap(([a,z])=>upper<=a||lower>=z?[[a,z]]:[[a,Math.min(z,lower-2)],[Math.max(a,upper+2),z]].filter(([x,y])=>y-x>=S));
 }
 const best=intervals.sort((a,b)=>(b[1]-b[0])-(a[1]-a[0]))[0];
 if(!best)return null;
 const [a,z]=best;
 return {x:vertical?cross:a,y:vertical?a:cross,travel:Math.max(0,z-a-S),vertical,angle:edge==="top"?180:edge==="left"?90:edge==="right"?-90:0};
}

// Grab/drag never leaves the measured runway or covers navigation. On release,
// restart the existing patrol at the matching phase rather than jumping back.
export function petDragPosition(origin,delta,travel){
 if(![origin,delta,travel].every(Number.isFinite))return 0;
 return Math.max(0,Math.min(Math.max(0,travel),origin+delta));
}
export function petPatrolDelay(position,travel,direction=1,seconds=27){
 if(!Number.isFinite(travel)||travel<=0)return 0;
 const progress=petDragPosition(position,0,travel)/travel;
 const fraction=direction<0 ? .58+.32*(1-progress):.08+.32*progress;
 return -(Number.isFinite(seconds)&&seconds>=18&&seconds<=55?seconds:27)*fraction;
}

// Reactions are deliberately local, deterministic and bounded. Each companion
// has its own order of playful gestures; no microphone or audio analysis.
export function petReaction(seed,count=0,intent="tap",listening=false){
 if(intent==="hold")return "love";
 if(intent==="drag")return "land";
 if(intent==="music")return "dance";
 if(intent==="double")return "celebrate";
 const n=Number.isFinite(count)?Math.max(0,Math.floor(count)):0;
 const offset=parseInt((validSeed(seed)?seed:legacyPetSeed("local")).slice(16,18),16)%3;
 return (listening?["dance","curious","play"]:["play","curious","wiggle"])[(n+offset)%3];
}
export function petTapIntent(previous,now){
 return Number.isFinite(previous)&&previous>0&&Number.isFinite(now)&&now>=previous&&now-previous<=350?"double":"tap";
}

// Quiet-time varies by pet, not by any user tracking. Pause at the
// current location when the music is off and no one is playing with it.
export function petRestDelay(seed){
 const offset=parseInt((validSeed(seed)?seed:legacyPetSeed("local")).slice(20,22),16);
 return 240000+Math.round(offset/255*120000);
}
export function petPlaybackChanged(before,after){
 if(!after?.listening||!after.trackId)return false;
 return !before?.listening||before.trackId!==after.trackId;
}

// Individual locomotion: even members of the same species have slightly
// different pacing, while the measured trail and drag release stay aligned.
export function petPatrolSeconds(kind,seed){
 const base=({cat:29,rabbit:22,fox:24,dog:25,penguin:34,frog:23,turtle:43,otter:28,redpanda:26,owl:33,hedgehog:35,axolotl:31,dragon:27,songbird:23,bat:24,butterfly:30,phoenix:24,griffin:28,unicorn:22,triceratops:37,wolf:23,raccoon:26,capybara:45,koala:47,seal:35,octopus:36,dolphin:26,seahorse:40,kitsune:24,pegasus:22,spiritdeer:31,celestialserpent:32,orbit:32})[kind]||29;
 const dna=parseInt((validSeed(seed)?seed:legacyPetSeed(kind)).slice(22,24),16);
 return Math.round((base+(dna/255-.5)*4)*10)/10;
}

const revealCounts=Object.freeze({basic:4,uncommon:6,rare:8,epic:10,legendary:14,legacy:4});
export function petRevealPattern(kind){
 const t=petRarity(kind),count=revealCounts[t.id]||4;
 return {id:t.id,color:t.color,count,duration:count>8?1320:1050};
}

const attentionProfiles={
 cat:["curious","love","wiggle","play"],dog:["love","play","celebrate","curious"],rabbit:["play","curious","love","wiggle"],fox:["curious","play","wiggle","celebrate"],penguin:["wiggle","love","play","curious"],frog:["play","celebrate","curious","wiggle"],turtle:["curious","love","play","wiggle"],otter:["play","love","wiggle","celebrate"],
 redpanda:["play","curious","celebrate","love"],owl:["curious","play","wiggle","love"],hedgehog:["curious","play","love","wiggle"],axolotl:["wiggle","love","curious","play"],dragon:["celebrate","play","curious","wiggle"],songbird:["play","curious","celebrate","love"],bat:["curious","wiggle","play","celebrate"],butterfly:["wiggle","play","love","celebrate"],phoenix:["celebrate","play","love","curious"],griffin:["play","curious","celebrate","wiggle"],unicorn:["love","play","celebrate","wiggle"],triceratops:["play","wiggle","curious","love"],
 wolf:["play","curious","wiggle","celebrate"],raccoon:["curious","play","wiggle","love"],capybara:["love","curious","wiggle","play"],koala:["love","curious","play","celebrate"],seal:["play","love","celebrate","wiggle"],octopus:["wiggle","curious","play","love"],dolphin:["celebrate","play","love","curious"],seahorse:["wiggle","love","curious","play"],kitsune:["curious","celebrate","wiggle","play"],pegasus:["play","celebrate","love","curious"],spiritdeer:["curious","love","play","wiggle"],celestialserpent:["wiggle","celebrate","curious","play"]};
export function petAttentionDelay(seed,count=0,listening=false){
 const bytes=validSeed(seed)?seed:legacyPetSeed("local"),n=Math.max(0,Number.isFinite(count)?Math.floor(count):0),offset=parseInt(bytes.slice((n%16)*2,(n%16)*2+2),16)/255;
 return listening?46000+Math.round(offset*18000):16000+Math.round(offset*14000);
}
export function petAttentionReaction(kind,seed,count=0,listening=false){
 const pool=listening?["dance","love","curious","play"]:attentionProfiles[kind]||["curious","love","play","wiggle"];
 const offset=parseInt((validSeed(seed)?seed:legacyPetSeed(kind)).slice(12,14),16);
 return pool[(offset+Math.max(0,Number.isFinite(count)?Math.floor(count):0))%pool.length];
}
export const PET_BRIEF_NAP_MS=5500;
