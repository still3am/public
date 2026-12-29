import {Link} from "react-router-dom";
import './content-skeleton.css';
/** Loading placeholders preserve the shape of the real page and expose meaningful
 * status to assistive technology without a spinning or focusable control. */
export function ContentCards({label='Loading music…',count=6,className='library-music-grid',padded=false}){
 return <div role="status" aria-label={label} className={className+" pm-card-skeletons"}>{Array.from({length:count},(_,index)=><div aria-hidden="true" className={"pm-skeleton-card"+(padded?" pm-skeleton-padded":"")} key={index}><div className="pm-skeleton-art"/><div className="pm-skeleton-title"/><div className="pm-skeleton-subtitle"/></div>)}</div>
}
export function ContentRows({label='Loading results…',count=5}){
 return <div className="pm-row-skeletons" role="status" aria-label={label}>{Array.from({length:count},(_,index)=><div aria-hidden="true" className="pm-skeleton-row" key={index}><div className="pm-skeleton-row-art"/><div><div className="pm-skeleton-title"/><div className="pm-skeleton-subtitle"/></div><span className="pm-skeleton-action"/></div>)}</div>
}
export function RouteLoading({moments=false}){
 if(moments)return <div className="pm-reel-loading" role="status" aria-label="Opening Moments">
   <Link to="/" className="pm-reel-loading-back" aria-label="Back to Home">‹</Link>
   <div aria-hidden="true" className="pm-reel-loading-art"/><p>Opening Moments…</p>
 </div>;
 return <div className="pm-route-loading"><p role="status" className="text-sm font-medium text-muted-foreground mb-4">Opening this page…</p><ContentRows count={5} label="Loading page content"/></div>;
}
