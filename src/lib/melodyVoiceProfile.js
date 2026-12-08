import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { withMelodyTimeout } from "@/lib/melodyConversation";
import { normalizeMelodySpeaker } from "./melodySpeaker";

const changed = "melody:voice-setup";

async function requestProfile(owner, action, extra) {
  if (!owner) throw new Error("Sign in to use voice setup.");
  const result = await withMelodyTimeout(base44.functions.invoke("melodyVoiceProfile", { owner, action, ...extra }), 12000);
  const data = result?.data;
  if (!data || !Object.hasOwn(data, "embedding")) throw new Error("Couldn’t load the voice profile.");
  const profile = normalizeMelodySpeaker(data.embedding);
  if (data.embedding !== null && !profile) throw new Error("Couldn’t read the saved voice profile.");
  return profile;
}

export const loadMelodyVoiceProfile = owner => requestProfile(owner, "get");

async function updateProfile(owner, action, extra) {
  const profile = await requestProfile(owner, action, extra);
  if ((action === "save") !== Boolean(profile)) throw new Error("Voice profile change wasn’t confirmed.");
  try { localStorage.removeItem("public:melody:voice:v1:" + owner); } catch { /* Local storage may be disabled. */ }
  window.dispatchEvent(new Event(changed));
}

export const saveMelodyVoiceProfile = (owner, embedding) => updateProfile(owner, "save", { embedding });
export const removeMelodyVoiceProfile = owner => updateProfile(owner, "remove");

export function useMelodyVoiceProfile(owner) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  const retry = () => setRevision(value => value + 1);
  useEffect(() => {
    window.addEventListener(changed, retry);
    window.addEventListener("account:cleared", retry);
    return () => {
      window.removeEventListener(changed, retry);
      window.removeEventListener("account:cleared", retry);
    };
  }, []);
  useEffect(() => {
    if (!owner) return;
    let active = true;
    loadMelodyVoiceProfile(owner).then(
      profile => { if (active) setResult({ owner, revision, profile }); },
      () => { if (active) setResult({ owner, revision, error: true }); },
    );
    return () => { active = false; };
  }, [owner, revision]);
  if (!owner) return { profile: null, loading: false, retry };
  if (result?.owner !== owner || result.revision !== revision) return { profile: null, loading: true, retry };
  return { ...result, loading: false, retry };
}
