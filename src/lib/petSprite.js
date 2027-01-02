// Original, generated PUBLIC digital companion atlas (three species,
// three poses). All variant colors derive from the existing private pet DNA.
import {petTraits} from "./publicPet.js";
export const PET_ATLAS_URL="https://media.base44.com/images/public/6a5676aa61ea8a51237aa4ee/364f7c26725a7daee0366db104c03f57_public-digital-pet-sprite-atlas-v1.png";
export const PET_ATLAS_SIZE=1254;
export const PET_CELL=418;
const cols={cat:0,rabbit:1,fox:2};
// Bounds are measured in the delivered atlas. Alignment keeps all paws on
// the glass at the same baseline, including curled sleeping poses.
const bounds=[
 [[55,79,380,414],[86,28,340,413],[23,40,377,414]],
 [[38,78,392,408],[62,26,355,405],[2,41,391,409]],
 [[21,101,385,347],[30,103,366,337],[5,64,394,366]]
];
const eyes=[
 [[[312,181,327,215],[364,177,374,210]],[[693,200,709,234],[744,198,753,229]],[[1147,180,1162,210],[1197,178,1205,208]]],
 [[[322,597,339,631],[375,586,386,618]],[[704,610,722,642],[755,603,767,633]],[[1163,598,1179,628],[1211,590,1220,617]]],
 [[[282,1095,318,1111],[351,1092,370,1108]],[[705,1109,737,1119],[766,1094,781,1109]],[[1152,1094,1183,1105],[1214,1083,1226,1098]]]
];
export const supportedSprite=kind=>Object.hasOwn(cols,kind);
export function spritePose(kind,row){
 const col=cols[kind];
 if(!Number.isInteger(col)||!Number.isInteger(row)||row<0||row>2)return null;
 const x=col*PET_CELL,y=row*PET_CELL,b=bounds[row][col];
 const rects=eyes[row][col].map(([l,t,r,bm])=>({x:l-x-3,y:t-y-3,width:r-l+6,height:bm-t+6}));
 const marks=row===2?{x:110,y:230}:row===1?{x:158,y:267}:{x:162,y:270};
 return {x,y,offsetX:Math.round(PET_CELL/2-(b[0]+b[2])/2),offsetY:415-b[3],rects,marks};
}
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
export function spriteColorDesign(kind,seed){
 const t=petTraits(kind,seed),factor=rgb(t.fur).map(v=>(.30+1.15*v).toFixed(3));
 return {
  // RGB multiply keeps the metallic highlights, shading and black visor.
  matrix:`${factor[0]} 0 0 0 0 0 ${factor[1]} 0 0 0 0 0 ${factor[2]} 0 0 0 0 0 1 0`,
  eye:t.eye,otherEye:t.otherEye,marks:t.marks,signature:t.signature
 };
}
export function ledMatrix(hex){
 const [r,g,b]=rgb(hex).map(v=>v.toFixed(3));
 // Only the bright original LED is tinted, not the neighboring black visor.
 return `0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} 1.8 1.8 1.8 0 -4.2`;
}
