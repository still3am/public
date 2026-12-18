// Use one threshold in the feed and the album so a gesture can never do both.
export function isMomentDiscoverSwipe(dx,dy){
 return Number.isFinite(dx)&&Number.isFinite(dy)&&dx<=-58&&Math.abs(dx)>=Math.abs(dy)*1.45;
}
