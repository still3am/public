import { createClientFromRequest } from "npm:@base44/sdk";

const MODEL = "wavlm-base-plus-sv-q8";

export default async function handleRequest(req: Request) {
  try {
    const client = createClientFromRequest(req);
    const user = await client.auth.me().catch(() => null);
    if (!user?.id) return Response.json({ error: "Sign in to use voice setup." }, { status: 401 });
    if (user.is_blocked || user.disabled) return Response.json({ error: "Account unavailable." }, { status: 403 });
    const raw = await req.text();
    if (raw.length > 24000) return Response.json({ error: "Voice profile is too large." }, { status: 413 });
    let body;
    try { body = JSON.parse(raw); }
    catch { return Response.json({ error: "Invalid request." }, { status: 400 }); }
    if (body?.owner !== user.id) return Response.json({ error: "The signed-in account changed." }, { status: 403 });

    const profiles = client.asServiceRole.entities.MelodyVoiceProfile;
    const query = { user_id: user.id };
    if (body.action === "remove") {
      for (let page = 0; page < 20; page++) {
        const result = await profiles.deleteMany(query);
        if (result?.success === false) throw new Error("Voice profile removal failed");
        if (!result?.has_more && !(result?.deleted >= 500)) return Response.json({ embedding: null });
      }
      throw new Error("Voice profile removal incomplete");
    }
    if (body.action !== "get" && body.action !== "save") {
      return Response.json({ error: "Unknown voice profile action." }, { status: 400 });
    }
    const result = await profiles.filter(query, "-updated_date", 1);
    const record = (Array.isArray(result) ? result : result?.items)?.[0];
    if (body.action === "get") {
      return Response.json({ embedding: record?.model === MODEL ? record.embedding : null });
    }
    if (!Array.isArray(body.embedding) || body.embedding.length !== 512 ||
      !body.embedding.every((value: unknown) => typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= 1)) {
      return Response.json({ error: "The voice sample was invalid." }, { status: 422 });
    }
    const norm = Math.hypot(...body.embedding);
    if (norm < 0.99 || norm > 1.01) return Response.json({ error: "The voice sample was invalid." }, { status: 422 });
    const data = { user_id: user.id, model: MODEL, embedding: body.embedding };
    const saved = record ? await profiles.update(record.id, data) : await profiles.create(data);
    if (!saved?.id) throw new Error("Voice profile save was not confirmed");
    return Response.json({ embedding: body.embedding });
  } catch {
    return Response.json({ error: "Couldn’t update the voice profile right now." }, { status: 503 });
  }
}
