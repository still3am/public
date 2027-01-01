// Winter particles are decorative, independent of audio and account data.
export function winterDefault(date = new Date()) {
  return date.getMonth() === 11 || date.getMonth() === 0;
}
export function snowPreference(value, date = new Date()) {
  return value === "on" ? true : value === "off" ? false : winterDefault(date);
}
export function snowCount(width, height) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return 0;
  return Math.max(20, Math.min(120, Math.round(width * height / 10500)));
}
export function makeSnowflake(width, height, random = Math.random) {
  return { x: random() * width, y: random() * height, size: .65 + random() * 1.45,
    speed: 15 + random() * 27, sway: 3 + random() * 12, phase: random() * Math.PI * 2,
    opacity: .18 + random() * .40 };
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
