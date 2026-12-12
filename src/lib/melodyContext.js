// Playback and a selected song are separate. The UI can browse one while playing another.
export function melodyNowPlaying(track, isPlaying) {
  if (!track?.title) return "";
  const artist = track.artist || track.uploader_name;
  return (isPlaying ? "We’re listening to “" : "“") + track.title + "”"
    + (artist ? " by " + artist : "")
    + (isPlaying ? "." : " is paused.");
}

export function melodyPreferences(memory) {
  return {
    preferences: (memory?.preferences || []).slice(-12),
    likedExamples: (memory?.liked || []).slice(-5).map(({ title, artist }) => ({ title, artist })),
    avoidedExamples: (memory?.avoided || []).slice(-5).map(({ title, artist }) => ({ title, artist })),
    storage: "this device, for the active Public account",
  };
}
