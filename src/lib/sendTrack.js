// Enable after the owner approves sender-scoped receipt reads and request IDs.
export const songDeliveryAwaitingApproval = true;
const pending = new Map();
const rows = page => { const items = Array.isArray(page) ? page : page?.items; if (!Array.isArray(items)) throw Error('Delivery could not be confirmed. Retry with this note.'); return items; };
export function sendTrackError(error) {
 const status = error?.status ?? error?.response?.status;
 if (status === 401) return 'Your session expired. Sign in again before sending.';
 if (status === 403) return 'PUBLIC could not authorize this send. Your note is still here.';
 if (status === 429) return 'Please wait a moment before sending again. Your note is still here.';
 return error?.deliveryMessage || 'Delivery could not be confirmed. Retry to check this send before sending it again.';
}
export function sendTrack(client, { userId, recipientId, trackId, note = '', requestId, isCurrent = () => true }) {
 const key = [userId, requestId].join(':');
 if (pending.has(key)) return pending.get(key);
 const fail = message => { throw Object.assign(Error(message), { deliveryMessage: message }); };
 const promise = (async () => {
  if (![userId, recipientId, trackId, requestId].every(value => typeof value === 'string' && value.length > 0 && value.length <= 100) || userId === recipientId || typeof note !== 'string' || note.trim().length > 200) fail('Choose a listener and add a note of up to 200 characters.');
  const owner = async () => {
   const user = await client.auth.me();
   if (!isCurrent() || user?.id !== userId || user.disabled || user.is_blocked) fail('Your account changed or is unavailable. Reopen sharing before sending.');
   return user;
  };
  const sender = await owner();
  const query = { created_by_id: userId, actor_id: userId, user_id: recipientId, type: 'track_shared', track_id: trackId, request_id: requestId };
  const confirm = async () => {
   const saved = rows(await client.entities.Notification.filter(query, { sort: '-created_date', limit: 1 }))[0];
   await owner();
   if (saved && (saved.comment || '') !== note.trim()) fail('This send changed. Reopen sharing before sending another note.');
   return saved?.id ? saved : null;
  };
  const [existing, blocks, track] = await Promise.all([
   confirm(),
   client.entities.Block.filter({ $or: [{ user_id: userId, blocked_user_id: recipientId }, { user_id: recipientId, blocked_user_id: userId }] }, { limit: 1 }),
   client.entities.Track.get(trackId),
  ]);
  if (rows(blocks).length) fail('This listener is unavailable for sharing. Your note is still here.');
  if (!track?.id || track.is_published !== true || track.approval_status !== 'approved') fail('Only songs published on PUBLIC can be sent to another listener.');
  if (existing) return existing;
  await owner();
  let failure;
  try { await client.entities.Notification.create({ user_id: recipientId, type: 'track_shared', actor_id: sender.id, actor_name: sender.display_name || sender.full_name || '', actor_avatar_url: sender.avatar_url || '', track_id: trackId, comment: note.trim(), request_id: requestId, read: false }); }
  catch (error) { failure = error; }
  // A lost write response is not a failed delivery. Reconcile the same request.
  const saved = await confirm();
  if (!saved) throw failure || Error('Delivery could not be confirmed.');
  return saved;
 })();
 pending.set(key, promise);
 const cleanup = () => { if (pending.get(key) === promise) pending.delete(key); };
 promise.then(cleanup, cleanup);
 return promise;
}