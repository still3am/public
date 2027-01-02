// Winter particles are decorative, independent of audio and account data.
export function winterDefault(date = new Date()) {
  return date.getMonth() === 11 || date.getMonth() === 0;
}
export function snowPreference(value, date = new Date()) {
  return value === "on" ? true : value === "off" ? false : winterDefault(date);
}
export function snowCount(width, height) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return 0;
  return Math.max(32, Math.min(136, Math.round(width * height / 6900)));
}
export function makeSnowflake(width, height, random = Math.random) {
  return { x: random() * width, y: random() * height, size: .80 + random() * 1.50,
    speed: 15 + random() * 27, sway: 3 + random() * 12, phase: random() * Math.PI * 2,
    opacity: .28 + random() * .43, note: random() < .14, crystal:random()<.14, vx:0, vy:0, reveal:1 };
}
export function advanceSnowflake(flake, seconds, width, height) {
  const dt = Math.min(.1, Math.max(0, Number.isFinite(seconds) ? seconds : 0));
  flake.phase += dt * .85;
  flake.x += (Math.sin(flake.phase) * flake.sway + (flake.vx || 0)) * dt;
  flake.y += (flake.speed + (flake.vy || 0)) * dt;
  const damping=Math.exp(-2.1*dt);
  flake.vx=(flake.vx||0)*damping;flake.vy=(flake.vy||0)*damping;
  flake.reveal=Math.min(1,(flake.reveal??1)+dt*2.2);
  // Upward powder settles naturally without jumping to the opposite edge.
  if(flake.y < -20)flake.y=-20;
  if (flake.y > height + 5) flake.y = -5;
  if (flake.x < -5) flake.x = width + 5;
  if (flake.x > width + 5) flake.x = -5;
  return flake;
}

// Tiny vector notes, not colored emoji; the flake's drift and opacity stay the same.
export function paintSnowflake(ctx, flake) {
  ctx.globalAlpha=flake.opacity*(flake.reveal??1);
  ctx.fillStyle="#9bc5eb";
  if(!flake.note){
    if(flake.crystal&&flake.size>1.35){
      ctx.save();ctx.translate(flake.x,flake.y);ctx.rotate(flake.phase*.6);
      ctx.strokeStyle="#b8d8ef";ctx.lineWidth=.75;ctx.lineCap="round";
      const r=flake.size*1.65;
      ctx.beginPath();
      for(let i=0;i<3;i++){const a=i*Math.PI/3,x=Math.cos(a)*r,y=Math.sin(a)*r;ctx.moveTo(-x,-y);ctx.lineTo(x,y);}
      ctx.stroke();ctx.restore();
    }else{ctx.beginPath();ctx.ellipse(flake.x,flake.y,flake.size,flake.size*1.28,flake.phase,0,Math.PI*2);ctx.fill();}
    return;
  }
  ctx.save();
  ctx.translate(flake.x,flake.y);
  ctx.rotate(Math.sin(flake.phase)*.28);
  const scale=.70+flake.size*.25;
  ctx.scale(scale,scale);
  ctx.globalAlpha=Math.min(.86,flake.opacity+.12)*(flake.reveal??1);
  ctx.strokeStyle="#9bc5eb";
  ctx.lineWidth=1.15;
  ctx.lineCap="round";
  ctx.beginPath();ctx.ellipse(-1.4,2.4,1.9,1.25,-.35,0,Math.PI*2);ctx.fill();
  ctx.beginPath();ctx.moveTo(.4,2);ctx.lineTo(.4,-4.8);ctx.quadraticCurveTo(3.6,-4.1,3.5,-1.25);ctx.stroke();
  ctx.restore();
}

