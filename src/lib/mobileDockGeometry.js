// Geometry for the opt-in phone navigation dock. No DOM or playback side effects.
export const MOBILE_DOCK_EDGES = Object.freeze(["bottom", "top", "left", "right"]);
const finite = (n, fallback = 0) => Number.isFinite(n) ? n : fallback;
const positive = n => Math.max(0, finite(n));
const clamp = (n, min, max) => Math.min(Math.max(min, max), Math.max(min, n));

export function mobileDockBounds({ width, height, x = 0, y = 0, safe = {}, playerHeight = 0, keyboard = false, margin = 10 } = {}) {
  const left = finite(x) + positive(safe.left) + positive(margin);
  const top = finite(y) + positive(safe.top) + positive(margin);
  const right = Math.max(left, finite(x) + positive(width) - positive(safe.right) - positive(margin));
  const bottom = Math.max(top, finite(y) + positive(height) - positive(safe.bottom) - positive(margin));
  const usableBottom = Math.max(top, bottom - positive(playerHeight));
  return { left, top, right, bottom, usableBottom, width: right - left, height: bottom - top, keyboard: !!keyboard };
}

export function mobileDockEligibleEdges(bounds, horizontalSize, verticalSize) {
  const edges = ["bottom"];
  const fitsHorizontal = positive(horizontalSize?.width) > 0 && positive(horizontalSize?.height) > 0 &&
    horizontalSize.width <= bounds.width && horizontalSize.height <= bounds.usableBottom - bounds.top;
  if (!bounds.keyboard && fitsHorizontal) edges.push("top");
  // A slim portrait rail is permitted only when the complete rail fits.
  const fitsVertical = positive(verticalSize?.width) > 0 && positive(verticalSize?.height) > 0 &&
    bounds.width >= 280 &&
    verticalSize.width <= Math.min(72, bounds.width / 4) &&
    verticalSize.height <= bounds.usableBottom - bounds.top;
  if (!bounds.keyboard && fitsVertical) edges.push("left", "right");
  return edges;
}

export function normalizeMobileDockEdge(edge) {
  return MOBILE_DOCK_EDGES.includes(edge) ? edge : "bottom";
}
export function effectiveMobileDockEdge(preference, edges, { searchExpanded = false } = {}) {
  const requested = normalizeMobileDockEdge(preference);
  // Existing search field is always keyboard-aware and horizontal. Do not erase preference.
  return searchExpanded || !edges.includes(requested) ? "bottom" : requested;
}

export function selectMobileDockEdge(point, bounds, edges, prior = "bottom", hysteresis = 18) {
  const previous = edges.includes(prior) ? prior : "bottom";
  if (!Number.isFinite(point?.x) || !Number.isFinite(point?.y)) return previous;
  const x = clamp(point.x, bounds.left, bounds.right), y = clamp(point.y, bounds.top, bounds.usableBottom);
  const distance = { left: x - bounds.left, right: bounds.right - x, top: y - bounds.top, bottom: bounds.usableBottom - y };
  const closest = edges.reduce((best, edge) => distance[edge] < distance[best] ? edge : best, previous);
  return distance[closest] + positive(hysteresis) < distance[previous] ? closest : previous;
}

export function mobileDockLanding(edge, bounds, size) {
  const width = Math.min(positive(size?.width), bounds.width);
  const height = Math.min(positive(size?.height), edge === "bottom" ? bounds.height : Math.max(0, bounds.usableBottom - bounds.top));
  const centerX = bounds.left + (bounds.width - width) / 2;
  const centerY = bounds.top + (bounds.usableBottom - bounds.top - height) / 2;
  if (edge === "left") return { left: bounds.left, top: centerY, width, height };
  if (edge === "right") return { left: bounds.right - width, top: centerY, width, height };
  if (edge === "top") return { left: centerX, top: bounds.top, width, height };
  // Bottom nav is BELOW the mini-player. The player reservation limits top/side
  // placements; the bottom nav owns the bottom edge as in the current app.
  return { left: centerX, top: bounds.bottom - height, width, height };
}

export function mobileDockDrag(point, grab, baseSize, bounds) {
  // Maintain the exact fractional grip across orientation changes.
  const width = positive(baseSize?.width), height = positive(baseSize?.height);
  const x = finite(point?.x, bounds.left), y = finite(point?.y, bounds.top);
  return {
    left: clamp(x - width * clamp(finite(grab?.x, .5), 0, 1), bounds.left, bounds.right - width),
    top: clamp(y - height * clamp(finite(grab?.y, .5), 0, 1), bounds.top, bounds.bottom - height)
  };
}

export function mobileDockRailSize(count){
 const n=Math.min(5,Math.max(2,Math.round(finite(count,5))));
 return {width:60,height:48*n+10+8+60};
}

// Plan both capsules as one vertical stack. Reserve a fixed player footprint
// instead of sampling its current top (which would chase itself during reflow).
export function mobileDockPlayerPlan({width,height,safe={},keyboard=false,count=5,hasPlayer=false,connectedTV=false}={}){
 const gap=8,vertical=mobileDockRailSize(count);
 const sidePlayerHeight=hasPlayer?(connectedTV?204:156):0;
 const bounds=mobileDockBounds({width,height,safe,keyboard,margin:12,playerHeight:sidePlayerHeight?sidePlayerHeight+gap:0});
 const horizontal={width:Math.min(520,bounds.width),height:64};
 const edges=mobileDockEligibleEdges(bounds,horizontal,vertical);
 const sideTop=mobileDockLanding("left",bounds,vertical).top;
 return {bounds,edges,vertical,sideTop,sidePlayerTop:sideTop+vertical.height+gap,sidePlayerHeight};
}
