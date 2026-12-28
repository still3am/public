import {NOTE_EMOJIS} from "@/lib/noteEmojis";
const recentKey="public:note-recent-emojis";
const catalogValues=new Set(NOTE_EMOJIS.map(row=>row[0]));
function readRecent(){try{const saved=JSON.parse(localStorage.getItem(recentKey)||"[]");return Array.isArray(saved)?saved.filter(value=>catalogValues.has(value)).slice(0,12):[];}catch{return [];}}
// Emoji 17.0. Keep the eight new designs ahead of their variant families.
const latest=["🫪","🫯","🫈","🧑‍🩰","🫍","🛘","🪊","🪎"];
const aliases=["distorted face panic shocked","fight cloud brawl","hairy creature bigfoot yeti sasquatch","ballet dancer ballerina","orca killer whale","landslide avalanche rocks","trombone brass jazz","treasure chest gold loot"];
const byGlyph=new Map(NOTE_EMOJIS.map(row=>[row[0],row]));
const additions=NOTE_EMOJIS.filter(([glyph,label])=>!latest.includes(glyph)&&/[🏻-🏿]/u.test(glyph)&&/ballet dancer|bunny ears|wrestling/i.test(label));
export const newEmojiRows=[...latest.map(g=>byGlyph.get(g)).filter(Boolean),...additions];
export function emojiMatch([glyph,label,category],term){
 if(["new","apple","ios","ios 26.4"].includes(term))return latest.includes(glyph)||(/[🏻-🏿]/u.test(glyph)&&/ballet dancer|bunny ears|wrestling/i.test(label));
 const index=latest.indexOf(glyph);
 const keywords=index<0?"":aliases[index]+" apple new ios";
 return glyph.includes(term)||term.split(/\s+/).every(word=>(label+" "+category+" "+keywords).toLowerCase().includes(word));
}
export function recentRows(){return readRecent().map(g=>byGlyph.get(g)).filter(Boolean)}
export function rememberEmoji(glyph){
 if(!catalogValues.has(glyph))return;
 try{localStorage.setItem(recentKey,JSON.stringify([glyph,...readRecent().filter(g=>g!==glyph)].slice(0,12)))}catch{}
}
