import {useEffect,useLayoutEffect,useRef,useState} from "react";
import {Snowflake, Smartphone} from "lucide-react";
import {createPortal} from "react-dom";
import {advanceSnowflake,makeSnowflake,snowCount,snowPreference,paintSnowflake,stirSnow,liftSnow,sweepSnow,addPowderTrail,advancePowder,createSnowBank,pushSnowBank,settleSnowBank,drawSnowBank,beginSnowBankRise,sweepPowder,startSnowGather,moveSnowGather,updateSnowGather,releaseSnowGather,snowBankLanding,depositSnowGrain,desktopSnowGeometry,winterDockKind,breakIciclePieces,addFallingIce,advanceFallingIce,paintFallingIce} from "@/lib/winterSnow";
import {neutralSnowTilt,snowTiltVector,smoothSnowTilt,snowOrientationPermission,requestSnowOrientation,snowScreenAngle} from "@/lib/winterTilt";
import {petPawContact,planPetSnow,pawSnowBank} from "@/lib/petSnow";
import "./winter-snow.css";

const KEY="public:home-snow";
const QUERY="(prefers-reduced-motion: reduce)";
const readPreference=()=>{try{return snowPreference(window.localStorage.getItem(KEY));}catch{return snowPreference(null);}};
function reducedMotion(){return typeof window!=="undefined"&&window.matchMedia?.(QUERY)?.matches===true;}

