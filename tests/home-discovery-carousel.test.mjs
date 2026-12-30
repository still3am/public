import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
let state=null,calls=[],refs=[],ri=0,effects=[];
const createElement=(type,props,...children)=>({type,props:{...props,children:children.flat(Infinity)}});
const deps={TrackOptionsMenu:'song-menu',useLongPressMenu:()=>({ref:{current:null},handlers:{},signal:0,consumeLongPress:()=>false}),useLayoutEffect:fn=>effects.push(fn),React:{createElement},useEffect:fn=>effects.push(fn),useRef:initial=>refs[ri++]??(refs[ri-1]={current:initial}),useState:()=>[state,next=>{state=typeof next==='function'?next(state):next;}],Link:'a',Play:'play',Pause:'pause',ChevronLeft:'left',ChevronRight:'right',Music:'music',Image:'img',useCoverUrl:value=>value||''};
globalThis.__homeDiscovery=deps;
let source=fs.readFileSync('src/components/HomeSpotlight.jsx','utf8').replace(/^import[^;]+;/gm,'');source=ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const {default:Carousel}=await import('data:text/javascript;base64,'+Buffer.from('const {'+Object.keys(deps).join(',')+'}=globalThis.__homeDiscovery;\n'+source).toString('base64'));
const nodes=n=>n&&typeof n==='object'?[n,...(n.props?.children||[]).flatMap(nodes)]:[];
const tracks=Array.from({length:12},(_,i)=>({id:'song'+i,title:'Song '+i,artist:'Artist '+i,cover_art_url:i?'https://example.test/'+i+'.jpg':''}));
const props={tracks:[...tracks,tracks[0]],currentTrackId:'song0',isPlaying:true,onSelect:(queue,index)=>calls.push({queue,index})};
const render=options=>{ri=0;effects=[];return Carousel(options);};
let tree=render(props);const cards=()=>nodes(tree).filter(n=>typeof n.type==='function'&&n.props.track&&typeof n.props.onChoose==='function');assert.equal(cards().length,7);assert.equal(cards().find(n=>n.props.selected).props.track.id,'song0');
let selected=cards().find(n=>n.props.selected);let cover=selected.type(selected.props);assert.equal(nodes(cover).find(n=>n.type==='button').props['aria-label'],'Pause Song 0 by Artist 0');assert.ok(nodes(cover).some(n=>n.type==='music'),'missing artwork has a music fallback');
selected.props.onChoose();assert.equal(calls[0].index,0);assert.equal(calls[0].queue.length,12,'duplicate catalog rows do not duplicate the playback queue');
nodes(tree).find(n=>n.type==='button'&&n.props['aria-label']==='Next discovery').props.onClick();tree=render(props);assert.equal(cards().find(n=>n.props.selected).props.track.id,'song1');selected=cards().find(n=>n.props.selected);selected.props.onChoose();assert.equal(calls.at(-1).index,1,'playback uses the absolute queue index');
let prevented=false;nodes(tree).find(n=>n.props['aria-label']==='Discover music carousel').props.onKeyDown({key:'ArrowLeft',preventDefault(){prevented=true;}});tree=render(props);assert.equal(prevented,true);assert.equal(cards().find(n=>n.props.selected).props.track.id,'song0');
nodes(tree).find(n=>n.type==='button'&&n.props['aria-label']==='Previous discovery').props.onClick();tree=render(props);assert.equal(cards().find(n=>n.props.selected).props.track.id,'song11','browsing wraps at collection boundaries');
const selectedCover=cards().find(n=>n.props.selected);cover=selectedCover.type(selectedCover.props);assert.ok(nodes(cover).some(n=>n.type==='a'&&n.props.to==='/track/song11'));
tree=render({...props,tracks:[tracks[2]]});assert.equal(cards().length,1);assert.ok(nodes(tree).filter(n=>n.type==='button').every(n=>n.props.disabled));assert.equal(cards()[0].props.track.id,'song2','removed selections fall back to a current catalog item');
assert.equal(render({...props,tracks:[]}),null);tree=render({...props,track:tracks[0],tracks:[]});assert.equal(cards().length,1);
const css=fs.readFileSync('src/components/home-spotlight.css','utf8');assert.ok(css.includes('@media(max-width:767px)'));assert.ok(css.includes('prefers-reduced-motion'));assert.ok(css.includes('focus-visible'));
console.log('PASS curved discovery carousel, catalog deduplication, playback index, keyboard/wrapping controls, cover fallback and changing collections');

