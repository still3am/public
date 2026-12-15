import {BrandMark} from '@/components/Logo';
import {useEffect,useRef,useState} from "react";
import {Tabs,TabsContent,TabsList,TabsTrigger} from "@/components/ui/tabs";
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from "@/components/ui/dialog";
import AvatarPicker from "./AvatarPicker";
import BannerGallery from "./BannerGallery";
import GiphyPicker from "./GiphyPicker";
import "./marketplace-dialog.css";

export default function ProfileMarketplace({kind="avatars",user,busy=false,onClose,onSelectAvatar,onSelectBanner,onSelectBackground=undefined,onAvatarUpload,onEditPhoto,error,allowMotion=false,backgroundMode=false}){
 const [activeKind,setActiveKind]=useState(kind==="banners"?"banners":"avatars");
 const [showGiphy,setShowGiphy]=useState(false);
 const activeTab=useRef(null);
 useEffect(()=>setActiveKind(kind==="banners"?"banners":"avatars"),[kind]);
 const locked=busy;
 const chooseGiphy=item=>{
  setShowGiphy(false);
  const asset={...item,url:item.gifUrl,gifUrl:item.gifUrl,source:"giphy"};
  if(backgroundMode)onSelectBackground?.(asset);
  else if(item.kind==="banner")onSelectBanner?.(asset);
  else onSelectAvatar?.(asset);
  onClose?.();
 };
 const chooseBackground=asset=>{onSelectBackground?.(asset);onClose?.();};
 return <Dialog open onOpenChange={open=>{if(!open&&!locked)onClose?.();}}>
  <DialogContent className="public-marketplace-dialog public-marketplace-unified" aria-describedby="profile-marketplace-description" onOpenAutoFocus={event=>{
   if(activeTab.current){event.preventDefault();activeTab.current.focus({preventScroll:true});}
  }}>
   <DialogHeader className="marketplace-header">
    <DialogTitle><BrandMark/> Marketplace</DialogTitle>
    <DialogDescription id="profile-marketplace-description">{backgroundMode?"Choose an image, GIF, or clip from the PUBLIC Marketplace for this conversation.":"Choose an avatar or a banner for your profile."}</DialogDescription>
   </DialogHeader>
   <Tabs value={activeKind} onValueChange={setActiveKind} activationMode="manual" className="marketplace-kind-content">
    <TabsList className="marketplace-kind-tabs" aria-label="Marketplace type">
     <TabsTrigger ref={activeKind==="avatars"?activeTab:null} value="avatars">Avatars</TabsTrigger>
     <TabsTrigger ref={activeKind==="banners"?activeTab:null} value="banners">Banners</TabsTrigger>
    </TabsList>
    <TabsContent value="avatars" className="marketplace-kind-panel mt-0">
     <AvatarPicker user={user} busy={busy} backgroundMode={backgroundMode} onClose={onClose} onSelect={value=>{if(backgroundMode)chooseBackground(value);else{onSelectAvatar?.(value);onClose?.();}}} onUpload={onAvatarUpload} onEditPhoto={onEditPhoto} error={error} allowMotion={allowMotion} onOpenGiphy={()=>setShowGiphy(true)} onGiphySelect={chooseGiphy}/>
    </TabsContent>
    <TabsContent value="banners" className="marketplace-kind-panel mt-0">
     <BannerGallery busy={busy} backgroundMode={backgroundMode} onClose={onClose} onSelect={banner=>{if(backgroundMode)chooseBackground(banner);else{onSelectBanner?.(banner);onClose?.();}}} onOpenGiphy={()=>setShowGiphy(true)} onGiphySelect={chooseGiphy}/>
    </TabsContent>
   </Tabs>
   {showGiphy&&<GiphyPicker kind={activeKind==="banners"?"banner":"avatar"} disabled={busy} onClose={()=>setShowGiphy(false)} onSelect={chooseGiphy}/>}
  </DialogContent>
 </Dialog>;
}