/** A single capped canvas; no per-particle React renders or integration requests. */
function SnowCanvas({riseOnMount=false,onMotionAvailable}){
  const ref=useRef(null),desktopRef=useRef(null);
  useLayoutEffect(()=>{
    const canvas=ref.current;
    const ctx=canvas?.getContext("2d",{alpha:true});
    if(!canvas||!ctx)return;
    let width=0,height=0,flakes=[],raf=0,last=0,previous=0,stopped=false;
    let lastPointer=null,lastTouch=null,lastBrush=0,riseTimer=0,lastMotion=0,hand=null;
    const powder=[],shards=[],banks=new Map();let collisionCaps=[],lastGeometry=0,desktopLayout="";
    let petSample=null,petNode=null,lastPetCheck=0,petPlayingUntil=0;
    let tiltTarget=neutralSnowTilt(),tilt=neutralSnowTilt(),tiltSample=null,motionListening=false,motionSeen=false;
    const orient=event=>{
      if(stopped||document.hidden)return;
      const next=snowTiltVector(event.beta,event.gamma,snowScreenAngle(window));
      if(!next)return;
      tiltSample={beta:event.beta,gamma:event.gamma};tiltTarget=next;
      if(!motionSeen){motionSeen=true;onMotionAvailable?.("granted");}
    };
    const rotateTilt=()=>{
      if(tiltSample)tiltTarget=snowTiltVector(tiltSample.beta,tiltSample.gamma,snowScreenAngle(window))||neutralSnowTilt();
    };
    function syncMotion(){
      const wanted=!stopped&&!document.hidden&&snowOrientationPermission(window)!=="unsupported";
      if(wanted&&!motionListening){window.addEventListener("deviceorientation",orient,{passive:true});window.addEventListener("orientationchange",rotateTilt,{passive:true});window.screen?.orientation?.addEventListener?.("change",rotateTilt);motionListening=true;}
      else if(!wanted&&motionListening){window.removeEventListener("deviceorientation",orient);window.removeEventListener("orientationchange",rotateTilt);window.screen?.orientation?.removeEventListener?.("change",rotateTilt);motionListening=false;tiltSample=null;tiltTarget=neutralSnowTilt();tilt=neutralSnowTilt();}
    }
    const rail=document.querySelector(".public-app aside.public-mini-rail[data-edge]");
    function resize(){
      const rect=canvas.getBoundingClientRect();
      const w=Math.round(rect.width),h=Math.round(rect.height);
      if(w===width&&h===height)return;
      const oldW=width,oldH=height;
      width=w;height=h;
      const scale=Math.min(window.devicePixelRatio||1,1.5,Math.sqrt(1600000/Math.max(1,w*h)));
      canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
      ctx.setTransform(scale,0,0,scale,0,0);
      if(oldW&&oldH)for(const f of flakes){f.x=f.x*w/oldW;f.y=f.y*h/oldH;}
      const count=snowCount(w,h);
      flakes=flakes.slice(0,count);
      while(flakes.length<count)flakes.push(makeSnowflake(w,h));
    }
    function syncDesktopLayer(){
      const el=desktopRef.current;
      if(!el||!rail)return;
      const r=rail.getBoundingClientRect(),s=getComputedStyle(rail);
      const shown=!rail.matches("[data-dragging=true],[aria-hidden=true]")&&s.display!=="none"&&s.visibility!=="hidden"&&Number(s.opacity)>0;
      const geometry=shown?desktopSnowGeometry(r,rail.dataset.edge,window.innerWidth,window.innerHeight):null;
      if(!geometry){if(el.hasAttribute("data-snow-layer-visible"))el.removeAttribute("data-snow-layer-visible");desktopLayout="";return;}
      const kind=winterDockKind(rail.dataset.edge);
      if(el.dataset.snowKind!==kind)el.dataset.snowKind=kind;
      const key=[geometry.left,geometry.top,geometry.width,geometry.height,kind].join(":");
      if(key!==desktopLayout){
        desktopLayout=key;
        for(const name of ["left","top","width","height"])el.style.setProperty(name,geometry[name]+"px");
      }
      if(!el.hasAttribute("data-snow-layer-visible"))el.setAttribute("data-snow-layer-visible","");
    }
    function visibleCaps(){
      syncDesktopLayer();
      const nodes=Array.from(document.querySelectorAll(".public-app .mobile-tab-bar .public-nav-snowcap"));
      if(desktopRef.current?.hasAttribute("data-snow-layer-visible"))nodes.push(desktopRef.current);
      return nodes.filter(el=>{
        const r=el.getBoundingClientRect(),s=getComputedStyle(el);
        return r.width>0&&r.height>0&&s.display!=="none"&&s.visibility!=="hidden"&&el.parentElement?.closest("[aria-hidden=true]")==null;
      });
    }
    function ensureBank(el){
      const mesh=el.querySelector(".public-nav-snowmesh");
      const w=el.clientWidth,h=el.clientHeight;
      if(!mesh||w<=0||h<=0)return null;
      const kind=el===desktopRef.current?(el.dataset.snowKind||"snow"):winterDockKind(el.closest(".mobile-tab-bar")?.dataset.mobileEdge);
      if(el.dataset.snowKind!==kind)el.dataset.snowKind=kind;
      let state=banks.get(el);
      const kindChanged=!!state&&state.bank.kind!==kind;
      if(state&&state.bank.width===w&&state.bank.height===h&&state.bank.kind===kind)return state;
      const context=mesh.getContext("2d",{alpha:true});if(!context)return null;
      const scale=Math.min(2,window.devicePixelRatio||1);
      mesh.width=Math.round(w*scale);mesh.height=Math.round(h*scale);
      context.setTransform(scale,0,0,scale,0,0);
      state={bank:createSnowBank(w,h,kind),context,dirty:false};
      if(kindChanged||canvas.hasAttribute("data-snow-rising")){beginSnowBankRise(state.bank,performance.now());state.dirty=true;}
      banks.set(el,state);drawSnowBank(context,state.bank);
      el.setAttribute("data-snow-mesh-ready","");
      return state;
    }
    function syncBanks(){
      for(const el of visibleCaps())ensureBank(el);
      for(const [el] of banks)if(!el.isConnected)banks.delete(el);
    }
    function localBox(el){
      const rect=el.getBoundingClientRect(),c=canvas.getBoundingClientRect();
      return {x:rect.left-c.left,y:rect.top-c.top,width:rect.width,height:rect.height};
    }
    function disturb(clientX,clientY,prior,mouse=false){
      if(document.hidden||stopped||!width)return;
      const rect=canvas.getBoundingClientRect(),x=clientX-rect.left,y=clientY-rect.top;
      const startX=prior?prior.x-rect.left:x,startY=prior?prior.y-rect.top:y;
      const distance=Math.hypot(x-startX,y-startY);
      if(distance>.5){sweepSnow(flakes,startX,startY,x,y,mouse?56:82);sweepPowder(powder,startX,startY,x,y);lastMotion=performance.now();}
      else stirSnow(flakes,x,y,0,0,mouse?48:70);
      if(!mouse||distance>3)addPowderTrail(powder,startX,startY,x,y,!mouse);
      const now=performance.now();
      if(!mouse&&now-lastBrush>55){
        const hit=visibleCaps().map(el=>({el,box:localBox(el)})).find(({box:b})=>x>=b.x-7&&x<=b.x+b.width+7&&y>=b.y-9&&y<=b.y+b.height+7);
        if(hit){
          lastBrush=now;
          const {el,box}=hit,state=ensureBank(el);
          if(state){
            const scale=state.bank.width/box.width;
            if(state.bank.kind==="icicles"){
              const pieces=breakIciclePieces(state.bank,(startX-box.x)*scale,(x-box.x)*scale,y-box.y,now);
              if(pieces.length){state.dirty=true;el.setAttribute("data-snow-plowed","");addFallingIce(shards,pieces,box,x-startX);}
            }else{
              const moved=pushSnowBank(state.bank,(startX-box.x)*scale,(x-box.x)*scale,now);
              if(moved>0){state.dirty=true;el.setAttribute("data-snow-plowed","");}
              liftSnow(flakes,{x:Math.max(box.x,x-18),y:box.y,width:Math.min(36,box.width)},7);
              addPowderTrail(powder,x-5,y,x+5,y-8,true);
            }
          }
        }
      }
    }
    function canGather(target){
      return !!target?.closest?.(".home-page")&&!target.closest("button,a,input,textarea,select,[role=button],[contenteditable=true],.home-card-shelf,.home-genre-links,.public-nav-snowcap,.mobile-tab-bar");
    }
    function beginGather(x,y,target){
      if(!canGather(target))return;
      const rect=canvas.getBoundingClientRect();
      hand=startSnowGather(x-rect.left,y-rect.top,performance.now());
    }
    function moveGather(x,y){
      if(!hand)return;
      const rect=canvas.getBoundingClientRect();
      moveSnowGather(hand,x-rect.left,y-rect.top,performance.now());
    }
    function endGather(){
      if(hand){releaseSnowGather(hand,powder,performance.now());hand=null;}canvas.removeAttribute("data-snow-gathering");
    }
    const onPointer=event=>{
      if(event.pointerType==="touch"||event.isPrimary===false)return;
      const starts=event.type==="pointerdown",prior=starts?null:lastPointer;
      if(starts&&event.button===0)beginGather(event.clientX,event.clientY,event.target);
      else if(event.buttons>0)moveGather(event.clientX,event.clientY);
      disturb(event.clientX,event.clientY,prior,event.pointerType==="mouse"&&event.buttons===0);
      lastPointer={x:event.clientX,y:event.clientY};
    };
    const resetPointer=()=>{lastPointer=null;endGather();};
    const endPointer=event=>{if(event.pointerType!=="touch")resetPointer();};
    const onTouch=event=>{
      if(event.touches.length!==1){lastTouch=null;endGather();return;}
      const touch=event.touches[0],starts=event.type==="touchstart",prior=starts?null:lastTouch;
      if(starts)beginGather(touch.clientX,touch.clientY,event.target);else moveGather(touch.clientX,touch.clientY);
      disturb(touch.clientX,touch.clientY,prior);
      lastTouch={x:touch.clientX,y:touch.clientY};
    };
    const resetTouch=()=>{lastTouch=null;endGather();};
    function clearPetSnow(){
      petNode?.removeAttribute("data-snow-play");petNode=null;petSample=null;lastPetCheck=0;petPlayingUntil=0;
    }
    function playWithPet(now){
      if(petNode&&petPlayingUntil&&now>=petPlayingUntil){petNode.removeAttribute("data-snow-play");petPlayingUntil=0;}
      if(now-lastPetCheck<120)return;
      lastPetCheck=now;
      const host=document.querySelector(".public-pet-runway[data-pet-edge]"),button=host?.querySelector(".public-pet-button");
      if(!button||!button.getClientRects().length||!canvas.getClientRects().length||!width||!height){clearPetSnow();lastPetCheck=now;return;}
      if(host!==petNode){clearPetSnow();petNode=host;lastPetCheck=now;}
      const contact=petPawContact(button.getBoundingClientRect(),host.dataset.petEdge);
      if(!contact)return;
      const rect=canvas.getBoundingClientRect(),point={x:contact.x-rect.left,y:contact.y-rect.top};
      if(point.x<-30||point.x>width+30||point.y<-30||point.y>height+30){petSample=null;return;}
      const closeFlake=flakes.some(f=>Math.hypot(f.x-point.x,f.y-point.y)<23);
      const previous=petSample,plan=planPetSnow(previous,point,host.dataset.reacting==="true",now,closeFlake);
      petSample=plan.next;
      if(!plan.action)return;
      const pounce=plan.action==="pounce",swat=plan.action==="swat",dx=plan.dx||plan.direction*4,dy=plan.dy||0;
      if(pounce||swat){
        host.setAttribute("data-snow-play","true");petPlayingUntil=now+450;
        stirSnow(flakes,point.x,point.y,dx*1.6,-13,pounce?54:36);
        addPowderTrail(powder,point.x-4,point.y,point.x+plan.direction*(pounce?19:9),point.y-7,true);
      }else{
        sweepSnow(flakes,point.x-dx,point.y-dy,point.x,point.y,27);
        if(Math.hypot(dx,dy)>2)addPowderTrail(powder,point.x-dx,point.y-dy,point.x,point.y,false);
      }
      for(const {el,state,box} of collisionCaps){
        if(point.x<box.x-8||point.x>box.x+box.width+8||point.y<box.y-10||point.y>box.y+box.height+9)continue;
        const scale=state.bank.width/Math.max(1,box.width),at=(point.x-box.x)*scale;
        if(state.bank.kind==="icicles"){
          if(pounce||swat){
            const pieces=breakIciclePieces(state.bank,at-2,at+2,point.y-box.y,now);
            if(pieces.length){state.dirty=true;el.setAttribute("data-snow-plowed","");addFallingIce(shards,pieces,box,dx);}
          }
        }else{
          const moved=pawSnowBank(state.bank,Math.max(0,Math.min(state.bank.width,at)),plan.direction,pounce ? .2 : .10,now);
          if(moved>0){state.dirty=true;el.setAttribute("data-snow-plowed","");}
        }
        break;
      }
      lastMotion=now;
    }
    function frame(now){
      raf=0;
      if(stopped||document.hidden)return;
      const interactive=!!hand||now-lastMotion<450||powder.length>0||shards.length>0||Array.from(banks.values()).some(s=>s.bank.riseStart!==null||s.dirty);
      if(!last||now-last>=(interactive?15:32)){
        const elapsed=previous?(now-previous)/1000:0;
        last=previous=now;
        smoothSnowTilt(tilt,tiltTarget,elapsed);
        ctx.clearRect(0,0,width,height);
        if(now-lastGeometry>200||!lastGeometry){
          lastGeometry=now;
          collisionCaps=visibleCaps().map(el=>({el,state:ensureBank(el),box:localBox(el)})).filter(x=>x.state);
        }
        playWithPet(now);
        for(const f of flakes){
          const oldY=f.y;
          advanceSnowflake(f,elapsed,width,height,tilt);
          for(const {state,box} of collisionCaps){
            const index=snowBankLanding(f,oldY,state.bank,box);
            if(index>=0&&depositSnowGrain(state.bank,index,f.size)){
              state.dirty=true;
              f.y=-6;f.x=Math.random()*width;f.vx=f.vy=0;f.reveal=.18;
              break;
            }
          }
          paintSnowflake(ctx,f);
        }
        for(let i=powder.length-1;i>=0;i--){
          const grain=powder[i];
          if(!advancePowder(grain,elapsed,tilt)){powder.splice(i,1);continue;}
          ctx.globalAlpha=grain.opacity*Math.pow(1-grain.age/grain.life,.75);
          ctx.fillStyle=i%4===0?"#e9f4ff":"#91bee6";
          ctx.beginPath();ctx.ellipse(grain.x,grain.y,grain.size,grain.size*.85,0,0,Math.PI*2);ctx.fill();
        }
        for(let i=shards.length-1;i>=0;i--){if(!advanceFallingIce(shards[i],elapsed,height)){shards.splice(i,1);continue;}paintFallingIce(ctx,shards[i]);}
        if(hand){
          updateSnowGather(hand,elapsed,now);
          if(hand.mode==="gather"){if(!canvas.hasAttribute("data-snow-gathering"))canvas.setAttribute("data-snow-gathering","");for(const grain of hand.grains){
            ctx.globalAlpha=grain.opacity;ctx.fillStyle="#a9cde9";
            ctx.beginPath();ctx.ellipse(grain.x,grain.y,grain.size,grain.size*.86,0,0,Math.PI*2);ctx.fill();
          }}
        }
        for(const [el,state] of banks){
          if(!el.isConnected){banks.delete(el);continue;}
          const moving=settleSnowBank(state.bank,elapsed,now);
          if(moving||state.dirty){drawSnowBank(state.context,state.bank);state.dirty=true;}
          if(!moving&&state.dirty){drawSnowBank(state.context,state.bank);state.dirty=false;el.removeAttribute("data-snow-plowed");}
        }
        ctx.globalAlpha=1;
      }
      raf=requestAnimationFrame(frame);
    }
    const resume=()=>{clearPetSnow();syncMotion();resetPointer();resetTouch();powder.length=0;shards.length=0;collisionCaps=[];lastGeometry=0;if(raf)cancelAnimationFrame(raf);raf=0;last=previous=0;if(!document.hidden&&!stopped){resize();raf=requestAnimationFrame(frame);}};
    const observer=typeof ResizeObserver!=="undefined"?new ResizeObserver(()=>{resize();syncBanks();}):null;
    observer?.observe(canvas);
    for(const el of document.querySelectorAll(".public-app .mobile-tab-bar .public-nav-snowcap"))observer?.observe(el);
    if(rail)observer?.observe(rail);
    const railObserver=rail&&typeof MutationObserver!=="undefined"?new MutationObserver(syncBanks):null;
    if(rail)railObserver?.observe(rail,{attributes:true,attributeFilter:["data-edge","data-dragging","data-docked","aria-hidden","class"]});
    window.addEventListener("resize",resize,{passive:true});
    document.addEventListener("visibilitychange",resume);
    const options={passive:true,capture:true};
    window.addEventListener("pointermove",onPointer,options);
    window.addEventListener("pointerdown",onPointer,options);
    window.addEventListener("pointerup",endPointer,options);
    window.addEventListener("pointercancel",endPointer,options);
    window.addEventListener("blur",resetPointer);
    window.addEventListener("touchstart",onTouch,options);
    window.addEventListener("touchmove",onTouch,options);
    window.addEventListener("touchend",resetTouch,options);
    window.addEventListener("touchcancel",resetTouch,options);
    if(riseOnMount)canvas.setAttribute("data-snow-rising","");
    resume();syncBanks();
    if(riseOnMount){
      const dock=visibleCaps().sort((a,b)=>b.getBoundingClientRect().width-a.getBoundingClientRect().width)[0];
      if(dock)liftSnow(flakes,localBox(dock),12);
      riseTimer=window.setTimeout(()=>canvas.removeAttribute("data-snow-rising"),2600);
    }
    return()=>{
      stopped=true;syncMotion();clearPetSnow();if(raf)cancelAnimationFrame(raf);clearTimeout(riseTimer);observer?.disconnect();railObserver?.disconnect();
      canvas.removeAttribute("data-snow-rising");canvas.removeAttribute("data-snow-gathering");hand=null;powder.length=0;shards.length=0;for(const el of banks.keys()){el.removeAttribute("data-snow-plowed");el.removeAttribute("data-snow-mesh-ready");}
      window.removeEventListener("resize",resize);document.removeEventListener("visibilitychange",resume);
      window.removeEventListener("pointermove",onPointer,options);window.removeEventListener("pointerdown",onPointer,options);
      window.removeEventListener("pointerup",endPointer,options);window.removeEventListener("pointercancel",endPointer,options);window.removeEventListener("blur",resetPointer);
      window.removeEventListener("touchstart",onTouch,options);window.removeEventListener("touchmove",onTouch,options);
      window.removeEventListener("touchend",resetTouch,options);window.removeEventListener("touchcancel",resetTouch,options);
    };
  },[riseOnMount,onMotionAvailable]);
  return <><canvas className="public-winter-snow" ref={ref} aria-hidden="true"/>{typeof document!=="undefined"&&createPortal(<span className="public-nav-snowcap public-desktop-snowcap" ref={desktopRef} aria-hidden="true"><canvas className="public-nav-snowmesh"/></span>,document.body)}</>;
}

