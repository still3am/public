// Original pixel-art PUBLIC companion sheets: thirty-two species, three poses.
// No per-pet generation or runtime integration requests. DNA remains the same.
import {petTraits} from "./publicPet.js";
export const PET_ATLAS_URLS=["https://media.base44.com/images/public/6a5676aa61ea8a51237aa4ee/df55fd12d345037f24e360f0438bd2f0_public-pixel-pets-land-v1.png","https://media.base44.com/images/public/6a5676aa61ea8a51237aa4ee/de191459509b3b5e74739fd6f4855fd2_public-pixel-pets-water-v1.png","https://media.base44.com/images/public/6a5676aa61ea8a51237aa4ee/6243af68c01e6d0cf68f500cffbfc7bd_public-pixel-pets-forest-v1.png","https://media.base44.com/images/public/6a5676aa61ea8a51237aa4ee/556c970dc1969c13636ba561820b960b_public-pixel-pets-sky-v1.png","https://media.base44.com/images/public/6a5676aa61ea8a51237aa4ee/5aaf4f767b0760dd20e7e088dca7f618_public-pixel-pets-mythic-v1.png","https://media.base44.com/images/public/6a5676aa61ea8a51237aa4ee/fdc2bc116efea5c6d4e0e548ec806016_public-pixel-pets-wild-v1.png","https://media.base44.com/images/public/6a5676aa61ea8a51237aa4ee/89b3343ce486ba92188edfb4043e75a9_public-pixel-pets-ocean-v1.png","https://media.base44.com/images/public/6a5676aa61ea8a51237aa4ee/42c34d0046e56c0ba469f871de37de61_public-pixel-pets-legend-v1.png"];
export const PET_ATLAS_WIDTH=1448,PET_ATLAS_HEIGHT=1086,PET_CELL=362;
const species={cat:[0,0],rabbit:[0,1],fox:[0,2],dog:[0,3],penguin:[1,0],frog:[1,1],turtle:[1,2],otter:[1,3],redpanda:[2,0],owl:[2,1],hedgehog:[2,2],axolotl:[2,3],dragon:[3,0],songbird:[3,1],bat:[3,2],butterfly:[3,3],phoenix:[4,0],griffin:[4,1],unicorn:[4,2],triceratops:[4,3],wolf:[5,0],raccoon:[5,1],capybara:[5,2],koala:[5,3],seal:[6,0],octopus:[6,1],dolphin:[6,2],seahorse:[6,3],kitsune:[7,0],pegasus:[7,1],spiritdeer:[7,2],celestialserpent:[7,3]};
// Exact alpha-component bounds, measured from the delivered source atlas.
// Crop each individual creature (not a guessed uniform grid) so no adjacent
// animal fragments can appear even where the artist crossed a cell boundary.
const bounds=[[[[42,82,353,350],[419,55,666,350],[721,70,1043,350],[1103,80,1407,349]],[[30,66,354,334],[406,46,673,333],[708,54,1054,333],[1096,71,1424,334]],[[39,86,353,281],[388,67,681,265],[723,58,1054,275],[1094,93,1422,272]]],[[[74,66,319,351],[402,137,664,347],[729,151,1032,346],[1053,91,1432,347]],[[47,60,313,340],[375,115,662,340],[725,133,1028,340],[1055,82,1432,340]],[[44,119,306,308],[378,145,664,312],[724,125,1022,309],[1073,126,1412,307]]],[[[27,52,373,331],[421,59,689,331],[750,75,1049,330],[1090,68,1434,331]],[[18,40,373,322],[397,46,721,317],[746,74,1049,321],[1079,69,1438,331]],[[18,69,368,298],[406,69,699,296],[741,69,1043,296],[1078,78,1434,292]]],[[[44,19,328,326],[397,70,683,322],[772,24,1036,326],[1117,48,1427,315]],[[17,28,366,314],[387,46,707,302],[716,46,1091,284],[1115,60,1431,296]],[[26,82,327,277],[402,89,678,272],[752,66,1053,281],[1108,103,1404,268]]],[[[23,26,317,337],[389,35,691,326],[748,23,1066,333],[1110,42,1419,326]],[[17,12,354,354],[381,13,717,341],[741,20,1066,343],[1110,54,1418,333]],[[21,62,337,317],[386,75,696,297],[740,70,1056,293],[1100,71,1415,283]]],[[[28,19,350,356],[386,52,718,356],[754,57,1080,356],[1127,31,1426,356]],[[17,46,352,345],[378,88,716,335],[726,122,1093,331],[1126,35,1421,347]],[[16,68,344,303],[379,88,710,302],[733,104,1084,291],[1105,73,1433,298]]],[[[12,51,345,328],[391,38,709,336],[740,46,1079,328],[1171,9,1393,341]],[[15,47,344,299],[378,39,708,308],[740,19,1085,313],[1166,10,1422,327]],[[15,94,354,302],[378,53,713,319],[733,61,1076,306],[1150,14,1368,323]]],[[[15,61,339,357],[387,63,696,356],[790,19,1031,354],[1102,55,1424,360]],[[10,48,353,349],[380,37,703,341],[755,11,1042,333],[1090,49,1425,348]],[[15,62,349,333],[375,96,706,314],[741,39,1052,298],[1098,77,1430,330]]]];
const eyes=[[[[[249,163,272,198],[303,161,321,193]],[[579,181,603,214],[633,181,650,209]],[[960,169,985,199],[1014,165,1029,194]],[[1305,138,1330,171],[1357,130,1377,161]]],[[[251,529,273,562],[306,523,324,555]],[[584,518,609,550],[641,517,656,546]],[[973,516,997,545],[1023,511,1037,539]],[[1307,490,1334,522],[1361,480,1379,508]]]],[[[[217,141,241,179],[279,131,294,162]],[[538,155,580,206],[625,147,660,187]],[[959,187,984,219],[1011,180,1028,205]],[[1317,140,1344,174],[1383,127,1396,159]]],[[[217,496,241,530],[276,480,294,513]],[[538,497,579,543],[624,490,657,525]],[[954,533,979,566],[1009,521,1028,548]],[[1317,488,1342,521],[1383,476,1397,509]]]],[[[[263,153,299,190],[325,143,350,175]],[[544,122,598,173],[635,120,663,166]],[[930,188,966,227],[1004,180,1029,212]],[[1301,157,1344,201],[1384,149,1408,184]]],[[[268,509,302,544],[329,497,350,530]],[[553,470,600,515],[642,464,670,508]],[[941,554,976,593],[1012,548,1038,576]],[[1305,534,1347,573],[1387,524,1415,556]]]],[[[[218,100,272,151]],[[567,125,622,172]],[[916,150,965,203],[995,145,1020,189]],[[1314,185,1360,232],[1377,183,1397,219]]],[[[215,460,259,498],[280,455,293,480]],[[555,476,595,519]],[[909,500,946,540],[970,497,988,525]],[[1284,514,1322,552],[1338,511,1358,543]]]],[[[[224,120,273,162]],[[586,104,630,150]],[[951,110,1000,158]],[[1304,144,1354,196]]],[[[220,449,260,487]],[[588,460,625,500]],[[953,456,991,490]],[[1308,502,1355,548]]]],[[[[241,129,274,165],[306,120,323,147]],[[609,143,642,176],[666,139,685,162]],[[945,118,978,150]],[[1273,137,1304,174],[1357,130,1378,157]]],[[[251,505,284,542],[308,491,326,516]],[[611,536,645,568],[668,523,692,549]],[],[]]],[[[[209,110,247,152],[285,94,315,129]],[[530,137,570,181],[609,120,638,158]],[[954,122,995,163]],[[1293,81,1328,117]]],[[[218,462,253,503],[286,447,316,481]],[[534,473,577,514],[606,452,636,487]],[[965,439,1001,468]],[[1323,430,1360,467]]]],[[[[268,152,300,180]],[[624,139,652,169]],[[962,134,993,165]],[[1323,150,1360,180]]],[[[287,524,320,553]],[[639,478,667,507]],[[968,473,1000,503]],[[1351,479,1385,509]]]]];
export const supportedSprite=kind=>Object.hasOwn(species,kind);
export function spritePose(kind,row){
 const pair=species[kind];if(!pair||!Number.isInteger(row)||row<0||row>2)return null;
 const [sheet,col]=pair,[l,t,r,b]=bounds[sheet][row][col],top=t+row*PET_CELL,bottom=b+row*PET_CELL;
 const x=Math.max(0,l-4),y=Math.max(0,top-4),right=Math.min(PET_ATLAS_WIDTH,r+4),lower=Math.min(PET_ATLAS_HEIGHT,bottom+4);
 const rects=row===2?[]:eyes[sheet][row][col].map(([a,c,d,e])=>({x:a,y:c,width:d-a,height:e-c}));
 return {sheet,url:PET_ATLAS_URLS[sheet],x,y,width:right-x,height:lower-y,offsetX:Math.round(PET_CELL/2-(l+r)/2),offsetY:358-bottom,rects,marks:{x:Math.round(l+(r-l)*.35),y:Math.round(top+(bottom-top)*.70)}};
}
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
export function spriteColorDesign(kind,seed){
 const t=petTraits(kind,seed),target=rgb(t.fur);
 // Mix original color with luminance-tinted DNA so individual colors change
 // while highlights, pixel outlines, creature identity and dark pupils stay.
 const luma=[.2126,.7152,.0722],rows=target.map((v,i)=>[...luma.map((l,j)=>(l*(.28+v*.68)+(j===i ? .57 : 0)).toFixed(3)),0,0].join(" "));
 return {matrix:rows.join(" ")+" 0 0 0 1 0",eye:t.eye,otherEye:t.otherEye,marks:t.marks,signature:t.signature};
}
export function ledMatrix(hex){
 const [r,g,b]=rgb(hex).map(v=>v.toFixed(3));
 // Recolor just the highlighted iris pixels, preserving dark outlines.
 return `0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} 1.2 1.2 1.2 0 -.8`;
}

