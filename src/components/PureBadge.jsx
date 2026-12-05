import { AudioLines } from "lucide-react";
import { usePlayer } from "@/context/PlayerContext";
import "./pure-badge.css";

export default function PureBadge({ compact = false, className = "" }) {
  const player = usePlayer();
  if (!player.currentTrack || !player.pure?.enabled || player.pureSuspended) return null;

  return (
    <span className={"pure-badge " + (compact ? "is-compact " : "") + (player.isPlaying ? "is-playing " : "") + className}>
      <AudioLines size={compact ? 11 : 13} className="pure-badge-symbol" aria-hidden="true" />
      <span className="pure-badge-word" aria-hidden="true">PURE</span>
      <span className="sr-only">PURE is active</span>
    </span>
  );
}
