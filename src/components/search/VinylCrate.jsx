import { Image } from "@/components/ui/image";

/** @param {any} props */
export default function VinylCrate({ genres, onPick,partial=false }) {
  if (!genres?.length) return null;

  return (
    <div aria-busy={partial} className="genre-browse-grid grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
      {genres.map((g) =>
      <button
        key={g.genre}
        type="button"
        aria-label={g.genre}
        onClick={() => onPick(g.genre)}
        className="genre-browse-tile group relative rounded-2xl p-2.5 sm:p-3 transition-all duration-300 cursor-pointer text-center
            hover:bg-foreground/[0.04] active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:transition-none motion-reduce:active:scale-100">
        
        
          <div className="genre-browse-art relative aspect-square rounded-xl overflow-hidden bg-foreground/[0.06] mb-2.5 shadow-sm">
            {g.cover ?
          <Image
            src={g.cover}
            fittingType="fill"
            alt=""
            className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.06] motion-reduce:transform-none motion-reduce:transition-none" /> :


          <div aria-hidden="true" className="w-full h-full grid place-items-center text-muted-foreground text-xs sm:text-sm font-semibold uppercase tracking-wider px-3 text-center break-words">
                {g.genre}
              </div>
          }
            <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors duration-300" />
          </div>
          <div className="genre-browse-label whitespace-normal break-words leading-snug text-sm font-semibold text-center">{g.genre}</div>

        </button>
      )}
    </div>);

}