// The cover a playlist saves with. A cover the user chose must land: a rejected
// upload or a missing URL throws, so the studio can keep the draft instead of
// quietly saving a playlist with no artwork. The optional generated FLOW cover
// is best effort, so its failure just leaves the playlist without one.
export async function resolveCoverArt({ coverFile, upload, makeFlowCover, seed }) {
  if (coverFile) {
    let uploaded = null;
    try {
      uploaded = await upload(coverFile);
    } catch {
      uploaded = null;
    }
    const url = uploaded?.file_url;
    if (!url) throw new Error("cover_upload_failed");
    return url;
  }
  try {
    const file = await makeFlowCover(seed);
    const uploaded = await upload(file);
    return uploaded?.file_url || "";
  } catch {
    return "";
  }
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