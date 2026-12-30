import GalleryContribute from "./GalleryContribute";
import GiphyPicker from "./GiphyPicker";
import {useState} from "react";
import {X,Check} from "lucide-react";
import {useAuth} from "@/lib/AuthContext";
import {useBannerGallery} from "@/hooks/useBannerGallery";
import {BANNER_PRESETS} from "@/lib/bannerPresets";
import ProfileMedia from "@/components/ProfileMedia";
import "./banner-gallery.css";
import "./marketplace-dialog.css";
export default function BannerGallery({busy=false,onClose,onSelect,onOpenGiphy,onGiphySelect,backgroundMode=false}){
 const {user}=useAuth();
 const {banners:sharedBanners,loading,error,deleting,remove}=useBannerGallery();
 const banners=[...(!backgroundMode&&user?.id?BANNER_PRESETS.filter(item=>item.ownerId===user.id):[]),...sharedBanners];
 const [selected,setSelected]=useState(""),[pending,setPending]=useState(""),[category,setCategory]=useState("images"),[showGiphy,setShowGiphy]=useState(false),[selectedGiphy,setSelectedGiphy]=useState(null);
 const banner=selectedGiphy||banners.find(item=>item.url===selected);
 const locked=busy||!!deleting;
 const visible=banners.filter(item=>category==="gifs"?!!(item.gifUrl||item.videoUrl):!(item.gifUrl||item.videoUrl));
 const categories=[{id:"images",label:"Images",count:banners.filter(item=>!(item.gifUrl||item.videoUrl)).length},{id:"gifs",label:"Animated",count:banners.filter(item=>!!(item.gifUrl||item.videoUrl)).length}];
 return <div className="public-banner-gallery marketplace-inner">
 <div className="sr-only">{backgroundMode?"Find an image or animation for this conversation.":"Find a scene for your profile."}</div>
 <button type="button" className="banner-gallery-giphy" disabled={locked} onClick={()=>onOpenGiphy?onOpenGiphy():setShowGiphy(true)}>Find a GIF on GIPHY <small>{backgroundMode?"Use it as this conversation’s background":"Use it as a banner and add it to the Marketplace"}</small></button>
 <div className="banner-gallery-tabs" role="group" aria-label="Banner type">{categories.map(tab=><button key={tab.id} type="button" disabled={locked} aria-pressed={category===tab.id} aria-controls="banner-gallery-results" onClick={()=>{if(category!==tab.id){setCategory(tab.id);setPending("");setSelected("");setSelectedGiphy(null);}}}>{tab.label}{!loading&&<span>{tab.count}</span>}</button>)}</div>
 {error&&<p role="alert" className="banner-gallery-error">{error}</p>}
 <div className="banner-gallery-scroll" id="banner-gallery-results" aria-label={category==="gifs"?"Animated banners":"Image banners"} aria-busy={loading}>
 {loading?<div className="banner-gallery-skeletons" role="status" aria-label="Loading banners">{[0,1,2,3].map(i=><span key={i}/>)}</div>:!visible.length?<div className="banner-gallery-empty"><strong>{category==="gifs"?"No animations yet":"No images yet"}</strong><p>{error?"Reopen the gallery to try again.":"New banners will appear here."}</p></div>:
 <div className="banner-gallery-grid">{visible.map(item=><div className="banner-gallery-item" key={item.id}>
 <button type="button" className="banner-gallery-choice" disabled={locked} aria-label={"Choose "+item.name+" banner"} aria-pressed={selected===item.url} onClick={()=>{setSelected(item.url);setSelectedGiphy(null);}}><ProfileMedia src={item.url} gifSrc={item.gifUrl} videoSrc={item.videoUrl} active={selected===item.url&&!locked&&!pending} className="banner-gallery-art"/><span className="banner-gallery-caption"><strong>{item.name}</strong>{item.source==="giphy"&&<small>GIPHY{item.creatorName?" · "+item.creatorName:""}</small>}{selected===item.url&&<span className="banner-gallery-selected" aria-label="Selected"><Check size={15} aria-hidden="true"/></span>}</span></button>
 {user?.role==="admin"&&!item.ownerId&&<button type="button" className="banner-gallery-delete" aria-label={"Delete "+item.name+" banner"} disabled={locked} onClick={()=>setPending(item.id)}><X size={14} aria-hidden="true"/></button>}
 {user?.role==="admin"&&pending===item.id&&<div className="banner-gallery-delete-confirm" role="group" aria-label={"Confirm deletion of "+item.name}><strong>Delete {item.name}?</strong><p>Remove from the gallery? Existing profile banners stay.</p><div><button type="button" disabled={locked} onClick={()=>setPending("")}>Cancel</button><button type="button" disabled={locked} onClick={async()=>{if(await remove(item.id)){if(selected===item.url)setSelected("");setPending("");}}}>{deleting===item.id?"Deleting…":"Delete banner"}</button></div></div>}
 </div>)}</div>}
 </div>
 {showGiphy&&<GiphyPicker kind="banner" disabled={locked} onClose={()=>setShowGiphy(false)} onSelect={item=>{if(onGiphySelect){onGiphySelect(item);return;}setSelected(item.url);setSelectedGiphy(item);setCategory("gifs");setShowGiphy(false);}}/>}
 <div className="banner-gallery-footer">{banner?<div className="banner-gallery-current"><ProfileMedia src={banner.url} gifSrc={banner.gifUrl} videoSrc={banner.videoUrl} active={false} className="banner-gallery-footer-art"/><span><strong>{banner.name}</strong><small>{banner.videoUrl?"Looping video":banner.gifUrl?"Animated GIF":"Image"}{backgroundMode?" · applies to this conversation":" · applies when you save your profile"}</small></span></div>:<p className="banner-gallery-prompt">{backgroundMode?"Choose an image or animation for both people in this conversation.":"Choose an image or animation to preview on your profile."}</p>}
 <div className="banner-gallery-actions"><button type="button" disabled={locked} onClick={onClose}>Cancel</button><button type="button" className="banner-gallery-confirm" disabled={locked||!banner} onClick={()=>onSelect(banner)}>{backgroundMode?"Use as background":"Use banner"}</button></div></div>
 {!backgroundMode&&<GalleryContribute kind="banner"/>}
 </div>;
}
