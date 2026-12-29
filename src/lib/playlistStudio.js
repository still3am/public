import { actionError } from "./actionError.js";

// What to tell someone whose save was refused. The save path's own reason
// ("Track unavailable", "Playlist name must be 1–160 characters", "Safety
// review is unavailable") is the most useful thing to show, so it wins over
// the studio's retry wording.
export function isPlaylistServiceLimited(error) {
  const detail=error?.response?.data;
  return Number(error?.response?.status??error?.status)===402||[detail?.error,detail?.code,detail?.message,error?.code,error?.message].some(value=>/integration[ _-]credits?|credit limit/i.test(String(value||'')));
}
export function saveErrorMessage(error, fallback) {
  if(isPlaylistServiceLimited(error))return "Cloud playlist saving is temporarily unavailable. Your draft is still here.";
  const reason = error?.response?.data?.error;
  if (typeof reason === "string" && reason.trim() && reason.length <= 200) return reason.trim();
  return actionError(error, fallback);
}

// Creating a playlist goes through the app's save path, which validates the
// name, the visibility and every song, runs the safety review and makes the
// signed-in user the owner. The owner is never taken from the client.
export async function createPlaylist(client, payload) {
  const response = await client.functions.invoke("securityGateway", {
    entity: "Playlist",
    action: "create",
    args: [payload],
  });
  const playlist = response?.data?.result;
  if (!playlist?.id) throw Object.assign(new Error("Playlist save was not confirmed."), { status: 503 });
  return playlist;
}

// The cover a playlist saves with. A cover the user chose must land: a rejected
// upload or a missing URL throws, so the studio can keep the draft instead of
// quietly saving a playlist with no artwork. The optional generated FLOW cover
// is best effort, so its failure just leaves the playlist without one.
export async function resolveCoverArt({ coverFile, upload, makeFlowCover, seed }) {
  let timeout;
  try {
    const prepare = async () => {
      const file = coverFile || await makeFlowCover(seed);
      if (!file) return "";
      const uploaded = await upload(file);
      return uploaded?.file_url || "";
    };
    const url = await Promise.race([
      prepare(),
      new Promise((resolve) => {
        timeout = setTimeout(() => resolve(""), coverFile ? 12000 : 1500);
      }),
    ]);
    if (url || !coverFile) return url;
  } catch {
    if (!coverFile) return "";
  } finally {
    clearTimeout(timeout);
  }
  throw new Error("cover_upload_failed");
}

// One in-flight mix request at a time. Cancel, or a newer request, always wins
// over an older answer, so nothing a user cancelled can overwrite their draft.
export function createMixRunner(generate) {
  let token = 0;
  return {
    cancel() {
      token += 1;
    },
    async run(request) {
      const id = ++token;
      try {
        const mix = await generate(request);
        return id === token ? { status: "ready", mix } : { status: "cancelled" };
      } catch (error) {
        return id === token ? { status: "failed", error } : { status: "cancelled" };
      }
    },
  };
}