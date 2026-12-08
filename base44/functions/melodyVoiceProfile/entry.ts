import { createClientFromRequest } from "npm:@base44/sdk";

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
    if (body.action !== "remove") return Response.json({ error: "Voice profiles have been retired." }, { status: 410 });
    for (let page = 0; page < 20; page++) {
      const result = await profiles.deleteMany(query);
      if (result?.success === false) throw new Error("Voice profile removal failed");
      if (!result?.has_more && !(result?.deleted >= 500)) return Response.json({ embedding: null });
    }
    throw new Error("Voice profile removal incomplete");
  } catch {
    return Response.json({ error: "Couldn’t update the voice profile right now." }, { status: 503 });
  }
}
