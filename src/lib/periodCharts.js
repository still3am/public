import { base44 } from '@/api/base44Client';
import { readAllPages } from '@/lib/readPages';
import { audience, publishedPage } from '@/lib/catalogCache';
import { readAppSetting, saveAppSetting } from '@/lib/appSettings';

// Period charts are ranked in the app instead of on the server: the play stream
// is already in the app's own data, so the browser ranks it and shares the result
// through the public app settings record. Visitors then read the shared ranking,
// and a signed-in admin refreshes it when it is stale.
const DAY = 86400000;
const TTL = 10 * 60 * 1000;
const ROWS = { week: 'chart_week', month: 'chart_month' };
const STAMPS = { week: 'chart_week_at', month: 'chart_month_at' };
// Never reuse an audience-filtered catalogue or previous session's computation
// for a global ranking. A signed-in admin with a block relationship can read the
// shared chart, but must not overwrite it with their own filtered list.
let generation = 0;
const inflight = new Map();
if (typeof window !== 'undefined') {
  for (const name of ['account:cleared', 'catalog:invalidate']) {
    window.addEventListener(name, () => { generation++; inflight.clear(); });
  }
}
async function assertChartContext(viewerId, started) {
  if (!viewerId || started !== generation) throw Error('Chart context changed.');
  const viewer = await base44.auth.me();
  if (started !== generation || viewer?.id !== viewerId || viewer?.role !== 'admin' || viewer.disabled || viewer.is_blocked) throw Error('Chart context changed.');
  const hidden = await audience();
  if (started !== generation || hidden.length) throw Error('Shared chart refresh unavailable for this account.');
}

export function rankPeriods(tracks, events, days, now = Date.now()) {
  const start = now - days * DAY, previous = start - days * DAY;
  const current = new Map(), prior = new Map(), valid = new Set(tracks.map((track) => track.id));
  const seenEvents = new Set();
  for (const event of events) {
    const date = new Date(event.created_date).getTime();
    if (!Number.isFinite(date) || !valid.has(event.track_id) || date > now || date < previous) continue;
    if (event.id && seenEvents.has(event.id)) continue;
    if (event.id) seenEvents.add(event.id);
    const map = date >= start ? current : prior;
    map.set(event.track_id, (map.get(event.track_id) || 0) + 1);
  }
  const sorted = (map) => [...map].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const previousRanks = new Map(sorted(prior).map(([id], index) => [id, index + 1]));
  return sorted(current).map(([track_id, plays], index) => ({
    track_id,
    plays,
    previous_plays: prior.get(track_id) || 0,
    position: index + 1,
    previous_position: previousRanks.get(track_id) || null,
    movement: previousRanks.has(track_id) ? previousRanks.get(track_id) - (index + 1) : null,
    growth: plays - (prior.get(track_id) || 0),
  }));
}

async function rankFromPlays(days, now, viewerId, started) {
  await assertChartContext(viewerId, started);
  const since = new Date(now - days * 2 * DAY).toISOString();
  const [tracks, events] = await Promise.all([
    // A direct complete catalogue read avoids publishing a stale cached fallback.
    readAllPages(options => publishedPage({}, {sort: 'id', ...options}, [])),
    readAllPages(options => base44.entities.PlayEvent.filter({ created_date: { $gte: since, $lte: new Date(now).toISOString() } }, { sort: 'id', ...options })),
  ]);
  await assertChartContext(viewerId, started);
  return rankPeriods(tracks, events, days, now);
}

export async function getPeriodChart(period, { canCompute = false, fresh = false, viewerId = null } = {}) {
  if (!Object.hasOwn(ROWS, period)) throw Error('Unknown chart period.');
  const days = period === 'month' ? 30 : 7;
  // App settings already deduplicates reads and caches for 30 seconds. Only a
  // confirmed, timestamped snapshot counts as an empty chart.
  let settings = null;
  try { settings = await readAppSetting(fresh); } catch (error) { if (!canCompute) throw error; }
  const snapshot = settings?.[ROWS[period]];
  const storedAt = Date.parse(settings?.[STAMPS[period]] || '');
  const valid = Array.isArray(snapshot) && (snapshot.length > 0 || Number.isFinite(storedAt)) && snapshot.every(row =>
    typeof row?.track_id === 'string' && row.track_id.trim() && Number.isSafeInteger(row.plays) && row.plays >= 0);
  const stored = valid ? snapshot : null;
  const age = Date.now() - storedAt;
  if (stored && (!canCompute || (Number.isFinite(age) && age >= 0 && age < TTL))) return stored;
  if (!canCompute || !viewerId) {
    if (stored) return stored;
    throw Error('Chart unavailable. Please retry.');
  }

  const started = generation, key = viewerId + ':' + period;
  if (inflight.has(key)) return inflight.get(key);
  const now = Date.now();
  let request;
  request = (async () => {
    try {
      const rows = await rankFromPlays(days, now, viewerId, started);
      // Recheck inside the shared settings write queue, not just before entering
      // it. A changed account must not publish a partial global chart.
      await saveAppSetting({ [ROWS[period]]: rows, [STAMPS[period]]: new Date(now).toISOString() }, () => assertChartContext(viewerId, started));
      return rows;
    } catch (error) {
      if (started === generation && stored) return stored;
      throw error;
    }
  })().finally(() => { if (inflight.get(key) === request) inflight.delete(key); });
  inflight.set(key, request);
  return request;
}
