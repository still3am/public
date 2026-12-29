import { Image } from "@/components/ui/image";
import { Disc3 } from "lucide-react";

/** @param {any} props */
export default function VinylCrate({ genres, onPick, partial=false,incompleteError=false }) {
 if(!genres?.length)return null;
 return <section aria-labelledby="browse-genres-heading" className="mt-7">
  <div className="flex flex-wrap items-baseline justify-between gap-3 mb-3">
   <h2 id="browse-genres-heading" className="text-xl md:text-2xl font-bold tracking-tight">Browse genres</h2>
   {partial?<span role="status" className="text-xs text-muted-foreground">{incompleteError?"Showing available genres":"More genres loading…"}</span>:<span className="text-xs text-muted-foreground">{genres.length} genres</span>}
  </div>
  <div className="genre-browse-grid grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
   {genres.map(g=><button type="button" key={g.genre} onClick={()=>onPick(g.genre)} aria-label={g.genre}
      className="genre-browse-tile group relative rounded-2xl p-2.5 sm:p-3 transition-colors cursor-pointer text-left hover:bg-foreground/[0.04] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px]">
    <div className="genre-browse-art relative aspect-square rounded-xl overflow-hidden bg-foreground/[0.06] mb-2.5 shadow-sm">
      {g.cover?<Image src={g.cover} fittingType="fill" alt="" className="w-full h-full object-cover motion-safe:transition-transform motion-safe:duration-500 group-hover:scale-[1.035]"/>:<div className="w-full h-full grid place-items-center text-foreground/35"><Disc3 size={32} aria-hidden="true"/></div>}
    </div>
    <div className="genre-browse-label truncate text-sm font-bold text-left">{g.genre}</div>
    {!partial&&<div className="text-xs text-muted-foreground truncate mt-0.5 text-left">{g.count.toLocaleString()} {g.count===1?"song":"songs"}</div>}
   </button>)}
  </div>
 </section>;
}
