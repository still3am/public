import {BrandMark} from '@/components/Logo';
import { useCoverUrl } from "@/hooks/useCoverUrl";

function Tile({ url }) {
  const src = useCoverUrl(url);
  return src ? <img src={src} alt="" className="pl-art-tile" /> : <span className="pl-art-tile" />;
}

// The playlist's square artwork: an uploaded cover, a collage of four song
// covers, or PUBLIC's plain charcoal surface for playlists with none. Only the
// fallback is generated, so only it is drawn in black, white and gray.
export default function PlaylistArtwork({ name, cover, collage = [] }) {
  const isCollage = !cover && collage.length === 4;
  return (
    <div className={"pl-art" + (isCollage ? " is-collage" : "")} role="img" aria-label={name + " playlist artwork"}>
      {cover ? (
        <img src={cover} alt="" className="pl-art-img" />
      ) : isCollage ? (
        collage.map((url) => <Tile key={url} url={url} />)
      ) : (
        <div className="pl-art-flow">
          <span className="pl-art-flow-label"><BrandMark/></span>
        </div>
      )}
    </div>
  );
}