/* The rendered texture is a single native 362×362 raster, never an SVG
 * containing the complete atlas. Crop before coloring, so WebKit cannot
 * composite an offscreen pose into the pet dialog. */
export function spriteFrameGeometry(pose){
 if(!pose||!Number.isFinite(pose.x)||!Number.isFinite(pose.y))return null;
 return {sx:pose.x,sy:pose.y,sw:pose.width,sh:pose.height,dx:pose.x+pose.offsetX,dy:pose.y+pose.offsetY,dw:pose.width,dh:pose.height};
}
const byteClamp=n=>Math.min(255,Math.max(0,n));
const hexRgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
export function colorizeSpriteFrame(data,pose,design,size=PET_CELL){
 if(!(data instanceof Uint8ClampedArray)||data.length!==size*size*4||!pose||!design)return data;
 const matrix=design.matrix.split(" ").map(Number);
 const eyeRects=pose.rects.map((r,i)=>({...r,x:r.x+pose.offsetX,y:r.y+pose.offsetY,tone:hexRgb(i?design.otherEye:design.eye)}));
 for(let p=0;p<data.length;p+=4){
  const alpha=data[p+3];if(alpha===0)continue;
  const r=data[p],g=data[p+1],b=data[p+2],x=(p/4)%size,y=Math.floor(p/4/size);
  let R=byteClamp(matrix[0]*r+matrix[1]*g+matrix[2]*b),G=byteClamp(matrix[5]*r+matrix[6]*g+matrix[7]*b),B=byteClamp(matrix[10]*r+matrix[11]*g+matrix[12]*b);
  for(const eye of eyeRects){
   if(x<eye.x||x>=eye.x+eye.width||y<eye.y||y>=eye.y+eye.height)continue;
   const ex=(x-eye.x-eye.width/2)/(eye.width*.44),ey=(y-eye.y-eye.height/2)/(eye.height*.45);
   if(pose.sheet>=2&&ex*ex+ey*ey>1)continue;
   // Preserve the original white catchlights and dark pupil, tint the iris.
   const a=Math.max(0,Math.min(1,1.2*(r+g+b)/255-.8))*(Math.min(r,g,b)>225?.12:.92);
   R=R*(1-a)+eye.tone[0]*a;G=G*(1-a)+eye.tone[1]*a;B=B*(1-a)+eye.tone[2]*a;
  }
  data[p]=R;data[p+1]=G;data[p+2]=B;
 }
 // Mark coloration can never paint outside an existing opaque sprite pixel.
 for(const mark of design.marks){
  const x0=Math.round(pose.marks.x+pose.offsetX+mark.x*3.6),y0=Math.round(pose.marks.y+pose.offsetY+mark.y*3.6),n=mark.bright?3:2,tone=hexRgb(mark.bright?design.eye:design.otherEye),a=mark.bright?.20:.10;
  for(let y=y0;y<y0+n;y++)for(let x=x0;x<x0+n;x++){if(x<0||y<0||x>=size||y>=size)continue;const p=(y*size+x)*4;if(data[p+3]<128)continue;for(let c=0;c<3;c++)data[p+c]=data[p+c]*(1-a)+tone[c]*a;}
 }
 return data;
}

