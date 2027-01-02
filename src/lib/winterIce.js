// Ice belongs to the *underside* of a top-docked control. Stable procedural
// shapes avoid a repeating row of triangular spikes or a blue opaque bar.
export function winterDockKind(edge){return edge==="top"?"icicles":"snow";}
export function icicleShapes(width,height){
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)return [];
  const count=Math.max(4,Math.min(24,Math.round(width/19)));
  const random=i=>{let n=Math.imul(i+119,0x45d9f3b);n=Math.imul(n^(n>>>16),0x45d9f3b);return ((n^(n>>>16))>>>0)/4294967296;};
  const spacing=width/count,ice=[];
  for(let i=0;i<count;i++){
    const x=spacing*(i+.5)+(random(i*7)-.5)*spacing*.66;
    const narrow=width<85,roll=random(i*7+2);
    // Deliberately mixed generations: a few long hanging drops beside short new ice.
    const lengthRatio=i%4===1 ? .88+roll*.07 : i%4===0 ? .32+roll*.17 : .52+Math.pow(roll,.8)*.36;
    const mainLength=height*lengthRatio;
    const root=Math.min(spacing*.44,(narrow?2.0:2.7)+Math.pow(random(i*7+1),1.5)*5.2);
    ice.push({id:i*2,x,root,length:mainLength,bend:(random(i*7+3)-.5)*5.0,glint:random(i*7+4),shoulder:.16+random(i*7+5)*.32,small:false});
    // Denser clusters of small new ice fill the gaps without making a solid strip.
    if((!narrow&&random(i*7+5)>.17)||(narrow&&i%3===1)){
      const side=random(i*7+6)>.5?1:-1;
      ice.push({id:i*2+1,x:Math.max(2,Math.min(width-2,x+side*root*.80)),root:root*.45,length:mainLength*(.25+random(i*7+6)*.42),bend:side*1.8,glint:random(i*7+1),shoulder:.22+random(i*7+4)*.23,small:true});
    }
  }
  return ice.sort((a,b)=>a.small===b.small?0:a.small?-1:1);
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
function iceAmount(bank,tooth){
  const n=bank.heights.length,i=Math.max(1,Math.min(n-2,Math.round(tooth.x/bank.width*(n-1))));
  const grown=Math.max(0,Math.min(1.05,bank.renderHeights[i]/Math.max(.1,bank.base[i])));
  const cut=bank.iceCuts?.[tooth.id]?.remaining??1;
  return {amount:grown*cut,cut};
}
export function drawIcicles(ctx,bank){
  const w=bank.width,h=bank.height;
  ctx.clearRect(0,0,w,h);
  for(const tooth of icicleShapes(w,h)){
    const {amount,cut}=iceAmount(bank,tooth);
    if(amount<.035)continue;
    const x=tooth.x,root=tooth.root*Math.min(1,.63+amount*.37),tip=tooth.length*amount,bend=tooth.bend*amount;
    if(tip<1.5)continue;
    // A thin frozen root ties each group into the glass edge. Its clear body
    // carries irregular facets and a milky root with a transparent end.
    const glass=ctx.createLinearGradient(x-root,0,x+root,0);
    glass.addColorStop(0,"rgba(124,171,211,.50)");
    glass.addColorStop(.19,"rgba(205,230,250,.76)");
    glass.addColorStop(.37,"rgba(245,252,255,.96)");
    glass.addColorStop(.55,"rgba(184,217,243,.62)");
    glass.addColorStop(.78,"rgba(92,151,199,.52)");
    glass.addColorStop(1,"rgba(225,245,255,.62)");
    if(!tooth.small){
      const rim=ctx.createLinearGradient(0,0,0,Math.min(8,tip*.25+3));
      rim.addColorStop(0,"rgba(224,245,255,.76)");rim.addColorStop(1,"rgba(146,195,232,.04)");
      ctx.fillStyle=rim;ctx.beginPath();ctx.ellipse(x,2.1,root*1.22,Math.min(3.2,tip*.16),0,0,Math.PI*2);ctx.fill();
    }
    ctx.fillStyle=glass;
    ctx.beginPath();ctx.moveTo(x-root,2.4);
    ctx.quadraticCurveTo(x-root*.76,.2,x+root*.03,.8);
    ctx.quadraticCurveTo(x+root*.77,.3,x+root,2.1);
    ctx.bezierCurveTo(x+root*.93,tip*tooth.shoulder,x+root*.34,tip*.44,x+bend+root*.29,tip*.63);
    if(cut<.79){
      ctx.quadraticCurveTo(x+bend+root*.20,tip*.83,x+bend+root*.25,tip-.9);
      ctx.lineTo(x+bend-.3,tip);ctx.lineTo(x+bend-root*.22,tip-1.1);
    }else{
      ctx.bezierCurveTo(x+bend+root*.21,tip*.79,x+bend+.50,tip*.95,x+bend+.18,tip);
      ctx.quadraticCurveTo(x+bend,tip+.5,x+bend-.25,tip-.1);
    }
    ctx.bezierCurveTo(x+bend-root*.20,tip*.77,x-root*.45,tip*.56,x-root*.70,tip*tooth.shoulder);
    ctx.quadraticCurveTo(x-root*.86,tip*.13,x-root,2.4);
    ctx.closePath();
    // A soft baby-blue bloom makes each hanging drop feel like frosted ice.
    ctx.save();ctx.shadowColor="rgba(135,195,240,.37)";ctx.shadowBlur=2.3;ctx.fill();ctx.restore();
    const frost=ctx.createLinearGradient(0,0,0,Math.max(2,tip));
    frost.addColorStop(0,"rgba(245,252,255,.69)");frost.addColorStop(.24,"rgba(230,244,253,.22)");frost.addColorStop(1,"rgba(172,211,239,0)");
    ctx.fillStyle=frost;ctx.fill();
    ctx.lineWidth=.34;ctx.strokeStyle="rgba(129,174,211,.24)";ctx.lineJoin="round";ctx.stroke();
    if(tip>6){
      ctx.beginPath();ctx.moveTo(x-root*.36,2.4);
      ctx.quadraticCurveTo(x-root*.16,tip*.42,x+bend-.27,tip*.78);
      ctx.lineWidth=tooth.small ? .42 : .72;ctx.strokeStyle="rgba(244,253,255,.78)";ctx.lineCap="round";ctx.stroke();
      if(tooth.glint>.30&&!tooth.small){
        ctx.beginPath();ctx.moveTo(x+root*.40,3);ctx.quadraticCurveTo(x+root*.16,tip*.45,x+bend+.32,tip*.73);
        ctx.lineWidth=.46;ctx.strokeStyle="rgba(94,150,199,.53)";ctx.stroke();
      }
      // Sparse narrow internal facets catch light without turning the ice opaque.
      if(!tooth.small&&tip>24){
        ctx.beginPath();ctx.moveTo(x-root*.05,4);
        ctx.bezierCurveTo(x-root*.07,tip*.21,x+bend-root*.10,tip*.52,x+bend-.10,tip*.67);
        ctx.lineWidth=.32;ctx.strokeStyle="rgba(232,249,255,.8)";ctx.stroke();
      }
    }
  }
}
/** Break only the icicles actually touched. Other ice stays in place. */
export function breakIciclePieces(bank,from,to,y,now){
  if(!bank||bank.kind!=="icicles"||![from,to,y,now].every(Number.isFinite))return [];
  const a=Math.min(from,to),b=Math.max(from,to),pieces=[];
  bank.iceCuts??={};
  const candidates=icicleShapes(bank.width,bank.height).filter(tooth=>{
    const d=tooth.x<a?a-tooth.x:tooth.x>b?tooth.x-b:0;
    const current=iceAmount(bank,tooth);
    return d<12&&y>=-5&&y<=tooth.length*current.amount+7&&current.amount>.55&&current.cut>.82&&tooth.length*current.amount>6;
  }).sort((a,b)=>Math.abs(a.x-to)-Math.abs(b.x-to));
  for(const tooth of candidates.slice(0,2)){
    const current=iceAmount(bank,tooth);
    const remaining=.30+tooth.glint*.17;
    const length=tooth.length*current.amount,broken=length*(1-remaining);
    if(broken<3)continue;
    bank.iceCuts[tooth.id]={remaining,touched:now};
    pieces.push({x:tooth.x+tooth.bend*remaining,y:length*remaining,length:broken,width:Math.max(1.5,tooth.root*.88),bend:tooth.bend});
  }
  return pieces;
}
export function advanceIcicleCuts(bank,dt,now){
  if(!bank.iceCuts)return false;
  let active=false;
  for(const id of Object.keys(bank.iceCuts)){
    const cut=bank.iceCuts[id];
    if(now-cut.touched>850)cut.remaining+=(1-cut.remaining)*(1-Math.exp(-dt*.9));
    if(cut.remaining>.995)delete bank.iceCuts[id];else active=true;
  }
  return active;
}
export function addFallingIce(shards,pieces,box,dx=0,random=Math.random){
  const direction=Math.max(-85,Math.min(85,dx*3));
  for(const p of pieces){
    shards.push({x:box.x+p.x,y:box.y+p.y,length:p.length,width:p.width,
      vx:direction+(random()-.5)*34,vy:18+random()*22,rotation:(random()-.5)*.27,spin:(random()-.5)*2.2,age:0,life:2.1+random()*.65});
  }
  if(shards.length>24)shards.splice(0,shards.length-24);
}
export function advanceFallingIce(shard,seconds,height){
  const dt=Math.max(0,Math.min(.1,seconds||0));
  shard.age+=dt;shard.x+=shard.vx*dt;shard.y+=shard.vy*dt;
  shard.vx*=Math.exp(-dt*.65);shard.vy=Math.min(430,shard.vy+280*dt);
  shard.rotation+=shard.spin*dt;
  return shard.age<shard.life&&shard.y<height+25;
}
export function paintFallingIce(ctx,shard){
  ctx.save();ctx.translate(shard.x,shard.y);ctx.rotate(shard.rotation);
  ctx.globalAlpha=Math.min(1,(shard.life-shard.age)*1.9);
  const w=shard.width,len=shard.length;
  const glass=ctx.createLinearGradient(-w,0,w,0);
  glass.addColorStop(0,"rgba(137,180,216,.55)");glass.addColorStop(.42,"rgba(241,251,255,.93)");glass.addColorStop(.72,"rgba(176,215,240,.66)");glass.addColorStop(1,"rgba(111,161,207,.40)");
  ctx.shadowColor="rgba(135,195,240,.37)";ctx.shadowBlur=2.0;ctx.fillStyle=glass;ctx.beginPath();ctx.moveTo(-w*.53,0);ctx.lineTo(-w*.14,1.5);ctx.lineTo(w*.13,.3);ctx.lineTo(w*.54,1.2);
  ctx.quadraticCurveTo(w*.32,len*.45,.3,len);ctx.quadraticCurveTo(-.2,len+.4,-.38,len-.2);
  ctx.quadraticCurveTo(-w*.36,len*.5,-w*.53,0);ctx.closePath();ctx.fill();ctx.strokeStyle="rgba(129,174,211,.24)";ctx.lineWidth=.34;ctx.stroke();
  ctx.restore();
}
