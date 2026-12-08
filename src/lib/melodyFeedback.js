import { base44 } from "@/api/base44Client";
import { entityRows } from "./entityRows";

const writes = new Map();

function serialize(owner, work) {
  const task = (writes.get(owner) || Promise.resolve()).catch(() => {}).then(work);
  writes.set(owner, task);
  const release = () => { if (writes.get(owner) === task) writes.delete(owner); };
  task.then(release, release);
  return task;
}

function records(owner, limit = 30, turnKey) {
  return base44.entities.MelodyFeedback.filter({
    created_by_id: owner,
    ...(turnKey ? { turn_key: turnKey } : {}),
  }, "-created_date", limit).then(entityRows);
}

export function saveMelodyFeedback(owner, turn) {
  return serialize(owner, async () => {
    const existing = (await records(owner, 1, turn.key))[0];
    const feedback = base44.entities.MelodyFeedback;
    if (!turn.rating) {
      if (existing) await feedback.delete(existing.id);
      return;
    }
    const data = {
      turn_key: turn.key,
      rating: turn.rating,
      reason: turn.feedbackReason || "",
      reply_length: turn.melody.length > 340 ? "detailed" : "short",
    };
    if (existing) await feedback.update(existing.id, data);
    else await feedback.create(data);
  });
}

export async function readMelodyFeedback(owner) {
  if (!owner) return null;
  await writes.get(owner)?.catch(() => {});
  const rows = await records(owner);
  if (!rows.length) return null;
  return {
    total: rows.length,
    helpfulShort: rows.filter(row => row.rating === "good" && row.reply_length === "short").length,
    helpfulDetailed: rows.filter(row => row.rating === "good" && row.reply_length === "detailed").length,
    tooMuchDetail: rows.filter(row => row.rating === "bad" && row.reason === "Too much detail").length,
    missedIntent: rows.filter(row => row.rating === "bad" && row.reason === "Missed what I asked").length,
    wrongAnswer: rows.filter(row => row.rating === "bad" && row.reason === "Wrong answer").length,
  };
}

export function clearMelodyFeedback(owner) {
  return serialize(owner, async () => {
    while (true) {
      const rows = await records(owner, 100);
      if (!rows.length) return;
      for (const row of rows) await base44.entities.MelodyFeedback.delete(row.id);
      if (rows.length < 100) return;
    }
  });
}
