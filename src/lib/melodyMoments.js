const NOTES = [
  { title: "The slow start", note: "Some days I’d let the first song set the pace. Something soft enough that you can stay with it for a minute.", genres: /soul|jazz|r&b/ },
  { title: "Follow the drums", note: "I like starting with the rhythm. Put this on and see what you notice if you follow the drums first.", genres: /hip.hop|rap|funk/ },
  { title: "A change of scene", note: "If the queue starts feeling predictable, I’d take a left turn here. One song is enough to change the mood.", genres: /alternative|indie|electronic/ },
  { title: "Leave room for the vocal", note: "My favorite kind of first listen is the one where you make time for the voice. I’d put this on and give it a minute.", genres: /soul|r&b|pop/ },
  { title: "Turn it up a little", note: "I’d put this on halfway through a quiet queue, just to change the energy in the room.", genres: /house|dance|afro|funk/ },
  { title: "One for headphones", note: "Here’s a small listening game. Play it once for the song, then again for the little details you missed.", genres: /electronic|jazz|alternative/ },
  { title: "One more before you go", note: "I like the idea of picking one last song on purpose. Here’s where I’d end the queue today.", genres: /soul|r&b|indie/ },
];

export function melodyMoment(catalog, now = new Date()) {
  const day = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000);
  const { genres, ...note } = NOTES[day % NOTES.length];
  const examples = catalog.filter((track) => genres.test(track.genre?.toLowerCase() || ""));
  const tracks = examples.length ? examples : catalog;
  const ordered = [...tracks].sort((a, b) => String(a.id).localeCompare(String(b.id)));
  return { ...note, track: ordered.length ? ordered[day % ordered.length] : null };
}
