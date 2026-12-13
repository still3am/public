import { base44 } from '@/api/base44Client';
import { queryClientInstance as cache } from '@/lib/query-client';
import { readAllPages } from '@/lib/readPages';
import { withReadTimeout } from '@/lib/readTimeout';

const STALE_TIME = 30_000;
const key = (viewerId, targetId, field) => ['profile-summary', viewerId, targetId, field];

window.addEventListener('account:cleared', () => cache.removeQueries({ queryKey: ['profile-summary'] }));
window.addEventListener('follows:changed', (event) => {
  const change = /** @type {CustomEvent} */ (event).detail;
  /** @type {import("@tanstack/react-query").QueryFilters} */
  const filter = {
    queryKey: ['profile-summary'],
    predicate: ({ queryKey: [, viewerId, targetId, field] }) =>
      (field === 'followers' || field === 'following' || field === 'relationship') &&
      (!change?.uid || (viewerId === change.uid && [change.uid, change.followingId].includes(targetId))),
  };
  void cache.cancelQueries(filter);
  void cache.invalidateQueries({ ...filter, refetchType: 'none' });
  if (change?.uid && change.followingId && typeof change.following === 'boolean') {
    cache.setQueryData(key(change.uid, change.followingId, 'relationship'), change.following);
  }
});

export function cachedProfileSummary(viewerId, targetId) {
  const read = (field) => cache.getQueryData(key(viewerId, targetId, field));
  const totals = /** @type {{plays:number, likes:number}|undefined} */ (read('totals'));
  const count = field => {
    const value = read(field);
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  };
  return {
    followers: count('followers'),
    following: count('following'),
    plays: totals?.plays ?? null,
    likes: totals?.likes ?? null,
    relationship: read('relationship') ?? null,
  };
}

function readSummary(viewerId, targetId, field, queryFn, fresh) {
  return cache.fetchQuery({
    queryKey: key(viewerId, targetId, field),
    queryFn,
    staleTime: fresh ? 0 : STALE_TIME,
    retry: false,
    networkMode: 'always',
  });
}

export function readProfileFollowCount(viewerId, targetId, field, fresh = false) {
  const filter = field === 'followers' ? { following_id: targetId } : { follower_id: targetId };
  return readSummary(viewerId, targetId, field, async () => {
    try {
      const count = await withReadTimeout(base44.entities.Follow.count(filter), 5000);
      if (Number.isInteger(count) && count >= 0) return count;
    } catch {
      // Fall back to the same paginated read used by the follow lists.
    }
    const rows = await readAllPages((options) => base44.entities.Follow.filter(filter, {
      ...options, fields: ['id'],
    }));
    return rows.length;
  }, fresh);
}

export function readProfileRelationship(viewerId, targetId, fresh = false) {
  return readSummary(viewerId, targetId, 'relationship', async () => {
    const page = await withReadTimeout(base44.entities.Follow.filter(
      { follower_id: viewerId, following_id: targetId }, '-created_date', 1
    ));
    const rows = Array.isArray(page) ? page : page?.items;
    if (!Array.isArray(rows)) throw new Error('Could not confirm follow status.');
    return rows.length > 0;
  }, fresh);
}

export function readProfileTotals(viewerId, targetId, readTracks, fresh = false) {
  const query = viewerId === targetId ? { uploader_id: targetId } : { uploader_id: targetId, is_published: true };
  return readSummary(viewerId, targetId, 'totals', async () => {
    try {
      const result = await withReadTimeout(base44.entities.Track.aggregate({
        query, sum: ['play_count', 'like_count'],
      }), 5000);
      const row = result?.rows?.[0];
      if (Array.isArray(result?.rows) && (result.rows.length === 0 || row?.count === 0)) {
        return { plays: 0, likes: 0 };
      }
      if (Number.isFinite(row?.sum_play_count) && Number.isFinite(row?.sum_like_count)) {
        return { plays: row.sum_play_count, likes: row.sum_like_count };
      }
    } catch {
      // The track list can still provide exact totals when aggregation is unavailable.
    }
    const rows = await readTracks();
    return rows.reduce((totals, track) => ({
      plays: totals.plays + (Number(track.play_count) || 0),
      likes: totals.likes + (Number(track.like_count) || 0),
    }), { plays: 0, likes: 0 });
  }, fresh);
}

export function readProfileTracks(viewerId, targetId, fresh = false) {
  const filter = viewerId === targetId ? { uploader_id: targetId } : { uploader_id: targetId, is_published: true };
  return readSummary(viewerId, targetId, 'tracks', () =>
    readAllPages((options) => base44.entities.Track.filter(filter, { ...options, sort: '-created_date' })), fresh
  );
}

export function preloadProfileSummary(viewerId, profile) {
  const targetId = profile?.id;
  if (!viewerId || !targetId || (viewerId !== targetId && profile.profile_private)) return;
  void Promise.allSettled([
    readProfileFollowCount(viewerId, targetId, 'followers'),
    readProfileFollowCount(viewerId, targetId, 'following'),
    readProfileTotals(viewerId, targetId, () => readProfileTracks(viewerId, targetId)),
    ...(viewerId === targetId ? [] : [readProfileRelationship(viewerId, targetId)]),
  ]);
}
