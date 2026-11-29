import { isYoutubeVideoId, youtubeEmbedUrl, youtubeWatchUrl } from "@/lib/youtubeVideo";

// Only ever built from a validated 11-character id, and only after a click.
export default function YoutubePreview({ id, title = "" }) {
  if (!isYoutubeVideoId(id)) return null;
  return (
    <div className="mt-3 overflow-hidden rounded-lg bg-black">
      <iframe
        src={youtubeEmbedUrl(id)}
        title={(title || "Music video") + " preview"}
        className="block w-full aspect-video"
        loading="lazy"
        referrerPolicy="strict-origin-when-cross-origin"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
      />
      <p className="px-2 py-1.5 text-[11px] text-white/70">
        Video won't play?{" "}
        <a href={youtubeWatchUrl(id)} target="_blank" rel="noopener noreferrer" className="underline">
          Watch on YouTube
        </a>
      </p>
    </div>
  );
}