const bounded=(n,max)=>Math.max(-max,Math.min(max,n));
/** A local puff of air from a finger or pointer. No layout or audio side effects. */
export function stirSnow(flakes,x,y,dx=0,dy=0,radius=64){
  if(![x,y,dx,dy,radius].every(Number.isFinite)||radius<=0)return 0;
  let affected=0;
  const motionX=bounded(dx,28)*3.4,motionY=bounded(dy,28)*3.4;
  for(const f of flakes){
    const ox=f.x-x,oy=f.y-y,dist=Math.hypot(ox,oy);
    if(dist>=radius)continue;
    const strength=(1-dist/radius)**1.5;
    const angle=dist>.01?Math.atan2(oy,ox):f.phase;
    f.vx=bounded((f.vx||0)+(Math.cos(angle)*32+motionX)*strength,145);
    f.vy=bounded((f.vy||0)+(Math.sin(angle)*32+motionY)*strength,145);
    affected++;
  }
  return affected;
}
/** Reuse existing particles to lift powder slowly off the current dock. */
export function liftSnow(flakes,box,limit=12,random=Math.random){
  if(!box||![box.x,box.y,box.width].every(Number.isFinite)||box.width<=0)return 0;
  const count=Math.min(flakes.length,Math.max(0,Math.floor(limit)),16);
  for(let i=0;i<count;i++){
    const f=flakes[flakes.length-1-i];
    f.x=box.x+random()*box.width;f.y=box.y-2-random()*5;
    f.vx=(random()-.5)*34;
    f.vy=-f.speed-22-random()*31;
    f.reveal=.12+random()*.16;
  }
  return count;
}

/** The full swept path is a plow, not just a series of isolated point puffs. */
export function sweepSnow(flakes,x0,y0,x1,y1,radius=74){
  if(![x0,y0,x1,y1,radius].every(Number.isFinite)||radius<=0)return 0;
  const dx=x1-x0,dy=y1-y0,len=Math.hypot(dx,dy);
  if(len<.5)return stirSnow(flakes,x1,y1,0,0,radius);
  const ux=dx/len,uy=dy/len;
  let affected=0;
  for(const f of flakes){
    const t=Math.max(0,Math.min(1,((f.x-x0)*dx+(f.y-y0)*dy)/(len*len)));
    const qx=x0+t*dx,qy=y0+t*dy,ox=f.x-qx,oy=f.y-qy,dist=Math.hypot(ox,oy);
    if(dist>=radius)continue;
    const weight=(1-dist/radius)**1.15;
    const side=dist>.5?{x:ox/dist,y:oy/dist}:{x:-uy*(f.phase>Math.PI?1:-1),y:ux*(f.phase>Math.PI?1:-1)};
    const shove=Math.min(13,len*.48)*weight;
    f.x+=side.x*shove;f.y+=side.y*shove;
    const speed=Math.min(150,45+len*2.5);
    f.vx=bounded((f.vx||0)*.65+(ux*speed+side.x*70)*weight,155);
    f.vy=bounded((f.vy||0)*.65+(uy*speed+side.y*70)*weight,155);
    affected++;
  }
  return affected;
}
/** Fine ephemeral grains reveal the wake even where ambient snow is sparse. */
export function addPowderTrail(grains,x0,y0,x1,y1,pressed=true,random=Math.random){
  if(![x0,y0,x1,y1].every(Number.isFinite))return 0;
  const dx=x1-x0,dy=y1-y0,len=Math.hypot(dx,dy);
  const angle=len>.5?Math.atan2(dy,dx):random()*Math.PI*2;
  const ux=Math.cos(angle),uy=Math.sin(angle);
  const count=len<1?(pressed?5:0):Math.max(1,Math.min(9,Math.ceil(len/(pressed?7:13))));
  for(let i=0;i<count;i++){
    const t=(i+.5)/count,side=random()<.5?-1:1,spread=5+random()*13;
    const velocity=22+random()*39,forward=12+Math.min(64,len*1.6);
    grains.push({
      x:x0+dx*t-uy*side*spread,y:y0+dy*t+ux*side*spread,
      vx:ux*forward-uy*side*velocity,vy:uy*forward+ux*side*velocity-10,
      size:.65+random()*1.25,opacity:.34+random()*.34,age:0,life:.85+random()*.58
    });
  }
  if(grains.length>64)grains.splice(0,grains.length-64);
  return count;
}
export function advancePowder(grain,seconds){
  const dt=Math.min(.1,Math.max(0,Number.isFinite(seconds)?seconds:0));
  grain.age+=dt;
  grain.x+=grain.vx*dt;grain.y+=grain.vy*dt;
  const drag=Math.exp(-3.1*dt);grain.vx*=drag;grain.vy=grain.vy*drag+32*dt;
  return grain.age<grain.life;
}

