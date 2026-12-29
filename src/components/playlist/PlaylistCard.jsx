import { Link } from "react-router-dom";
import { ListMusic } from "lucide-react";
import { Image } from "@/components/ui/image";
import { usePlaylistCover } from "@/hooks/usePlaylistCover";
import MotionGradient from "@/components/MotionGradient";

/** @param {any} props */
export default function PlaylistCard({ playlist }) {
  const count = new Set(playlist.track_ids||[]).size;
  const cover = usePlaylistCover(playlist);
  return (
    <Link
      aria-label={(playlist.name||"Untitled playlist")+", "+count+(count===1?" song":" songs")+(playlist.device_only?", on this device":"")}
      to={`/playlist/${playlist.id}`}
      className="playlist-card group relative block min-w-0 rounded-2xl p-2.5 sm:p-3 transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] hover:bg-foreground/[0.04] motion-safe:active:scale-[0.98]"
    >
      <div className="relative aspect-square rounded-xl overflow-hidden bg-foreground/[0.06] mb-2.5 shadow-sm">
        {playlist.flow_colors?.length ? (
          <MotionGradient colors={playlist.flow_colors} speed={0.5} className="absolute inset-0" />
        ) : cover ? (
          <Image
            src={cover}
            fittingType="fill"
            alt=""
            className="w-full h-full object-cover motion-safe:transition-transform duration-300 ease-out motion-safe:group-hover:scale-[1.035]"
          />
        ) : (
          <div className="w-full h-full grid place-items-center bg-gradient-to-br from-foreground/[0.08] to-foreground/[0.03]">
            <ListMusic size={28} className="text-foreground/30" />
          </div>
        )}
      </div>
      <div title={playlist.name} className="truncate text-sm font-semibold">{playlist.name||"Untitled playlist"}</div>
      <div className="playlist-card-meta text-xs text-muted-foreground truncate mt-0.5">
        {count} {count === 1 ? "song" : "songs"}{playlist.device_only?" · On this device":""}
      </div>
    </Link>
  );
}