state='song0';tree=render(props);const stage=()=>nodes(tree).find(n=>n.props['aria-label']==='Discover music carousel');const pointer=(x,y=100)=>({pointerId:1,button:0,isPrimary:true,clientX:x,clientY:y,cancelable:true,preventDefault(){},currentTarget:{setPointerCapture(){}}});
const before=calls.length;stage().props.onPointerDown(pointer(200));stage().props.onPointerMove(pointer(120));stage().props.onLostPointerCapture({pointerId:1,target:{},currentTarget:{}});stage().props.onPointerUp(pointer(100));tree=render(props);assert.equal(cards().find(n=>n.props.selected).props.track.id,'song1');assert.equal(calls.length,before,'swiping browses without starting playback');
let clickPrevented=false;stage().props.onClickCapture({detail:1,preventDefault(){clickPrevented=true;},stopPropagation(){}});assert.equal(clickPrevented,true,'the click after a swipe cannot accidentally play a cover');
clickPrevented=false;stage().props.onClickCapture({detail:0,preventDefault(){clickPrevented=true;},stopPropagation(){}});assert.equal(clickPrevented,false,'keyboard activation is not blocked');
stage().props.onPointerDown(pointer(100));stage().props.onPointerMove(pointer(170));stage().props.onPointerUp(pointer(190));tree=render(props);assert.equal(cards().find(n=>n.props.selected).props.track.id,'song0');
stage().props.onPointerDown(pointer(100));stage().props.onPointerMove(pointer(105,210));stage().props.onPointerUp(pointer(108,240));tree=render(props);assert.equal(cards().find(n=>n.props.selected).props.track.id,'song0','vertical page scrolling does not change the selection');
stage().props.onPointerDown(pointer(100));stage().props.onPointerUp(pointer(110));tree=render(props);assert.equal(cards().find(n=>n.props.selected).props.track.id,'song0','small taps are not swipes');
stage().props.onPointerDown(pointer(100));stage().props.onPointerMove(pointer(180));stage().props.onPointerCancel(pointer(180));tree=render(props);assert.equal(cards().find(n=>n.props.selected).props.track.id,'song0','cancelled gestures do not move the carousel');
assert.ok(css.includes('touch-action:pan-y pinch-zoom'));console.log('PASS left/right swipes, desktop dragging, vertical scrolling, tap threshold, cancellation and post-swipe click protection');