// Small heightfield for the actual snow resting on the glass.
// Heights are independent of navigation geometry or pointer hit targets.
export function createSnowBank(width,height,kind="snow"){
  const count=Math.max(9,Math.min(100,Math.ceil(width/4)));
  const base=Array.from({length:count},(_,i)=>{
    const t=i/(count-1),x=t*width,shoulder=Math.min(21,width*.24),u=Math.min(1,Math.min(x,width-x)/shoulder),edge=u*u*(3-2*u);
    const compact=width<=90;
    const wave=compact ? .61+.12*Math.sin(Math.PI*t)+.025*Math.sin(2*Math.PI*t+.7) : .68+.062*Math.sin(t*15.1+.6)+.026*Math.sin(t*26.4+1);
    return Math.max(0,height*wave*edge);
  });
  return {width,height,kind,base,heights:base.slice(),renderHeights:base.slice(),touched:-Infinity,riseStart:null};
}
// Diffuse displacement rather than the base shape: snow has a soft angle
// of repose instead of hard peaks at individual simulation cells.
function smoothBank(bank,amount=.38,passes=2){
  const h=bank.heights,base=bank.base,n=h.length;
  for(let pass=0;pass<passes;pass++){
    const d=h.map((v,i)=>v-base[i]);
    for(let i=0;i<n;i++){
      const adjacent=((d[Math.max(0,i-1)]+d[Math.min(n-1,i+1)])*.5);
      const next=d[i]+(adjacent-d[i])*amount;
      h[i]=Math.max(0,Math.min(bank.height*.87,base[i]+next));
    }
  }
  // A taper on the physical ends is maintained at any dock width.
  h[0]=h[n-1]=0;
}
export function pushSnowBank(bank,from,to,now){
  if(!bank||![from,to,now].every(Number.isFinite))return 0;
  bank.riseStart=null;
  if(bank.kind==="icicles")return breakIcicles(bank,from,to,now);
  const {width,height,heights}=bank,n=heights.length,step=width/(n-1);
  const delta=to-from,dir=delta>=0?1:-1;
  const a=Math.max(0,Math.min(width,Math.min(from,to))),b=Math.max(0,Math.min(width,Math.max(from,to)));
  const radius=Math.min(30,width*.28);
  let displaced=0;
  for(let i=1;i<n-1;i++){
    const x=i*step,dist=x<a?a-x:x>b?x-b:0;
    if(dist>=radius)continue;
    const t=1-dist/radius,weight=t*t*(3-2*t);
    // Leave just a thin dusting; never carve isolated zero-height squares.
    const residual=bank.base[i]*.13;
    const amount=Math.max(0,Math.min(heights[i]-residual,height*.31*weight));
    heights[i]-=amount;displaced+=amount;
  }
  // A broad Gaussian deposit piles up ahead, never in a greedy tall column.
  const destination=Math.max(0,Math.min(width,(dir>0?b:a)+dir*radius*.68));
  const sigma=Math.max(7,radius*.82);
  const weights=heights.map((_,i)=>i===0||i===n-1?0:Math.exp(-.5*((i*step-destination)/sigma)**2));
  const sum=weights.reduce((a,b)=>a+b,0)||1;
  for(let i=1;i<n-1;i++){
    const maxHeight=Math.min(height*.87,bank.base[i]+height*.19);
    heights[i]=Math.min(maxHeight,heights[i]+displaced*.78*weights[i]/sum);
  }
  smoothBank(bank,.48,3);
  bank.touched=now;
  return displaced;
}
export function beginSnowBankRise(bank,now){
  bank.riseStart=now;bank.heights.fill(0);bank.renderHeights.fill(0);
}
export function settleSnowBank(bank,seconds,now){
  const dt=Math.max(0,Math.min(.1,seconds||0));
  if(bank.riseStart!==null){
    const elapsed=now-bank.riseStart;
    for(let i=0;i<bank.heights.length;i++){
      const delay=160*(.5+.5*Math.sin(i*.65));
      const t=Math.max(0,Math.min(1,(elapsed-delay)/2240));
      const eased=t*t*(3-2*t);
      bank.heights[i]=bank.renderHeights[i]=bank.base[i]*eased;
    }
    if(elapsed<2400)return true;
    bank.riseStart=null;
  }
  const recover=now-bank.touched>800;
  if(now-bank.touched<3000&&dt>0)smoothBank(bank,Math.min(.45,dt*6),1);
  const blend=recover?1-Math.exp(-dt*1.45):0,follow=1-Math.exp(-dt*22);
  let moving=false;
  for(let i=0;i<bank.heights.length;i++){
    const difference=bank.base[i]-bank.heights[i];
    if(Math.abs(difference)>.035){bank.heights[i]+=difference*blend;moving=true;}
    else bank.heights[i]=bank.base[i];
    const displayDifference=bank.heights[i]-bank.renderHeights[i];
    if(Math.abs(displayDifference)>.035){bank.renderHeights[i]+=displayDifference*follow;moving=true;}
    else bank.renderHeights[i]=bank.heights[i];
  }
  return moving;
}
export function drawSnowBank(ctx,bank){
  if(bank.kind==="icicles"){drawIcicles(ctx,bank);return;}
  const {width:w,height:h}=bank,heights=bank.renderHeights,step=w/(heights.length-1),bottom=h*.90;
  ctx.clearRect(0,0,w,h);
  if(!heights.some(h=>h>.04))return;
  ctx.save();
  ctx.beginPath();ctx.moveTo(0,bottom);
  const y=i=>Math.max(0,bottom-heights[i]);
  for(let i=0;i<heights.length-1;i++){
    const nx=(i+1)*step;
    ctx.quadraticCurveTo(i*step,y(i),(i*step+nx)/2,(y(i)+y(i+1))/2);
  }
  ctx.quadraticCurveTo(w,y(heights.length-1),w,bottom);
  const lower=i=>bottom+Math.sin(i/(heights.length-1)*Math.PI)*h*(.025+.03*Math.sin(i*.36));
  for(let i=heights.length-1;i>0;i--){
    const x=i*step,nx=(i-1)*step;
    ctx.quadraticCurveTo(x,lower(i),(x+nx)/2,(lower(i)+lower(i-1))/2);
  }
  ctx.quadraticCurveTo(0,bottom,0,bottom);
  ctx.closePath();
  const fill=ctx.createLinearGradient(0,0,0,h);
  fill.addColorStop(0,"#eef6fd");fill.addColorStop(.48,"#dce9f5");fill.addColorStop(.88,"#bed4e9");fill.addColorStop(1,"#a8c3da");
  ctx.globalAlpha=.94;ctx.fillStyle=fill;ctx.fill();ctx.clip();
  // Deterministic static grains avoid flicker or extra randomness each frame.
  const count=Math.min(430,Math.round(w*h/17));
  // Hash the cell index for a powdery irregular surface, no flickering or fixed rows.
  const hash=n=>{n=Math.imul(n^(n>>>16),0x45d9f3b);n=Math.imul(n^(n>>>16),0x45d9f3b);return ((n^(n>>>16))>>>0)/4294967296;};
  for(let i=0;i<count;i++){
    const x=hash(i*2+37)*w,yy=hash(i*2+38)*h;
    ctx.globalAlpha=i%3===0?.13:.27;ctx.fillStyle=i%3===0?"#6686a5":"#fff";
    ctx.beginPath();ctx.arc(x,yy,.22+hash(i+311)*.26,0,Math.PI*2);ctx.fill();
  }
  ctx.restore();ctx.globalAlpha=1;
}

