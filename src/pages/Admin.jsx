import AutoRecover from "@/components/AutoRecover";
import PublicOpening from "@/components/PublicOpening";
import {ContentRows} from "@/components/ContentSkeleton";
import {BrandMark} from '@/components/Logo';
import { playlistDatabase } from '@/api/base44Client';
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { LayoutDashboard, Music2, Flag, Users, LifeBuoy, Settings2, ChevronRight, RefreshCw, ArrowUpRight } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { base44 } from "@/api/base44Client";
import "@/components/admin/admin-dashboard.css";

const MusicRequests = lazy(() => import("@/pages/MusicRequests"));
const CatalogReview = lazy(() => import('@/components/admin/CatalogReview'));
const Music = lazy(() => import("@/components/admin/ApprovalsManager"));
const GenreTool = lazy(() => import("@/components/admin/GenreTool"));
const Reports = lazy(() => import("@/components/admin/ReportsManager"));
const Members = lazy(() => import("@/components/admin/UsersManager"));
const Support = lazy(() => import("@/components/admin/SupportInbox"));
const Feedback = lazy(() => import("@/components/admin/SuggestionsManager"));
const Uploads = lazy(() => import("@/components/admin/UploadSwitch"));
const Banner = lazy(() => import("@/components/admin/BannerEditor"));
const SECTIONS = [
{ id: "overview", label: "Overview", icon: LayoutDashboard, description: "" },
{ id: "music", label: "Music", icon: Music2, description: "Review uploads and manage the catalog." },
{ id: "requests", label: "Song requests", icon: Music2, description: "See the songs listeners want and link approved recordings." },
{ id: "reports", label: "Reports", icon: Flag, description: "Review reported content and protect the community." },
{ id: "members", label: "Members", icon: Users, description: "Find accounts and manage community access." },
{ id: "support", label: "Support", icon: LifeBuoy, description: "Help members and review their feedback." },
{ id: "settings", label: "Settings", icon: Settings2, description: "Control uploads and the app announcement banner." }];

const METRICS = [
{ key: "pending", label: "Music awaiting review", section: "music", icon: Music2 },
{ key: "reports", label: "Open reports", section: "reports", icon: Flag },
{ key: "support", label: "Support requests", section: "support", icon: LifeBuoy },
{ key: "members", label: "Registered members", section: "members", icon: Users }];

