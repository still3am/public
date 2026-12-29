import SafetyControls from '@/components/SafetyControls';
import { Music, Sparkles, Wrench, MessageSquare, ArrowBigUp } from "lucide-react";

const CATEGORY_META = {
  feature: { label: "Feature", icon: Sparkles, color: "text-violet-600" },
  music: { label: "Music", icon: Music, color: "text-amber-600" },
  improvement: { label: "Improvement", icon: Wrench, color: "text-blue-600" },
  other: { label: "Other", icon: MessageSquare, color: "text-foreground/60" },
};

const STATUS_META = {
  open: "Open",
  reviewing: "Reviewing",
  planned: "Planned",
  in_progress: "In progress",
  done: "Completed",
};

/** @param {any} props */
export default function SuggestionCard({ s, onVote, hasVoted, pending=false }) {
  const meta = CATEGORY_META[s.category] || CATEGORY_META.other;
  const Icon = meta.icon;
  return (
    <div id={"idea-"+s.id} className="scroll-mt-24 flex items-start gap-3 p-4 rounded-2xl border border-border bg-card hover:bg-foreground/[0.02] transition">
      <div className="flex flex-col items-center pt-1 shrink-0">
        <button
          onClick={onVote} disabled={pending} aria-busy={pending}
          className={`flex items-center justify-center w-11 h-11 rounded-full border transition disabled:opacity-60 ${
            hasVoted
              ? "bg-foreground text-background border-foreground"
              : "border-border text-foreground/60 hover:bg-foreground/5"
          }`}
          aria-label={hasVoted?"Remove your vote":"Support this idea"} aria-pressed={hasVoted}
        >
          <ArrowBigUp size={18} />
        </button>
        <span className="text-xs font-bold mt-1">{s.vote_count ?? (s.voter_ids || []).length}</span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2 mb-1">
          <span
            className={`inline-flex items-center gap-1 text-[10px] uppercase tracking-wider font-bold ${meta.color}`}
          >
            <Icon size={11} /> {meta.label}
          </span>
          {s.status && s.status !== "open" && (
            <span className="text-[10px] uppercase tracking-wider font-bold px-1.5 py-0.5 rounded bg-foreground/[0.06] text-foreground/70">
              {STATUS_META[s.status] || s.status}
            </span>
          )}
        </div>
        <h3 className="text-sm font-semibold leading-snug break-words">{s.title}</h3>
        {s.details && (
          <p className="text-xs text-foreground/60 mt-1 leading-relaxed whitespace-pre-wrap break-words">
            {s.details}
          </p>
        )}
        <div className="text-[11px] text-foreground/40 mt-2">
          By {s.user_name || "a PUBLIC member"}
          <SafetyControls type="suggestion" id={s.id} userId={s.user_id} label="suggestion"/>
        </div>
      </div>
    </div>
  );
}