/** Previously loosened powder can be pushed again, rather than merely emitting new grains. */
export function sweepPowder(grains,x0,y0,x1,y1){
  if(![x0,y0,x1,y1].every(Number.isFinite))return 0;
  const dx=x1-x0,dy=y1-y0,len=Math.hypot(dx,dy);
  if(len<.5)return 0;
  let affected=0;
  for(const g of grains){
    const t=Math.max(0,Math.min(1,((g.x-x0)*dx+(g.y-y0)*dy)/(len*len)));
    const ox=g.x-x0-t*dx,oy=g.y-y0-t*dy,d=Math.hypot(ox,oy);
    if(d>=54)continue;
    const weight=(1-d/54);
    g.vx=bounded(g.vx*.7+(dx/len*95+ox*1.2)*weight,170);
    g.vy=bounded(g.vy*.7+(dy/len*95+oy*1.2)*weight,170);
    affected++;
  }
  return affected;
}

/** A stationary press in open space gathers powder; a drag carries it and
 * a release flicks the individual grains. It is independent of UI gestures. */
export function startSnowGather(x,y,now){
  if(![x,y,now].every(Number.isFinite))return null;
  return {x,y,startX:x,startY:y,started:now,updated:now,vx:0,vy:0,mode:"waiting",grains:[]};
}
export function moveSnowGather(hand,x,y,now){
  if(!hand||![x,y,now].every(Number.isFinite))return;
  const dt=Math.max(12,now-hand.updated)/1000;
  hand.vx=bounded((x-hand.x)/dt,150)*.65+hand.vx*.35;
  hand.vy=bounded((y-hand.y)/dt,150)*.65+hand.vy*.35;
  hand.x=x;hand.y=y;hand.updated=now;
  // Normal scrolling and swiping do not accidentally enter gather mode.
  if(hand.mode==="waiting"&&Math.hypot(x-hand.startX,y-hand.startY)>14)hand.mode="swiping";
}
export function updateSnowGather(hand,seconds,now,random=Math.random){
  if(!hand||hand.mode==="swiping")return;
  if(hand.mode==="waiting"){
    if(now-hand.started<280)return;
    hand.mode="gather";
    for(let i=0;i<18;i++){
      const angle=random()*Math.PI*2,rad=13+random()*33;
      hand.grains.push({x:hand.x+Math.cos(angle)*rad,y:hand.y+Math.sin(angle)*rad,
        ox:Math.cos(angle)*(4+random()*10),oy:Math.sin(angle)*(4+random()*9),
        vx:0,vy:0,size:.9+random()*1.5,opacity:.55+random()*.27,phase:angle});
    }
  }
  const dt=Math.max(0,Math.min(.1,seconds)),drag=Math.exp(-dt*11);
  for(const g of hand.grains){
    g.phase+=dt*.85;
    const tx=hand.x+g.ox+Math.sin(g.phase)*1.8,ty=hand.y+g.oy+Math.cos(g.phase)*1.6;
    g.vx=(g.vx+(tx-g.x)*dt*94)*drag;g.vy=(g.vy+(ty-g.y)*dt*94)*drag;
    g.x+=g.vx*dt;g.y+=g.vy*dt;
  }
}
export function releaseSnowGather(hand,powder,now,random=Math.random){
  if(!hand||hand.mode!=="gather")return 0;
  const speedDecay=Math.exp(-Math.max(0,now-hand.updated)/130);
  for(const g of hand.grains){
    const angle=random()*Math.PI*2,spread=17+random()*35;
    powder.push({x:g.x,y:g.y,vx:bounded(hand.vx*speedDecay+g.vx+Math.cos(angle)*spread,175),
      vy:bounded(hand.vy*speedDecay+g.vy+Math.sin(angle)*spread,175),size:g.size,
      opacity:g.opacity,age:0,life:.95+random()*.7});
  }
  if(powder.length>64)powder.splice(0,powder.length-64);
  return hand.grains.length;
}

