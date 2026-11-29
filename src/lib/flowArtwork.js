// Deterministic neutral artwork for a playlist draft: black, white and gray
// fields only, so every playlist surface stays monochrome.
// Drawn locally so the studio always has a cover, then uploaded once on save.

const FLOW_SETS = [
  ["#2a2a2f", "#45454b", "#6c6c74", "#9a9aa2", "#cfcfd5"],
  ["#232328", "#3b3b42", "#5e5e66", "#8b8b93", "#bdbdc4"],
  ["#313136", "#4d4d54", "#73737b", "#a1a1a9", "#d8d8dd"],
  ["#26262b", "#404047", "#66666e", "#94949c", "#c6c6cc"],
  ["#2e2e33", "#48484f", "#6f6f77", "#9e9ea6", "#d2d2d8"],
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

// Five soft gray fields folding over charcoal, saved as a square PNG File.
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