import MotionGradient from "@/components/MotionGradient";
import { flowColors } from "@/lib/flowArtwork";
import { useCoverUrl } from "@/hooks/useCoverUrl";

function Tile({ url }) {
  const src = useCoverUrl(url);
  return src ? <img src={src} alt="" className="pl-art-tile" /> : <span className="pl-art-tile" />;
}

// The playlist's square artwork: an uploaded cover, a collage of four song
// covers, or PUBLIC's five-colour FLOW surface for older playlists with none.
export default function PlaylistArtwork({ name, cover, collage = [], seed = "" }) {
  const isCollage = !cover && collage.length === 4;
  return (
    <div className={"pl-art" + (isCollage ? " is-collage" : "")} role="img" aria-label={name + " playlist artwork"}>
      {cover ? (
        <img src={cover} alt="" className="pl-art-img" />
      ) : isCollage ? (
        collage.map((url) => <Tile key={url} url={url} />)
      ) : (
        <div className="pl-art-flow">
          <MotionGradient colors={flowColors(seed)} speed={0.5} className="pl-art-flow-canvas" />
          <span className="pl-art-flow-shade" aria-hidden="true" />
          <span className="pl-art-flow-label">PUBLIC.</span>
        </div>
      )}
    </div>
  );
}

// FLOW colours as the page backdrop when a playlist has no artwork of its own.
export function flowTheme(seed) {
  const [one, two, three] = flowColors(seed);
  return {
    "--release-surface": "#121214",
    "--release-color-one": one,
    "--release-color-two": two,
    "--release-color-three": three,
  };
}