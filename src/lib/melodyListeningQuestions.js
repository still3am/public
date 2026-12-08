const PERIOD = /\b(?:today|yesterday|last night|this week|last week|this month|last month|(?:the )?(?:last|past) (?:7|30) days)\b/i;

export function listeningWindow(command, now = new Date()) {
  const period = command.match(PERIOD)?.[0]?.toLowerCase();
  const start = new Date(now);
  const end = new Date(now);
  const midnight = () => start.setHours(0, 0, 0, 0);
  if (period === "today") midnight();
  else if (period === "yesterday" || period === "last night") {
    midnight();
    end.setTime(+start);
    start.setDate(start.getDate() - 1);
    if (period === "last night") {
      start.setHours(18);
      end.setTime(Math.min(+end + 6 * 3600000, +now));
    }
  } else if (period === "this week" || period === "last week") {
    midnight();
    start.setDate(start.getDate() - (start.getDay() + 6) % 7);
    if (period === "last week") {
      end.setTime(+start);
      start.setDate(start.getDate() - 7);
    }
  } else if (period === "this month" || period === "last month") {
    midnight();
    start.setDate(1);
    if (period === "last month") {
      end.setTime(+start);
      start.setMonth(start.getMonth() - 1);
    }
  } else {
    const days = period?.includes("30") ? 30 : 7;
    start.setDate(start.getDate() - days);
    return { start, end, label: "over the last " + days + " days" };
  }
  return { start, end, label: period };
}

export function listeningQuestion(command) {
  const query = command.replace(/[’‘]/g, "'");
  const period = query.match(PERIOD)?.[0];
  const words = query.replace(PERIOD, "").replace(/\s+(?:on|in|during|over)\s*$/, "").trim();
  if (period && /^(?:(?:what|how) about |and )?$/.test(words ? words + " " : "")) return { followUp: true };
  if (/^how many (?:different |unique )?(?:songs|tracks) (?:did|have) i (?:play(?:ed)?|listen(?:ed)? to)\b/.test(words)) return { topic: "unique" };
  const count = /^how (?:many times|often) (?:did|have) i (?:play(?:ed)?|listen(?:ed)? to|replay(?:ed)?) (.+)$/.exec(words);
  if (count) return { topic: "count", target: count[1] };
  if (/^(?:play|queue|save)\b/.test(words)) return null;
  if (/\b(?:top artists|most[ -](?:played|listened[ -]to) artists?)\b|\b(?:who|which artist) (?:did|do) i (?:listen to|play) (?:the )?most\b/.test(words)) return { topic: "artists" };
  if (/\btop (?:songs|tracks)\b/.test(words)) return { topic: "songs" };
  if (/\b(?:most[ -](?:played|listened[ -]to|replayed) (?:song|track)s?|(?:song|track) (?:do|did|have) i (?:play|listen to|replay) (?:the )?most)\b/.test(words)) {
    return { topic: /\b(?:songs|tracks)\b/.test(words) ? "songs" : "song" };
  }
  if (/\bmy (?:listening (?:stats|analytics|minutes|time))\b|^how (?:much|long) (?:time )?did i (?:listen|spend listening)\b|^how (?:much|long) have i (?:been )?listen(?:ed|ing)?\b/.test(words)) return { topic: "overview" };
  return null;
}
