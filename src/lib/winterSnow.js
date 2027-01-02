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
    opacity: .28 + random() * .43, note: random() < .14 };
}
export function advanceSnowflake(flake, seconds, width, height) {
  const dt = Math.min(.1, Math.max(0, Number.isFinite(seconds) ? seconds : 0));
  flake.phase += dt * .85;
  flake.x += Math.sin(flake.phase) * flake.sway * dt;
  flake.y += flake.speed * dt;
  if (flake.y > height + 5) flake.y = -5;
  if (flake.x < -5) flake.x = width + 5;
  if (flake.x > width + 5) flake.x = -5;
  return flake;
}

// Tiny vector notes, not colored emoji; the flake's drift and opacity stay the same.
export function paintSnowflake(ctx, flake) {
  ctx.globalAlpha=flake.opacity;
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
  ctx.globalAlpha=Math.min(.86,flake.opacity+.12);
  ctx.strokeStyle="#9bc5eb";
  ctx.lineWidth=1.15;
  ctx.lineCap="round";
  ctx.beginPath();ctx.ellipse(-1.4,2.4,1.9,1.25,-.35,0,Math.PI*2);ctx.fill();
  ctx.beginPath();ctx.moveTo(.4,2);ctx.lineTo(.4,-4.8);ctx.quadraticCurveTo(3.6,-4.1,3.5,-1.25);ctx.stroke();
  ctx.restore();
}
