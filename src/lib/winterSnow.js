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
    opacity: .28 + random() * .43, note: random() < .14, vx:0, vy:0, reveal:1 };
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
    ctx.beginPath();ctx.ellipse(flake.x,flake.y,flake.size,flake.size*1.28,flake.phase,0,Math.PI*2);ctx.fill();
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
