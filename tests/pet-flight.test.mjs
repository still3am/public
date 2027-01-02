import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {petDockPlacement,petFlightArea,petFlightProject,petFlightFreePosition,petFlightSeconds,petFlightReleasePlan,FLIGHT_ROUTE,canFly,BALLOON_INSET} from '../src/lib/petPlacement.js';
import {hatchPet,normalizePet} from '../src/lib/publicPet.js';
import {spritePose} from '../src/lib/petSprite.js';
const vw={width:390,height:844};
const r=(left,top,right,bottom)=>({left,top,right,bottom});
function overlaps(a,b){return a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;}
test('ground pets perch on the TOP of both side rails, never on their sideways face',()=>{
 for(const [edge,box] of [['left',r(14,240,70,610)],['right',r(320,240,376,610)]]){
  const p=petDockPlacement(box,edge,vw,[],'cat');assert.equal(p.motion,'perch');assert.equal(p.y+44,box.top);assert.ok(p.x>=box.left&&p.x+44<=box.right);assert.equal(p.angle,0);assert.equal(p.vertical,false);
 }
 const p=petDockPlacement(r(14,780,310,836),'bottom',vw,[],'rabbit');assert.equal(p.y+44,780);assert.equal(p.motion,'perch');
 assert.equal(petDockPlacement(r(14,10,70,260),'left',vw,[],'cat'),null);
});
test('top-docked ground pets use a balloon with sufficient clearance; ordinary flying species use a flight path',()=>{
 const dock=r(35,25,280,83),search=r(290,25,348,83),player=r(10,748,380,800);
 for(const kind of ['cat','rabbit','penguin']){const p=petDockPlacement(dock,'top',vw,[player,search],kind);assert.equal(p.motion,'balloon');const envelope=r(p.x-16,p.y-BALLOON_INSET,p.x+p.travelX+60,p.y+p.travelY+44);assert.ok(!overlaps(envelope,dock)&&!overlaps(envelope,search)&&!overlaps(envelope,player));}
 for(const kind of ['owl','dragon','songbird','bat','butterfly','phoenix','griffin','pegasus','celestialserpent']){assert.ok(canFly(kind));const p=petDockPlacement(r(320,240,376,610),'right',vw,[player],kind);assert.equal(p.motion,'fly');const envelope=r(p.x,p.y,p.x+p.travelX+44,p.y+p.travelY+44);assert.ok(!overlaps(envelope,r(320,240,376,610))&&!overlaps(envelope,player));}
 for(const kind of ['penguin','wolf','raccoon','capybara','koala','seal','octopus','dolphin','seahorse','kitsune','spiritdeer'])assert.equal(canFly(kind),false);
});
test('flight zone is bounded, can disappear if no space, and projects drag onto the exact closed route',()=>{
 assert.equal(petFlightArea({width:40,height:150},[]),null);assert.equal(petFlightArea(vw,[r(0,0,390,844)]),null);
 for(const [fraction,x,y] of FLIGHT_ROUTE){const p=petFlightProject(x*200,y*220,200,220,30);assert.ok(Math.abs(p.x-x*200)<1e-7&&Math.abs(p.y-y*220)<1e-7);assert.ok(Math.abs(p.delay+fraction*30)<1e-7||(fraction===1&&p.delay===0));}
 const p=petFlightProject(1000,-100,200,220,30);assert.ok(p.x>=0&&p.x<=200&&p.y>=0&&p.y<=220);
});
test('four new flying animals hatch with stable identity and separate wing frames',()=>{
 for(const [i,kind] of ['dragon','songbird','bat','butterfly'].entries()){const seed=(i+12).toString(16).padStart(4,'0')+'0123456789abcdef0123456789ab';const pet=hatchPet(undefined,kind,seed);assert.deepEqual(normalizePet(pet),pet);for(let r=0;r<3;r++)assert.equal(spritePose(kind,r).sheet,3);}
});
test('path and wing animations run on independent CSS clocks, with reduced motion and measured placement',()=>{
 const ui=fs.readFileSync('src/components/pet/PetCompanion.jsx','utf8'),css=fs.readFileSync('src/components/pet/pet-flight.css','utf8');
 assert.match(ui,/petDockPlacement\(dockBox,current.edge,view/);assert.match(ui,/petFlightReleasePlan\(g.flightX,g.flightY/);assert.match(ui,/PixelBalloon\/>/);assert.match(css,/public-pet-flight-path/);assert.match(css,/public-pet-flight-open/);assert.match(css,/prefers-reduced-motion:reduce/);assert.match(css,/public-pet-balloon-basket/);
});

test('balloon uses the entire clear page height and free finger tracking, then glides back from exact release point',()=>{
 const dock=r(30,20,330,74),p=petDockPlacement(dock,'top',vw,[],'cat');
 assert.ok(p.travelY>400,'balloon must range far beyond the top row');
 assert.deepEqual(petFlightFreePosition(99,123,p.travelX,p.travelY),{x:99,y:123});
 assert.deepEqual(petFlightFreePosition(-7,99999,p.travelX,p.travelY),{x:0,y:p.travelY});
 const ui=fs.readFileSync('src/components/pet/PetCompanion.jsx','utf8'),css=fs.readFileSync('src/components/pet/pet-flight.css','utf8');
 assert.match(ui,/petFlightFreePosition\(g.originX\+dx,g.originY\+dy/);assert.match(ui,/setGesture\("gliding"\)/);assert.match(ui,/clearTimeout\(glideTimer.current\)/);
 assert.match(ui,/public-pixel-balloon-v2.png/);assert.match(css,/width:76px;height:116px/);assert.match(css,/transition:transform var\(--pet-transition,.5s\)/);
});

test('full-height flight has a smooth closed 24-segment loop and does not sleep in mid-air',()=>{const p=petDockPlacement(r(25,780,350,830),'bottom',vw,[],'dragon');assert.ok(p.travelY>600);assert.equal(FLIGHT_ROUTE.length,25);assert.deepEqual(FLIGHT_ROUTE[0].slice(1),FLIGHT_ROUTE.at(-1).slice(1));for(let i=1;i<FLIGHT_ROUTE.length;i++){const a=FLIGHT_ROUTE[i-1],b=FLIGHT_ROUTE[i];assert.ok(Math.hypot(b[1]-a[1],b[2]-a[2])<.12);assert.ok(b[0]>a[0]);}const css=fs.readFileSync('src/components/pet/pet-flight.css','utf8');const kf=css.match(/@keyframes public-pet-flight-path\{([\s\S]*?)\n\}/)[1];const frames=Array.from(kf.matchAll(/([\d.]+)%\{transform:translate\(calc\(var\(--pet-travel-x\)\*([\d.]+)\),calc\(var\(--pet-travel-y\)\*([\d.]+)\)\)\}/g),m=>[+m[1]/100,+m[2],+m[3]]);assert.equal(frames.length,25);frames.forEach((p,i)=>{assert.ok(Math.abs(p[0]-FLIGHT_ROUTE[i][0])<.000001);assert.deepEqual(p.slice(1),FLIGHT_ROUTE[i].slice(1));});const ui=fs.readFileSync('src/components/pet/PetCompanion.jsx','utf8');assert.match(ui,/runway\?\.motion==="fly"\|\|runway\?\.motion==="balloon"\)\|\|listening/);});

test('nine distinct flyers have separate patrol beats and the balloon drifts slower',()=>{
 const kinds=['owl','dragon','songbird','bat','butterfly','phoenix','griffin','pegasus','celestialserpent'];
 assert.equal(new Set(kinds.map(k=>petFlightSeconds(k,29,'fly'))).size,kinds.length);
 assert.ok(petFlightSeconds('cat',29,'balloon')>29);
 for(const k of kinds){
  assert.ok(petFlightSeconds(k,1,'fly')>=16);
  assert.ok(petFlightSeconds(k,100,'fly')<=60);
 }
 const css=fs.readFileSync('src/components/pet/pet-flight.css','utf8');
 for(const k of kinds)assert.match(css,new RegExp('data-species='+k+'\\]\\{--pet-wing-cycle:'));
 assert.doesNotMatch(css,/scaleX\(\.08\)/);
});
test('intentional lower-area flight drops settle then glide, but cancellation and mid-air/balloon drops never land',()=>{
 const full={motion:'fly',moved:true},p=petFlightReleasePlan(133,520,300,600,29,full);
 assert.deepEqual(p.release,{x:133,y:520});assert.ok(p.landing.y>p.release.y&&p.landing.y<=600);
 assert.ok(p.landingMs>=190&&p.landingMs<=360);assert.ok(p.glideMs>=0&&p.glideMs<=800);
 assert.ok(p.route.x>=0&&p.route.x<=300&&p.route.y>=0&&p.route.y<=600);
 for(const opts of [{...full,cancelled:true},{...full,motion:'balloon'},{...full,reduced:true},{...full,moved:false}])assert.equal(petFlightReleasePlan(133,520,300,600,29,opts).landing,null);
 assert.equal(petFlightReleasePlan(133,220,300,600,29,full).landing,null);
 assert.equal(petFlightReleasePlan(99,65,300,80,29,full).landing,null);
 const still=petFlightReleasePlan(999,-22,250,650,29,{...full,reduced:true});assert.deepEqual(still.release,{x:250,y:0});assert.equal(still.glideMs,0);
 const ui=fs.readFileSync('src/components/pet/PetCompanion.jsx','utf8'),css=fs.readFileSync('src/components/pet/pet-flight.css','utf8');
 for(const state of ['landing','landed','gliding'])assert.match(ui,new RegExp('setGesture\\("'+state+'"\\)'));
 assert.match(ui,/--pet-reduced-x/);assert.match(css,/public-pet-touchdown/);assert.match(css,/--pet-reduced-x/);assert.match(css,/data-gesture=idle\] \.public-pet-traveler/);
});

test('nonfinite or degenerate flight geometry never produces nonfinite targets or phases',()=>{const p=petFlightReleasePlan(Infinity,NaN,Infinity,-1,NaN,{motion:'fly',moved:true});assert.deepEqual(p.release,{x:0,y:0});assert.equal(p.landing,null);assert.ok([p.route.x,p.route.y,p.route.delay,p.glideMs].every(Number.isFinite));});
