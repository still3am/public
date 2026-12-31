// An account transition invalidates scheduled history writes immediately.
export function historyRowsFor(state,owner){
 return state?.owner===owner&&Array.isArray(state.rows)?state.rows:[];
}
export function createSearchHistoryGuard(initialOwner){
 let owner=initialOwner,epoch=0,active=true;
 return {
  sync(next){if(next!==owner){owner=next;epoch++;active=true;}},
  revoke(){epoch++;active=false;},
  capture(){return {owner,epoch};},
  valid(stamp){return active&&stamp?.owner===owner&&stamp?.epoch===epoch;}
 };
}