function Dashboard() {
  const [params, setParams] = useSearchParams(),[stats, setStats] = useState({}),[loading, setLoading] = useState(false),[failed, setFailed] = useState(false),[feedback, setFeedback] = useState(false);
  const musicView=Math.max(0,["submissions","reviews","genres"].indexOf(params.get("view")));
  const setMusicView=index=>setParams({section:"music",view:["submissions","reviews","genres"][index]});
  const version = useRef(0),section = SECTIONS.find((item) => item.id === params.get("section")) || SECTIONS[0];
  const choose = id => {if(id==="music")return setMusicView(stats.catalog>0 && stats.submissions===0?1:0);setParams(id==="overview"?{}:{section:id});};
  useEffect(()=>{document.querySelector('.admin-section-nav [aria-current="page"]')?.scrollIntoView({block:"nearest",inline:"nearest"});},[section.id]);
  async function refresh() {
    const request = ++version.current;setLoading(true);setFailed(false);
    const results = await Promise.allSettled([Promise.all([playlistDatabase.entities.Track.count({ approval_status: "pending" }),base44.entities.CatalogSubmission.count({status:"pending"})]), base44.entities.Report.count({ status: "pending" }), base44.entities.SupportTicket.count({ status: "open" })]);
    if (request !== version.current) return;
    setStats(() => {const next = {};results.forEach((result, index) => {if(index===0 && result.status==="fulfilled"){next.catalog=result.value[0];next.submissions=result.value[1];next.pending=next.catalog+next.submissions;}else if (result.status === "fulfilled" && typeof result.value === "number") next[METRICS[index].key] = result.value;});return next;});
    setFailed(results.some((result) => result.status === "rejected"));setLoading(false);
  }
  useEffect(() => {if (section.id === "overview") refresh();return () => {version.current++;};}, [section.id]);
  return <div className="admin-workspace">
  <header className="admin-workspace-header"><div><h1><BrandMark/> Admin</h1></div><Link to="/" aria-label="Return to Public">Open Public<ArrowUpRight size={16} /></Link></header>
  <div className="admin-workspace-layout"><nav className="admin-section-nav" aria-label="Admin sections">{SECTIONS.map((item) => <button type="button" key={item.id} onClick={() => choose(item.id)} aria-current={section.id === item.id ? "page" : undefined} aria-pressed={section.id===item.id}><item.icon size={18} /><span>{item.label}</span></button>)}</nav>
   <div className="admin-workspace-main"><header className="admin-section-heading"><div><h2 aria-live="polite" aria-atomic="true">{section.label}</h2>{section.description && <p>{section.description}</p>}</div>{section.id === "overview" && <button type="button" onClick={refresh} disabled={loading} aria-label="Refresh dashboard counts"><RefreshCw size={17} className={loading ? "animate-spin" : ""} /></button>}</header>
    {section.id === "overview" ? <>
     {failed && <p className="admin-refresh-note" role="status">Some counts are unavailable. Updating automatically.<AutoRecover scope="admin-counts" disabled={loading} run={refresh}/></p>}
     <section className="admin-inbox" aria-label="Review queues" aria-busy={loading}>
       {METRICS.slice(0,3).map(metric=><button key={metric.key} onClick={()=>choose(metric.section)}>
         <span className="admin-symbol"><metric.icon size={20}/></span>
         <span>{metric.label}</span>
         <strong data-open={stats[metric.key]>0}>{stats[metric.key]?.toLocaleString() ?? (loading?"…":"—")}</strong>
         <ChevronRight size={16}/>
       </button>)}
     </section>
     <h3 className="admin-group-title">Manage</h3>
     <div className="admin-manage">
       <button onClick={()=>choose("members")}><Users size={20}/><span>Members<small>Manage accounts and access</small></span><ChevronRight size={16}/></button>
       <button onClick={()=>choose("requests")}><Music2 size={20}/><span>Song requests<small>See what listeners want</small></span><ChevronRight size={16}/></button>
       <Link to="/unfinished-uploads"><ArrowUpRight size={20}/><span>Your unfinished uploads<small>Complete details on your private files</small></span><ChevronRight size={16}/></Link>
       <button onClick={()=>choose("settings")}><Settings2 size={20}/><span>Settings<small>Access, ownership and banner</small></span><ChevronRight size={16}/></button>
     </div>
    </> : <Suspense fallback={<ContentRows count={4} label={`Opening ${section.label.toLowerCase()}…`}/>}>
     {section.id === "music" && <><div className="admin-support-switch" role="group" aria-label="Music view">{["Submissions","Catalog reviews","Genres"].map((label,i)=><button key={label} aria-pressed={musicView===i} onClick={()=>setMusicView(i)}>{label}</button>)}</div>{musicView===0?<CatalogReview/>:musicView===1?<Music/>:<GenreTool/>}</>}{section.id === "requests" && <MusicRequests embedded />}{section.id === "reports" && <Reports />}{section.id === "members" && <Members />}
     {section.id === "support" && <><div className="admin-support-switch" role="group" aria-label="Support view"><button aria-pressed={!feedback} onClick={() => setFeedback(false)}>Requests</button><button aria-pressed={feedback} onClick={() => setFeedback(true)}>Suggestions</button></div>{feedback ? <Feedback /> : <Support />}</>}
     {section.id === "settings" && <div className="admin-settings-grid"><section><h3>Music protection & ownership</h3><Link className="underline" to="/ownership">Review options</Link></section><section><h3>Upload access</h3><Uploads /></section><section><h3>Announcements</h3><Banner /></section></div>}
    </Suspense>}
   </div>
  </div>
 </div>;
}
export default function Admin() {
  const { user, isLoadingAuth } = useAuth();
  if (isLoadingAuth) return <PublicOpening message="Checking administrator access…"/>;
  if (user?.role !== "admin") return <div className="p-8 text-center"><p>You do not have access to this area.</p><Link to="/" className="underline">Return home</Link></div>;
  return <Dashboard key={user.id} />;
}