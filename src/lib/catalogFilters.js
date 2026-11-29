// Composable filters for the catalog fallback: only the dimensions the published
// catalog really records — genre, era, total runtime and clean — offered as
// chips and written back into one request the existing parser already reads.
import { catalogGenres, eraLabel, formatRuntime } from "./catalogMix.js";

const RUNTIME_STEPS = [1800, 3600, 5400];

const decadeOf = (year) => Math.floor(year / 10) * 10;

// A value carried over from an earlier request stays visible even when the
// catalog's top picks no longer list it, so it can still be cleared.
const withSelected = (options, value, format = String) => {
  if (value === undefined || value === null || value === "" || value === false) return options;
  if (options.some((option) => option.value === value)) return options;
  return [{ value, label: format(value) }, ...options];
};

export function catalogFilterGroups(rows, selected = {}) {
  const list = (rows || []).filter((track) => track?.id);
  const groups = [];

  const genreOptions = catalogGenres(list)
    .slice(0, 6)
    .map(({ name }) => ({ value: name, label: name }));
  if (genreOptions.length) {
    groups.push({ key: "genre", label: "Genre", options: withSelected(genreOptions, selected.genre) });
  }

  const decades = new Map();
  for (const track of list) {
    const year = Number(track.release_year);
    if (!year) continue;
    const decade = decadeOf(year);
    decades.set(decade, (decades.get(decade) || 0) + 1);
  }
  const eraOptions = [...decades.entries()]
    .sort((a, b) => b[0] - a[0] || b[1] - a[1])
    .slice(0, 4)
    .map(([decade]) => ({ value: eraLabel(decade), label: eraLabel(decade) }));
  if (eraOptions.length) {
    groups.push({ key: "era", label: "Era", options: withSelected(eraOptions, selected.era) });
  }

  // A runtime is only offered when the catalog really holds that much music.
  const totalSeconds = list.reduce((sum, track) => sum + (Number(track.duration_seconds) || 0), 0);
  const runtimeOptions = RUNTIME_STEPS.filter((seconds) => totalSeconds >= seconds).map((seconds) => ({
    value: seconds,
    label: formatRuntime(seconds),
  }));
  if (runtimeOptions.length) {
    groups.push({
      key: "runtime",
      label: "Length",
      options: withSelected(runtimeOptions, selected.runtime, formatRuntime),
    });
  }

  // Clean only means something when the catalog carries both kinds of song.
  if (list.some((track) => track.explicit) && list.some((track) => !track.explicit)) {
    groups.push({
      key: "clean",
      label: "Clean",
      options: withSelected([{ value: true, label: "Clean only" }], selected.clean ? true : undefined),
    });
  }

  return groups;
}

// The chips become one request, in the words the catalog parser already reads.
export function composeFilterPrompt(filters = {}) {
  const parts = [];
  if (filters.genre) parts.push(filters.genre);
  if (filters.era) parts.push(filters.era);
  const seconds = Number(filters.runtime) || 0;
  if (seconds) parts.push(`${Math.max(5, Math.round(seconds / 60))}-minute mix`);
  if (filters.clean) parts.push("clean");
  return parts.join(", ");
}

// A finished catalog mix hands its own filters back, so the chips show exactly
// what built it and can be added to or cleared one by one.
export function filtersFromCriteria(criteria) {
  if (!criteria) return {};
  const next = {};
  if (criteria.genres?.length) next.genre = criteria.genres[0];
  if (criteria.era?.label) next.era = criteria.era.label;
  if (criteria.runtime?.seconds) next.runtime = criteria.runtime.seconds;
  if (criteria.clean) next.clean = true;
  return next;
}