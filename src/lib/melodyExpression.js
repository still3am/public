export function melodyExpression(reply, question = "") {
  if (/\b(?:couldn.t|can.t|unavailable|not enough|can.t verify)\b/i.test(reply)) return "gentle";
  if (/\b(?:queued|saved|found|playing|added|sent)\b/i.test(reply.slice(0, 55))) return "bright";
  if (/\b(?:sad|heartbreak|grief|miss them|rough day)\b/i.test(question)) return "gentle";
  return "warm";
}

const notes = { warm: [523.25, 659.25], bright: [659.25, 880], gentle: [493.88, 440] };

export function playMelodyCue(context, expression) {
  if (context?.state !== "running") return;
  const start = context.currentTime;
  notes[expression].forEach((frequency, index) => {
    const at = start + index * 0.075;
    const tone = context.createOscillator();
    const volume = context.createGain();
    tone.type = "sine";
    tone.frequency.value = frequency;
    volume.gain.setValueAtTime(0, at);
    volume.gain.linearRampToValueAtTime(0.048, at + 0.028);
    volume.gain.exponentialRampToValueAtTime(0.001, at + 0.21);
    tone.connect(volume).connect(context.destination);
    tone.start(at);
    tone.stop(at + 0.22);
    tone.onended = () => { tone.disconnect(); volume.disconnect(); };
  });
}
