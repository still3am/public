import {Link} from 'react-router-dom';
import {Check,Clock3} from 'lucide-react';
export default function ArtistApplicationStatus({application,onRefresh}){
 const approved=application.status==='approved';
 return <section className="upload-publish-panel artist-status" role="status">
  {approved?<Check size={30}/>:<Clock3 size={30}/>}
  <h2 className="text-2xl font-semibold">{approved?'You’re approved.':'Your application is in review.'}</h2>
  <p>{approved?'Artist access is ready. Open Upload to share your music.':'Your application has been saved for the admin review team. You can keep listening while it is reviewed.'}</p>
  <p className="text-xs text-muted-foreground break-all">Application reference: {application.id}</p>
  {application.review_note&&<p>{application.review_note}</p>}
  <div className="flex flex-wrap gap-3 mt-5"><Link className="upload-primary" to={approved?'/upload':'/'}>{approved?'Upload music':'Keep listening'}</Link><button type="button" className="playlist-action" onClick={onRefresh}>Check status</button></div>
 </section>;
}