state='song0';tree=render(props);const wheelStage=stage();let handleWheel,removed=false;const element={clientWidth:800,addEventListener(name,handler,options){assert.equal(name,'wheel');assert.equal(options.passive,false);handleWheel=handler;},removeEventListener(){removed=true;}};wheelStage.props.ref.current=element;const cleanupWheel=effects.find(fn=>fn.toString().includes('onWheel'))();
const wheel=(dx,dy=0,extra={})=>({deltaX:dx,deltaY:dy,deltaMode:0,cancelable:true,preventDefault(){},...extra});
handleWheel(wheel(230));tree=render(props);assert.equal(cards().find(n=>n.props.selected).props.track.id,'song1','a full cover movement responds immediately without waiting for idle');handleWheel(wheel(220));tree=render(props);assert.equal(cards().find(n=>n.props.selected).props.track.id,'song2','continued movement is not locked out');await new Promise(resolve=>setTimeout(resolve,110));tree=render(props);assert.equal(cards().find(n=>n.props.selected).props.track.id,'song2','small residual motion settles without an extra jump');
handleWheel(wheel(-60));await new Promise(resolve=>setTimeout(resolve,110));tree=render(props);assert.equal(cards().find(n=>n.props.selected).props.track.id,'song1');handleWheel(wheel(0,150));tree=render(props);assert.equal(cards().find(n=>n.props.selected).props.track.id,'song1','vertical scrolling stays on the page');handleWheel(wheel(0,80,{shiftKey:true}));await new Promise(resolve=>setTimeout(resolve,110));tree=render(props);assert.equal(cards().find(n=>n.props.selected).props.track.id,'song2','shift-wheel also browses covers');handleWheel(wheel(-100,0,{ctrlKey:true}));tree=render(props);assert.equal(cards().find(n=>n.props.selected).props.track.id,'song2','pinch zoom does not browse');handleWheel(wheel(45));let wheelRef=refs.find(ref=>ref.current&&typeof ref.current.total==='number'&&'direction' in ref.current);assert(wheelRef.current.timer);stage().props.onPointerDown(pointer(100));assert.equal(wheelRef.current.timer,null,'pointer cancels wheel timer without permanently disabling auto rotation');assert.equal(wheelRef.current.total,0);stage().props.onPointerUp(pointer(100));cleanupWheel();assert.equal(removed,true);assert.ok(nodes(tree).some(n=>n.type==='h2'&&n.props.id==='home-discovery-title'));console.log('PASS immediate desktop movement, continuous trackpad browsing, residual settling and vertical-scroll/pinch preservation');

const dragStyles=new Map(),dragClasses=new Set();stage().props.ref.current={style:{setProperty:(key,value)=>dragStyles.set(key,value)},classList:{toggle:(key,on)=>on?dragClasses.add(key):dragClasses.delete(key)}};
state='song0';tree=render(props);stage().props.onPointerDown(pointer(400));stage().props.onPointerMove(pointer(90));assert.equal(dragStyles.get('--drag-px'),'-310px');assert.ok(dragClasses.has('is-dragging'),'covers follow the pointer during a drag');stage().props.onPointerUp(pointer(-40));tree=render(props);assert.equal(cards().find(n=>n.props.selected).props.track.id,'song2','long drags browse multiple covers');assert.equal(dragStyles.get('--drag-px'),'0px');assert.equal(dragClasses.has('is-dragging'),false);
stage().props.onPointerDown(pointer(100));stage().props.onPointerMove(pointer(160));stage().props.onPointerCancel(pointer(160));assert.equal(dragStyles.get('--drag-px'),'0px','cancelled gestures settle back to the selected cover');console.log('PASS live drag feedback, multi-cover distance and snap-back cleanup');

// Frequent pointer samples schedule one visual update per animation frame.
let scheduledFrame,scheduledCount=0,cancelledFrame=0;globalThis.requestAnimationFrame=fn=>{scheduledCount++;scheduledFrame=fn;return scheduledCount;};globalThis.cancelAnimationFrame=()=>{cancelledFrame++;};
state='song0';tree=render(props);stage().props.onPointerDown(pointer(300));stage().props.onPointerMove(pointer(240));stage().props.onPointerMove(pointer(200));stage().props.onPointerMove(pointer(160));assert.equal(scheduledCount,1,'pointer updates are batched into one animation frame');scheduledFrame();assert.equal(dragStyles.get('--drag-px'),'-140px');assert.ok(Number(dragStyles.get('--drag-fraction'))<0,'cover angle and scale receive continuous drag progress');
stage().props.onPointerMove(pointer(150));stage().props.onPointerCancel(pointer(150));assert.ok(cancelledFrame>0,'snap cleanup cancels stale animation frames');assert.equal(dragStyles.get('--drag-px'),'0px');delete globalThis.requestAnimationFrame;delete globalThis.cancelAnimationFrame;
console.log('PASS animation-frame batching, continuous curved positions and cancellation cleanup');

state='song0';tree=render(props);let progress=nodes(tree).find(n=>n.props.role==='progressbar');assert.equal(progress.props['aria-valuenow'],1);assert.equal(progress.props['aria-valuemax'],12);nodes(tree).find(n=>n.type==='button'&&n.props['aria-label']==='Next discovery').props.onClick();tree=render(props);progress=nodes(tree).find(n=>n.props.role==='progressbar');assert.equal(progress.props['aria-valuenow'],2);console.log('PASS discovery position indicator stays in sync with carousel controls');

