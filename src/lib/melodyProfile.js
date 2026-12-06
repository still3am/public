const SONG = "(this song|this|it|that|the (?:first|second|third)(?: one| song)?)";
const featured = new RegExp("^(?:make|set|use) " + SONG + " (?:as )?my profile song$", "i");
const rotation = new RegExp("^(?:add|put|move) " + SONG + " (?:to|in|into|at) (the top of |the start of |first in )?my rotation$", "i");

export function melodyProfileCommand(command) {
  const profile = featured.exec(command);
  if (profile) return { field: "featured_track_id", reference: profile[1], first: false };
  const next = rotation.exec(command);
  return next ? { field: "top_track_ids", reference: next[1], first: Boolean(next[2]) } : null;
}

export function prepareMelodyProfileChange(account, command, track) {
  if (command.field === "featured_track_id") return {
    before: account.featured_track_id || "",
    after: track.id,
    label: "Set as profile song",
  };
  const before = Array.isArray(account.top_track_ids) ? account.top_track_ids : [];
  if (before.includes(track.id) && !command.first) return { before, after: before, label: "Add to My Rotation" };
  if (!before.includes(track.id) && before.length >= 8) return null;
  const after = command.first ? [track.id, ...before.filter((id) => id !== track.id)] : [...before, track.id];
  return { before, after, label: command.first ? "Move to the top of My Rotation" : "Add to My Rotation" };
}

export function sameMelodyProfileValue(actual, expected) {
  if (Array.isArray(expected)) return JSON.stringify(actual || []) === JSON.stringify(expected);
  return (actual || "") === expected;
}