/** Falling snow intersects a visible bank using its real local contour.
 * Let physical grains refill the area a finger has cleared. */
export function snowBankLanding(flake,oldY,bank,box){
  if(!bank||bank.kind==="icicles"||bank.riseStart!==null||flake.note||!box||![oldY,flake.x,flake.y,box.x,box.y,box.width,box.height].every(Number.isFinite)||box.width<=0||box.height<=0||flake.y<=oldY)return -1;
  const u=(flake.x-box.x)/box.width;
  if(u<.025||u>.975)return -1;
  const i=Math.max(0,Math.min(bank.heights.length-1,Math.round(u*(bank.heights.length-1))));
  const surface=box.y+(.90-bank.renderHeights[i]/bank.height)*box.height;
  return oldY<=surface&&flake.y>=surface?i:-1;
}
export function depositSnowGrain(bank,index,size){
  if(!bank||!Number.isFinite(size)||index<1||index>=bank.heights.length-1)return false;
  const before=bank.heights[index];
  for(let d=-2;d<=2;d++){
    const i=index+d;
    if(i<1||i>=bank.heights.length-1)continue;
    const target=Math.min(bank.height*.85,bank.base[i]+bank.height*.10);
    const added=Math.max(0,Math.min(target-bank.heights[i],Math.max(.04,size*.16)*Math.exp(-d*d/2)));
    bank.heights[i]+=added;
  }
  return bank.heights[index]>before;
}

// Desktop glass rails deliberately clip their internal contents. Place the
// decorative snow just outside that surface rather than change rail overflow.
export function desktopSnowGeometry(rect,edge,viewportWidth,viewportHeight){
  if(!rect||![rect.left,rect.top,rect.width,rect.height,viewportWidth,viewportHeight].every(Number.isFinite)||rect.width<=0||rect.height<=0||rect.top>=viewportHeight||rect.top+rect.height<=0||rect.left>=viewportWidth||rect.left+rect.width<=0)return null;
  const vertical=edge==="left"||edge==="right";
  const width=Math.round(rect.width*(vertical ? .72 : edge==="top" ? .88 : .94));
  const height=vertical?15:edge==="top"?31:22;
  const y=edge==="top"?rect.top+rect.height-3:rect.top-(vertical?5:10);
  return {left:Math.max(0,Math.min(viewportWidth-width,Math.round(rect.left+(rect.width-width)/2))),top:Math.max(0,Math.round(y)),width,height};
}