/** Device-local effect; deliberately never changes profile palettes or playback. */
export default function WinterSnow(){
  const [enabled,setEnabled]=useState(readPreference);
  const [reduced,setReduced]=useState(reducedMotion);
  const [riseOnMount,setRiseOnMount]=useState(false);
  const [motionPermission,setMotionPermission]=useState(()=>typeof window!=="undefined"?snowOrientationPermission(window):"unsupported");
  const [motionBusy,setMotionBusy]=useState(false);
  async function enableTilt(){
    if(reduced||motionBusy||motionPermission!=="prompt")return;
    setMotionBusy(true);
    const result=await requestSnowOrientation(window);
    setMotionPermission(result);setMotionBusy(false);
  }
  useEffect(()=>{
    const media=window.matchMedia?.(QUERY);
    if(!media)return;
    const changed=()=>setReduced(media.matches);changed();
    if(media.addEventListener)media.addEventListener("change",changed);else media.addListener?.(changed);
    const sync=event=>{if(event.key===KEY)setEnabled(snowPreference(event.newValue));};
    window.addEventListener("storage",sync);
    return()=>{if(media.removeEventListener)media.removeEventListener("change",changed);else media.removeListener?.(changed);window.removeEventListener("storage",sync);};
  },[]);
  function toggle(){
    if(reduced)return;
    const next=!enabled;setRiseOnMount(next);setEnabled(next);
    try{window.localStorage.setItem(KEY,next?"on":"off");}catch{}
  }
  return <><button type="button" className="public-winter-toggle" aria-label="Snow animation" aria-description="Tilt your device to drift snow, swipe to push it, or hold an open area to gather snow." aria-pressed={enabled&&!reduced} disabled={reduced} title={reduced?"Snow is paused by Reduce Motion":enabled?"Turn off snow":"Turn on snow"} onClick={toggle}><Snowflake size={20} strokeWidth={1.8} aria-hidden="true"/></button>{enabled&&!reduced&&motionPermission==="prompt"&&<button type="button" className="public-winter-toggle public-winter-tilt" aria-label="Enable snow tilt" title="Enable device movement for snow" disabled={motionBusy} onClick={enableTilt}><Smartphone size={18} strokeWidth={1.8} aria-hidden="true"/></button>}{enabled&&!reduced&&<SnowCanvas riseOnMount={riseOnMount} onMotionAvailable={setMotionPermission}/>}</>;
}
