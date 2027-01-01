// Scroll-intent accumulator. Native scrolling remains in charge.
export const initialDockCollapse = () => ({ collapsed: false, direction: 0, travel: 0 });
export function mobileDockCollapseStep(state, { delta = 0, scrollTop = 0, enabled = true, blocked = false, intentional = true, reset = false } = {}) {
 if (!enabled || reset) return initialDockCollapse();
 // Blocking, a programmatic scroll, and native overscroll are not requests
 // to open the dock. Discard partial travel, but preserve its visibility.
 if (blocked || !intentional) return resetDockCollapseTravel(state);
 if (!Number.isFinite(delta) || Math.abs(delta) < 1) return state;
 if(scrollTop<=8&&delta>0)return resetDockCollapseTravel(state);
 const direction = Math.sign(delta);
 const travel = (state.direction === direction ? state.travel : 0) + Math.min(72, Math.abs(delta));
 const collapsed = direction > 0 && travel >= 54 ? true : direction < 0 && travel >= 44 ? false : state.collapsed;
 return { collapsed, direction, travel: Math.min(travel, 72) };
}
export function isInwardDockSwipe(edge, dx, dy, threshold = 24) {
 if (!Number.isFinite(dx) || !Number.isFinite(dy)) return false;
 if (edge === "top" || edge === "bottom") return Math.abs(dy) >= Math.abs(dx) * 1.3 && (edge === "top" ? dy : -dy) >= threshold;
 if (edge === "left" || edge === "right") return Math.abs(dx) >= Math.abs(dy) * 1.3 && (edge === "left" ? dx : -dx) >= threshold;
 return false;
}

// Each new gesture starts fresh; keep the actual collapsed state intact.
export const resetDockCollapseTravel = state => ({ ...state, direction: 0, travel: 0 });
// Direct finger-driven reveal, measured along the inward dock normal.
export function dockRevealProgress(edge, dx, dy, travel = 48) {
 if (!Number.isFinite(dx) || !Number.isFinite(dy) || !Number.isFinite(travel) || travel <= 6) return 0;
 const vertical = edge === "top" || edge === "bottom";
 if (!vertical && edge !== "left" && edge !== "right") return 0;
 const inward = edge === "top" ? dy : edge === "bottom" ? -dy : edge === "left" ? dx : -dx;
 const cross = Math.abs(vertical ? dx : dy);
 if (inward <= 6 || inward < cross * 1.3) return 0;
 return Math.max(0, Math.min(1, (inward - 6) / (travel - 6)));
}

export function dockScrollIntentMatches(delta,direction,until,now,suppressRevealUntil=0){
 if(!Number.isFinite(delta)||direction===0||Math.sign(delta)!==direction||now>=until)return false;
 return direction>0||now>=suppressRevealUntil;
}
export function dockScrollDirection(dx,dy){
 if(!Number.isFinite(dx)||!Number.isFinite(dy)||Math.abs(dy)<1||Math.abs(dy)<=Math.abs(dx)*1.3)return 0;
 return Math.sign(dy);
}

// A swipe on the expanded dock is deliberately the mirror of a grip pull.
export const dockHideProgress=(edge,dx,dy)=>dockRevealProgress(edge,-dx,-dy);
export const isOutwardDockSwipe=(edge,dx,dy,threshold=32)=>isInwardDockSwipe(edge,-dx,-dy,threshold);
