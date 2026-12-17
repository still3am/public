import assert from 'node:assert/strict';
import {findPlayerTip} from '../src/lib/playerTipContext.js';
import {PLAYER_TIP_IDS,playerTipPosition} from '../src/lib/playerTips.js';
const node=(id,inside=false,top=100)=>({id,inside,visible:true,getClientRects(){return this.visible?[{}]:[];},getBoundingClientRect:()=>({top,bottom:top+44,left:260,width:44,height:44}),contains:n=>n.inside});
const mini=node('expand'),heart=node('heart',true),tools=node('tools',true),collapse=node('collapse',true),art=node('volume',true);
const anchors={expand:[mini],heart:[heart],tools:[tools],collapse:[collapse],volume:[art]};
let full=null,modal=[],menus=[],fan=false;
const document={hidden:false,activeElement:{matches:()=>false},querySelector:s=>s==='[aria-label="Now playing"]'?full:s==='.player-tool-overlay'?fan:null,querySelectorAll:s=>s==='[role=menu]'?menus:s==='[role=dialog][aria-modal=true]'?modal:anchors[s.match(/data-player-tip="([^"]+)"/)?.[1]]||[]};
const view={innerWidth:390,innerHeight:844},style=()=>({visibility:'visible'}),find=done=>findPlayerTip(document,view,done,style);
assert.equal(find([]).id,'expand');full=node('full');modal=[full];assert.equal(find([]).id,'heart','full player hides the background mini-player introduction');
assert.equal(find(['heart']).id,'tools');assert.equal(findPlayerTip(document,view,[],style,'tools').id,'tools','a relevant hint stays stable until dismissed');heart.disabled=true;assert.equal(find([]).id,'tools');heart.disabled=false;heart.visible=false;assert.equal(find([]).id,'tools');heart.visible=true;
modal=[full,node('connect')];assert.equal(find([]),null);modal=[full];menus=[node('menu')];assert.equal(find([]),null);menus=[];fan=true;assert.equal(find([]),null);fan=false;
document.activeElement={matches:()=>true};assert.equal(find([]),null);document.activeElement={matches:()=>false};document.hidden=true;assert.equal(find([]),null);document.hidden=false;
assert.equal(find(PLAYER_TIP_IDS),null);
for(const width of [320,768,1440])for(const height of [568,844,1000]){
 const position=playerTipPosition({left:width-60,width:44,top:height-250,bottom:height-206},width,height,{top:height-160,bottom:height-90});
 assert(position.left>=16&&position.left+position.width<=width-16);assert(position.top>=16);assert(position.top+190<height-160,'tip leaves transport buttons available');
}
console.log('PASS one relevant visible tip, fullscreen/mini isolation, typing/modal/menu interruption, returning users and mobile/tablet/desktop placement');

full=null;modal=[];anchors['song-menu']=[node('song-menu')];assert.equal(find(['expand','heart','tools','collapse','volume']).id,'song-menu');assert.equal(find(PLAYER_TIP_IDS),null);
