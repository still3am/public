// Deterministic five-colour FLOW artwork for a playlist draft.
// Drawn locally so the studio always has a cover, then uploaded once on save.

const FLOW_SETS = [
  ["#ff5a3c", "#ffc93c", "#3ddc97", "#4d8dff", "#b06bff"],
  ["#ff3d7f", "#ff9f3d", "#ffe14d", "#3ddc97", "#4d7cff"],
  ["#4d7cff", "#8f5cff", "#ff5ca8", "#ff8a4d", "#ffd24d"],
  ["#3ddc97", "#4d7cff", "#b06bff", "#ff5a3c", "#ffc93c"],
  ["#ffd24d", "#ff8a4d", "#ff5a8a", "#8f5cff", "#3ec9ff"],
];

function hash(value) {
  const text = String(value || "public");
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function flowColors(seed) {
  return FLOW_SETS[hash(seed) % FLOW_SETS.length];
}

// Five soft colour fields folding over charcoal, saved as a square PNG File.
export async function makeFlowCover(seed, size = 1000) {
  const colors = flowColors(seed);
  const h = hash(seed);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#0d0d10";
  ctx.fillRect(0, 0, size, size);

  const stops = colors.map((color, index) => ({
    color,
    x: 0.12 + (((h >> (index * 5 + 1)) % 76) / 100),
    y: 0.12 + (((h >> (index * 7 + 3)) % 76) / 100),
    r: 0.42 + (((h >> (index * 3 + 2)) % 34) / 100),
  }));

  ctx.globalCompositeOperation = "lighter";
  for (const stop of stops) {
    const gradient = ctx.createRadialGradient(
      stop.x * size, stop.y * size, 0,
      stop.x * size, stop.y * size, stop.r * size
    );
    gradient.addColorStop(0, stop.color + "d9");
    gradient.addColorStop(0.5, stop.color + "5c");
    gradient.addColorStop(1, stop.color + "00");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }

  ctx.globalCompositeOperation = "source-over";
  const shade = ctx.createLinearGradient(0, 0, 0, size);
  shade.addColorStop(0, "rgba(255,255,255,0.10)");
  shade.addColorStop(0.5, "rgba(0,0,0,0)");
  shade.addColorStop(1, "rgba(0,0,0,0.5)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, size, size);

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  return new File([blob], "flow-cover.png", { type: "image/png" });
}