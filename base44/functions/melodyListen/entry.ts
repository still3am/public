import { createClientFromRequest } from 'npm:@base44/sdk';
import { secrets } from 'base44:runtime';

// MELODY: identifies a short recorded clip and returns the song it hears.
// The clip is a private upload; it is signed for a few seconds only while the
// recognition service fetches it, so nothing is left publicly reachable.
const AUDD_ENDPOINT = 'https://api.audd.io/';
const FILE_URI = /^[a-zA-Z0-9/_.-]{1,400}$/;

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ status: 'error', error: 'Sign in to use MELODY.' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const fileUri = typeof body?.file_uri === 'string' ? body.file_uri.trim() : '';
    if (!FILE_URI.test(fileUri)) {
      return Response.json({ status: 'error', error: 'A recorded clip is required.' }, { status: 400 });
    }

    let token = '';
    try { token = secrets.get('AUDD_API_KEY') || ''; } catch { token = ''; }
    if (!token) return Response.json({ status: 'unconfigured' });

    const signed = await base44.asServiceRole.integrations.Core.CreateFileSignedUrl({ file_uri: fileUri, expires_in: 300 });
    const clipUrl = signed?.signed_url;
    if (!clipUrl) return Response.json({ status: 'error', error: 'The clip could not be prepared.' }, { status: 500 });

    const form = new FormData();
    form.append('api_token', token);
    form.append('url', clipUrl);
    form.append('return', 'apple_music');

    const response = await fetch(AUDD_ENDPOINT, { method: 'POST', body: form, signal: AbortSignal.timeout(20000) });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data) {
      return Response.json({ status: 'error', error: 'Recognition is unavailable right now.' }, { status: 502 });
    }
    if (data.status === 'error') {
      const message = data?.error?.error_message || 'Recognition is unavailable right now.';
      return Response.json({ status: 'error', error: String(message).slice(0, 200) }, { status: 502 });
    }

    const result = data.result;
    if (!result || !result.title) return Response.json({ status: 'none' });

    const apple = result.apple_music;
    const artwork = apple?.artwork?.url || '';
    const isrc = String(apple?.isrc || result.isrc || '').toUpperCase().replace(/[- ]/g, '');
    const duration = Number(apple?.durationInMillis) / 1000;
    return Response.json({
      status: 'match',
      song: {
        title: String(result.title).slice(0, 200),
        artist: String(result.artist || '').slice(0, 200),
        album: String(result.album || '').slice(0, 200),
        ...(/^[A-Z]{2}[A-Z0-9]{3}[0-9]{7}$/.test(isrc) ? { isrc } : {}),
        ...(duration > 0 && Number.isFinite(duration) ? { duration_seconds: duration } : {}),
        artwork: /^https:\/\//i.test(artwork) ? artwork.replace('{w}x{h}', '400x400') : '',
      },
    });
  } catch (error) {
    return Response.json({ status: 'error', error: error?.message || 'MELODY could not finish listening.' }, { status: 500 });
  }
}