// Original pixel-art PUBLIC companion sheets: twenty species, three poses.
// No per-pet generation or runtime integration requests. DNA remains the same.
import {petTraits} from "./publicPet.js";
export const PET_ATLAS_URLS=["https://media.base44.com/images/public/6a5676aa61ea8a51237aa4ee/df55fd12d345037f24e360f0438bd2f0_public-pixel-pets-land-v1.png","https://media.base44.com/images/public/6a5676aa61ea8a51237aa4ee/de191459509b3b5e74739fd6f4855fd2_public-pixel-pets-water-v1.png","https://media.base44.com/images/public/6a5676aa61ea8a51237aa4ee/6243af68c01e6d0cf68f500cffbfc7bd_public-pixel-pets-forest-v1.png","https://media.base44.com/images/public/6a5676aa61ea8a51237aa4ee/556c970dc1969c13636ba561820b960b_public-pixel-pets-sky-v1.png","https://media.base44.com/images/public/6a5676aa61ea8a51237aa4ee/5aaf4f767b0760dd20e7e088dca7f618_public-pixel-pets-mythic-v1.png"];
export const PET_ATLAS_WIDTH=1448,PET_ATLAS_HEIGHT=1086,PET_CELL=362;
const species={cat:[0,0],rabbit:[0,1],fox:[0,2],dog:[0,3],penguin:[1,0],frog:[1,1],turtle:[1,2],otter:[1,3],redpanda:[2,0],owl:[2,1],hedgehog:[2,2],axolotl:[2,3],dragon:[3,0],songbird:[3,1],bat:[3,2],butterfly:[3,3],phoenix:[4,0],griffin:[4,1],unicorn:[4,2],triceratops:[4,3]};
// Exact alpha-component bounds, measured from the delivered source atlas.
// Crop each individual creature (not a guessed uniform grid) so no adjacent
// animal fragments can appear even where the artist crossed a cell boundary.
const bounds=[[[[42,82,353,350],[419,55,666,350],[721,70,1043,350],[1103,80,1407,349]],[[30,66,354,334],[406,46,673,333],[708,54,1054,333],[1096,71,1424,334]],[[39,86,353,281],[388,67,681,265],[723,58,1054,275],[1094,93,1422,272]]],[[[74,66,319,351],[402,137,664,347],[729,151,1032,346],[1053,91,1432,347]],[[47,60,313,340],[375,115,662,340],[725,133,1028,340],[1055,82,1432,340]],[[44,119,306,308],[378,145,664,312],[724,125,1022,309],[1073,126,1412,307]]],[[[27,52,373,331],[421,59,689,331],[750,75,1049,330],[1090,68,1434,331]],[[18,40,373,322],[397,46,721,317],[746,74,1049,321],[1079,69,1438,331]],[[18,69,368,298],[406,69,699,296],[741,69,1043,296],[1078,78,1434,292]]],[[[44,19,328,326],[397,70,683,322],[772,24,1036,326],[1117,48,1427,315]],[[17,28,366,314],[387,46,707,302],[716,46,1091,284],[1115,60,1431,296]],[[26,82,327,277],[402,89,678,272],[752,66,1053,281],[1108,103,1404,268]]],[[[23,26,317,337],[389,35,691,326],[748,23,1066,333],[1110,42,1419,326]],[[17,12,354,354],[381,13,717,341],[741,20,1066,343],[1110,54,1418,333]],[[21,62,337,317],[386,75,696,297],[740,70,1056,293],[1100,71,1415,283]]]];
const eyes=[[[[[249,163,272,198],[303,161,321,193]],[[579,181,603,214],[633,181,650,209]],[[960,169,985,199],[1014,165,1029,194]],[[1305,138,1330,171],[1357,130,1377,161]]],[[[251,529,273,562],[306,523,324,555]],[[584,518,609,550],[641,517,656,546]],[[973,516,997,545],[1023,511,1037,539]],[[1307,490,1334,522],[1361,480,1379,508]]]],[[[[217,141,241,179],[279,131,294,162]],[[538,155,580,206],[625,147,660,187]],[[959,187,984,219],[1011,180,1028,205]],[[1317,140,1344,174],[1383,127,1396,159]]],[[[217,496,241,530],[276,480,294,513]],[[538,497,579,543],[624,490,657,525]],[[954,533,979,566],[1009,521,1028,548]],[[1317,488,1342,521],[1383,476,1397,509]]]],[[[[263,153,299,190],[325,143,350,175]],[[544,122,598,173],[635,120,663,166]],[[930,188,966,227],[1004,180,1029,212]],[[1301,157,1344,201],[1384,149,1408,184]]],[[[268,509,302,544],[329,497,350,530]],[[553,470,600,515],[642,464,670,508]],[[941,554,976,593],[1012,548,1038,576]],[[1305,534,1347,573],[1387,524,1415,556]]]],[[[[218,100,272,151]],[[567,125,622,172]],[[916,150,965,203],[995,145,1020,189]],[[1314,185,1360,232],[1377,183,1397,219]]],[[[215,460,259,498],[280,455,293,480]],[[555,476,595,519]],[[909,500,946,540],[970,497,988,525]],[[1284,514,1322,552],[1338,511,1358,543]]]],[[[[224,120,273,162]],[[586,104,630,150]],[[951,110,1000,158]],[[1304,144,1354,196]]],[[[220,449,260,487]],[[588,460,625,500]],[[953,456,991,490]],[[1308,502,1355,548]]]]];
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