// Extra original roost atlas. Separate from the 96 hatch/play/sleep frames;
// the hanging bat's top-aligned toes are real art, not an inverted emoji.
export const PET_ROOST_ATLAS="https://media.base44.com/images/public/6a5676aa61ea8a51237aa4ee/7a578c3aad8a6a5002e8041b734c1c79_public-pixel-pets-roost-v1.png";
const roostKinds={bat:0,owl:1,songbird:2,butterfly:3},roostBounds=[[[89,26,278,346],[407,43,677,323],[772,48,1043,317],[1158,40,1386,313]],[[8,395,354,678],[376,408,740,678],[776,405,1032,671],[1097,418,1437,664]],[[89,737,278,1065],[404,760,682,1043],[772,751,1043,1038],[1142,768,1386,1037]]],roostEyes=[[[[144,239,176,275],[200,242,232,275]],[[497,109,543,155],[585,107,628,155]],[[924,115,971,163],[1006,107,1029,138]],[[1206,215,1242,250],[1184,221,1203,249]]],[[[145,572,177,608],[201,574,233,608]],[[535,450,578,497],[610,445,650,492]],[[922,447,965,495]],[[1247,506,1276,541],[1284,509,1307,541]]]];
export function spriteRoostPose(kind,row=0){
 const col=roostKinds[kind];if(col===undefined||![0,1,2].includes(row))return null;
 const [l,t,r,b]=roostBounds[row][col],x=Math.max(0,l-3),y=Math.max(0,t-3),right=Math.min(PET_ATLAS_WIDTH,r+3),bottom=Math.min(PET_ATLAS_HEIGHT,b+3);
 const rects=row===2?[]:roostEyes[row][col].map(([a,c,d,e])=>({x:a,y:c,width:d-a,height:e-c}));
 return {sheet:8,url:PET_ROOST_ATLAS,x,y,width:right-x,height:bottom-y,offsetX:Math.round(PET_CELL/2-(l+r)/2),offsetY:kind==="bat"?2-t:358-b,rects,marks:{x:Math.round(l+(r-l)*.4),y:Math.round(t+(b-t)*(kind==="bat"?.36:.7))}};
}
