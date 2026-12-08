export function melodyExpression(reply, question = "") {
  if (/\b(?:couldn.t|can.t|unavailable|not enough|can.t verify)\b/i.test(reply)) return "gentle";
  if (/\b(?:queued|saved|found|playing|added|sent)\b/i.test(reply.slice(0, 55))) return "bright";
  if (/\b(?:sad|heartbreak|grief|miss them|rough day)\b/i.test(question)) return "gentle";
  return "warm";
}
