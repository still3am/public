// Scroll-intent accumulator. Native scrolling remains in charge.
export const initialDockCollapse = () => ({ collapsed: false, direction: 0, travel: 0 });
export function mobileDockCollapseStep(state, { delta = 0, scrollTop = 0, enabled = true, blocked = false, intentional = true, reset = false } = {}) {
 if (!enabled || blocked || reset || scrollTop <= 8) return initialDockCollapse();
 if (!intentional || !Number.isFinite(delta) || Math.abs(delta) < 1) return state;
 const direction = Math.sign(delta);
 const travel = (state.direction === direction ? state.travel : 0) + Math.min(72, Math.abs(delta));
 const collapsed = direction > 0 && travel >= 54 ? true : direction < 0 && travel >= 24 ? false : state.collapsed;
 return { collapsed, direction, travel: Math.min(travel, 72) };
}
export function isInwardDockSwipe(edge, dx, dy, threshold = 24) {
 if (!Number.isFinite(dx) || !Number.isFinite(dy)) return false;
 if (edge === "top" || edge === "bottom") return Math.abs(dy) >= Math.abs(dx) * 1.3 && (edge === "top" ? dy : -dy) >= threshold;
 if (edge === "left" || edge === "right") return Math.abs(dx) >= Math.abs(dy) * 1.3 && (edge === "left" ? dx : -dx) >= threshold;
 return false;
}
