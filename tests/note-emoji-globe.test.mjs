import assert from "node:assert/strict";
import fs from "node:fs";
const globe=fs.readFileSync("src/components/profile/EmojiGlobe.jsx","utf8");
const project=new Function(globe.slice(globe.indexOf("function globePoints"),globe.indexOf("export default function"))+";return globePoints")();
for(const count of [0,1,2,7,8,24,100,3000]){
 for(let x=-12;x<=12;x+=.5)for(let y=-12;y<=12;y+=.75){
  const points=project(x,y,count);
  if(!count){assert.equal(points.length,0);continue}
  assert.ok(points.length);
  assert.equal(new Set(points.map(p=>p.index)).size,points.length);
  for(const p of points){assert.ok(p.index>=0&&p.index<count);assert.ok(Math.hypot(p.x,p.y)<=1);}
 }
}
for(let i=0;i<3000;i++)assert.equal(project(i%7,Math.floor(i/7),3000)[0].index,i);
assert.match(fs.readFileSync("src/components/profile/NoteEmojiPicker.jsx","utf8"),/<EmojiGlobe/);
assert.match(fs.readFileSync("src/components/profile/NoteReactions.jsx","utf8"),/<EmojiGlobe/);
assert.match(fs.readFileSync("src/components/moments/HomeMomentBubbles.jsx","utf8"),/size="100%" motion/);
console.log("PASS shared globe projection and full-circle avatars");