// iOS touch events must work independently of the pointer stream that Safari cancels.
state='song0';tree=render(props);
const touchListeners=new Map(),removedTouch=[];
stage().props.ref.current={
 style:{setProperty:(key,value)=>dragStyles.set(key,value)},
 classList:{toggle:(key,on)=>on?dragClasses.add(key):dragClasses.delete(key)},
 addEventListener(name,handler,options){touchListeners.set(name,handler);if(name==='touchmove'||name==='touchend')assert.equal(options.passive,false);},
 removeEventListener(name){removedTouch.push(name);}
};
const cleanupTouch=effects.find(fn=>fn.toString().includes('touchstart'))();
const finger=(x,y=100,id=7)=>({identifier:id,clientX:x,clientY:y});
let touchPrevented=false;
const touchEvent=(touches,changedTouches=touches)=>({touches,changedTouches,cancelable:true,preventDefault(){touchPrevented=true;}});
const touchCall=(name,touches,changed)=>touchListeners.get(name)(touchEvent(touches,changed));
const playbackBeforeTouch=calls.length;
stage().props.onPointerDown({...pointer(240),pointerType:'touch'});
touchCall('touchstart',[finger(240)]);
touchCall('touchmove',[finger(140)]);
assert.equal(touchPrevented,true,'horizontal mobile movement prevents browser scrolling');
assert.equal(dragStyles.get('--drag-px'),'-100px','native touch moves the artwork');
stage().props.onPointerCancel({...pointer(140),pointerType:'touch'});
const touchStageTarget={};stage().props.onLostPointerCapture({pointerId:7,pointerType:'touch',target:touchStageTarget,currentTarget:touchStageTarget});
touchCall('touchend',[],[finger(120)]);
tree=render(props);
assert.equal(cards().find(n=>n.props.selected).props.track.id,'song1','Safari pointer cancellation does not cancel the touch swipe');
assert.equal(calls.length,playbackBeforeTouch,'touch browsing never starts playback');
touchPrevented=false;touchCall('touchstart',[finger(100)]);touchCall('touchmove',[finger(105,190)]);touchCall('touchend',[],[finger(108,230)]);
tree=render(props);assert.equal(state,'song1');assert.equal(touchPrevented,false,'vertical page scrolling remains available');
touchCall('touchstart',[finger(100)]);touchCall('touchmove',[finger(180)]);touchCall('touchend',[],[finger(200)]);
tree=render(props);assert.equal(state,'song0','rightward mobile swipes browse backward');
touchPrevented=false;touchCall('touchstart',[finger(100)]);touchCall('touchend',[],[finger(102)]);
assert.equal(state,'song0');assert.equal(touchPrevented,false,'a cover tap remains available for playback');
touchCall('touchstart',[finger(240)]);touchCall('touchmove',[finger(140)]);touchCall('touchcancel',[]);
assert.equal(state,'song0');assert.equal(dragStyles.get('--drag-px'),'0px','touch cancellation settles the artwork');
touchCall('touchstart',[finger(240)]);touchCall('touchmove',[finger(140),finger(260,100,8)]);
touchCall('touchend',[],[finger(100)]);assert.equal(state,'song0','multi-touch zoom does not navigate');
assert.equal(stage().props['data-horizontal-scroll'],'true','pull-to-refresh excludes the carousel');
cleanupTouch();assert.deepEqual(removedTouch,['touchstart','touchmove','touchend','touchcancel']);
console.log('PASS native mobile touch swipes, cancelled pointer isolation, vertical scrolling, taps, pinch, cleanup and pull-to-refresh isolation');

state='song0';
tree=render({...props,tracks:tracks.slice(0,2)});
stage().props.onPointerDown(pointer(10));
stage().props.onPointerUp(pointer(690));
assert.equal(state,'song1','three steps backward wrap safely in a two-song carousel');
