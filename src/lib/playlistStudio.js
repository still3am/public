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