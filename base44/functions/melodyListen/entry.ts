import { createClientFromRequest } from 'npm:@base44/sdk';
import { secrets } from 'base44:runtime';

const AUDD_ENDPOINT = "https://api.audd.io/";
const FILE_URI = /^[a-zA-Z0-9/_.-]{1,400}$/;
const MAX_AUDIO_BYTES = 2 * 1024 * 1024;
const AUDIO_TYPE = /^(?:audio|video)\/(?:webm|mp4|ogg|wav|x-wav|x-m4a|mpeg|aac)(?:;|$)/i;

function recognitionError(error: string, status = 502) {
  return Response.json({ status: "error", error }, { status });
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user?.id) return recognitionError("Sign in to identify songs in Public.", 401);
    if (user.disabled || user.is_blocked) return recognitionError("Account unavailable.", 403);

    let token = "";
    try { token = (secrets.get("AUDD_API_KEY") || "").trim(); } catch { token = ""; }
    if (!token) return Response.json({ status: "unconfigured" });

    const form = new FormData();
    form.append("api_token", token);
    form.append("return", "apple_music");
    if ((req.headers.get("content-type") || "").startsWith("multipart/form-data")) {
      const length = Number(req.headers.get("content-length"));
      if (length > MAX_AUDIO_BYTES + 8192) return recognitionError("The recording is too large. Try a shorter clip.", 413);
      const incoming = await req.formData().catch(() => null);
      const file = incoming?.get("file");
      if (!(file instanceof File) || !file.size || !AUDIO_TYPE.test(file.type)) {
        return recognitionError("That recording format couldn’t be read. Try listening again.", 400);
      }
      if (file.size > MAX_AUDIO_BYTES) return recognitionError("The recording is too large. Try listening again.", 413);
      form.append("file", file, file.name);
    } else {
      // Older Public clients send the private upload URI.
      const body = await req.json().catch(() => ({}));
      const fileUri = typeof body?.file_uri === "string" ? body.file_uri.trim() : "";
      if (!FILE_URI.test(fileUri)) return recognitionError("A recorded clip is required.", 400);
      const signed = await base44.integrations.Core.CreateFileSignedUrl({ file_uri: fileUri, expires_in: 300 });
      if (!signed?.signed_url) return recognitionError("The recording couldn’t be prepared.");
      const clip = await fetch(signed.signed_url, { signal: AbortSignal.timeout(5000) });
      if (!clip.ok) return recognitionError("The recording couldn’t be opened. Try listening again.");
      const blob = await clip.blob();
      if (!blob.size || blob.size > MAX_AUDIO_BYTES) return recognitionError("Try recording a shorter clip.", 400);
      form.append("file", blob, fileUri.split("/").at(-1) || "melody.webm");
    }

    const response = await fetch(AUDD_ENDPOINT, { method: "POST", body: form, signal: AbortSignal.timeout(18000) });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data || data.status !== "success") {
      const code = Number(data?.error?.error_code) || null;
      console.warn("MELODY recognition provider", { status: response.status, code });
      if ([900, 901].includes(code) || response.status === 401 || response.status === 403) {
        return Response.json({ status: "unconfigured" });
      }
      if ([300, 500, 700].includes(code)) {
        return recognitionError("The recognition service couldn’t read that clip. Try again with the music closer.");
      }
      if (response.status === 429) return recognitionError("Song recognition is busy. Try again in a moment.", 429);
      return recognitionError("Recognition is unavailable right now.");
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
    console.warn("MELODY recognition could not finish", error?.name || "Error");
    return recognitionError(error?.name === "TimeoutError" ? "Song recognition took too long. Try again." : "MELODY couldn’t finish listening.");
  }
}