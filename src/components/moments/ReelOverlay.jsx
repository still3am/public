/** Shared author, caption, and action placement for every entry in Moments. */
export default function ReelOverlay({info,actions,actionsLabel}){
 return <>
  <div className="reel-shade" aria-hidden="true"/>
  <div className="reel-overlay">
   <div className="reel-info">{info}</div>
   <div className="reel-actions" role="group" aria-label={actionsLabel}>{actions}</div>
  </div>
 </>;
}