// Ice belongs to the *underside* of a top-docked control. Stable procedural
// shapes avoid a repeating row of triangular spikes or a blue opaque bar.
export function winterDockKind(edge){return edge==="top"?"icicles":"snow";}
export function icicleShapes(width,height){
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)return [];
  const count=Math.max(3,Math.min(33,Math.round(width/15)));
  const random=i=>{let n=Math.imul(i+119,0x45d9f3b);n=Math.imul(n^(n>>>16),0x45d9f3b);return ((n^(n>>>16))>>>0)/4294967296;};
  const spacing=width/count;
  return Array.from({length:count},(_,i)=>{
    const x=spacing*(i+.5)+(random(i*5)-.5)*spacing*.47;
    const narrow=width<85;
    return {x,root:Math.min(spacing*.42,(narrow?2.6:3.5)+random(i*5+1)*3.1),
      length:height*(.27+Math.pow(random(i*5+2),.8)*.66),bend:(random(i*5+3)-.5)*3.0,glint:random(i*5+4)};
  });
}
export function breakIcicles(bank,from,to,now){
  const a=Math.min(from,to),b=Math.max(from,to),n=bank.heights.length,step=bank.width/(n-1);
  let released=0;
  for(let i=1;i<n-1;i++){
    const x=i*step,d=x<a?a-x:x>b?x-b:0,r=Math.min(18,bank.width*.28);
    if(d>=r)continue;
    const t=1-d/r,amount=bank.heights[i]*.64*t*t;
    bank.heights[i]-=amount;released+=amount;
  }
  bank.touched=now;return released;
}
export function drawIcicles(ctx,bank){
  const w=bank.width,h=bank.height,n=bank.heights.length;
  ctx.clearRect(0,0,w,h);
  const ice=icicleShapes(w,h);
  for(const tooth of ice){
    const i=Math.max(1,Math.min(n-2,Math.round(tooth.x/w*(n-1))));
    const amount=Math.max(0,Math.min(1.05,bank.renderHeights[i]/Math.max(.1,bank.base[i])));
    if(amount<.035)continue;
    const x=tooth.x,root=tooth.root*Math.min(1,.55+amount*.45),tip=tooth.length*amount,bend=tooth.bend*amount;
    if(tip<1.5)continue;
    // Scalloped translucent roots, irregular tapered sides and a fine specular glint.
    const glass=ctx.createLinearGradient(x-root,0,x+root,0);
    glass.addColorStop(0,"rgba(161,198,229,.34)");
    glass.addColorStop(.22,"rgba(200,226,245,.68)");
    glass.addColorStop(.41,"rgba(240,249,255,.91)");
    glass.addColorStop(.56,"rgba(186,220,243,.67)");
    glass.addColorStop(.8,"rgba(125,177,218,.53)");
    glass.addColorStop(1,"rgba(217,240,255,.38)");
    ctx.fillStyle=glass;
    ctx.beginPath();ctx.moveTo(x-root,1.4);
    ctx.quadraticCurveTo(x-root*.55,0,x+root*.20,.6);
    ctx.quadraticCurveTo(x+root*.65,.7,x+root,1.6);
    ctx.bezierCurveTo(x+root*.72,tip*.26,x+bend+root*.25,tip*.64,x+bend+.23,tip);
    ctx.quadraticCurveTo(x+bend,tip+.65,x+bend-.32,tip-.1);
    ctx.bezierCurveTo(x+bend-root*.23,tip*.73,x-root*.66,tip*.35,x-root,1.4);
    ctx.closePath();ctx.fill();
    if(tip>6){
      ctx.beginPath();ctx.moveTo(x-root*.33,2);
      ctx.quadraticCurveTo(x-root*.15,tip*.49,x+bend-.25,tip*.83);
      ctx.lineWidth=.55;ctx.strokeStyle="rgba(242,251,255,.66)";ctx.lineCap="round";ctx.stroke();
    }
    ctx.globalAlpha=1;
  }
}
