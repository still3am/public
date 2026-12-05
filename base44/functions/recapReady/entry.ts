import {createClientFromRequest} from 'npm:@base44/sdk';

const pending = new Map<string, Promise<boolean>>();
const rows = (value: any) => Array.isArray(value) ? value : value?.items || [];

export function releasedYear(now = new Date()) {
  if (now.getTime() < Date.parse('2027-12-01T00:00:00-05:00')) return null;
  return now.getUTCFullYear() - (now.getUTCMonth() === 11 ? 0 : 1);
}

export async function ensureNotice(client: any, uid: string, year: number) {
  const {Notification: notices, ListeningSession: sessions, PlayEvent: plays} = client.asServiceRole.entities;
  const source_key = 'recap:' + year;
  if (rows(await notices.filter({user_id:uid, source_key}, '-created_date', 1)).length) return true;
  const dates = {$gte: new Date(Date.UTC(year, 0, 1)).toISOString(), $lt: new Date(Date.UTC(year + 1, 0, 1)).toISOString()};
  const listening = rows(await sessions.filter({created_by_id:uid, started_at:dates, listened_seconds:{$gte:5}}, '-started_at', 1));
  if (!listening.length && !rows(await plays.filter({user_id:uid, created_date:dates}, '-created_date', 1)).length) return false;
  const notice = await notices.create({
    user_id: uid,
    actor_id: uid,
    actor_name: 'PUBLIC',
    type: 'recap_ready',
    source_key,
    target_path: '/recap/' + year,
    read: false,
  });
  if (!notice?.id) throw Error('Recap notification was not confirmed.');
  return true;
}

export default async function handleRequest(req: Request) {
  if (req.method !== 'POST') return new Response(null, {status:405});
  try {
    const client = createClientFromRequest(req);
    const user = await client.auth.me().catch(() => null);
    if (!user?.id || user.disabled || user.is_blocked) return Response.json({error:'Account unavailable'},{status:403});
    const year = releasedYear();
    if (year === null) return Response.json({ready:false,year});
    const key = user.id + ':' + year;
    let work = pending.get(key);
    if (!work) {
      work = ensureNotice(client,user.id,year).finally(() => pending.delete(key));
      pending.set(key,work);
    }
    return Response.json({ready:await work,year});
  } catch {
    return Response.json({error:'Could not check for your recap.'},{status:500});
  }
}

if (typeof Deno !== 'undefined') Deno.serve(handleRequest);
